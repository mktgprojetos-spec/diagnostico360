import { randomBytes } from "node:crypto";
import type { Express, Request } from "express";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { assessments, mktCampaigns, mktContacts, mktSends, users } from "../drizzle/schema";
import { buildJourney, type JourneyPlatform } from "@shared/marketingJourney";
import { DEFAULT_DAILY_LIMIT, MKT_ORIGINS, normalizeTags, parseContactsCsv, platformLeadContacts, renderCampaignEmail, sendingDays } from "@shared/marketing";
import { adminProcedure, router } from "./_core/trpc";
import { getDb, getLeadData, setEmailOptOutByEmail } from "./db";
import { appUrl, linkUrl, lastEmailError, sendEmail } from "./email";

/* Regras ----------------------------------------------------------------- */

const dailyLimit = () => {
  const value = Number(process.env.MKT_DAILY_LIMIT);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : DEFAULT_DAILY_LIMIT;
};

/** Início do dia de hoje no horário de Brasília. */
function startOfTodayBrasilia(now = new Date()) {
  const day = now.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return new Date(`${day}T00:00:00-03:00`);
}

type Audience = { tags?: string[]; origins?: string[]; notOpenedCampaignId?: number };

function parseAudience(raw: string | null | undefined): Audience {
  try { return raw ? (JSON.parse(raw) as Audience) : {}; } catch { return {}; }
}

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco de dados indisponível." });
  return db;
}

/** Contatos ativos que entram no público escolhido. */
async function audienceContacts(audience: Audience) {
  const db = await requireDb();
  let rows = await db.select().from(mktContacts).where(eq(mktContacts.status, "ativo"));
  if (audience.origins?.length) rows = rows.filter(row => audience.origins!.includes(row.origin));
  if (audience.tags?.length) rows = rows.filter(row => normalizeTags(row.tags).some(tag => audience.tags!.includes(tag)));
  if (audience.notOpenedCampaignId) {
    const previous = await db.select({ contactId: mktSends.contactId, openedAt: mktSends.openedAt, status: mktSends.status }).from(mktSends).where(eq(mktSends.campaignId, audience.notOpenedCampaignId));
    const target = new Set(previous.filter(send => send.status === "enviado" && !send.openedAt).map(send => send.contactId));
    rows = rows.filter(row => target.has(row.id));
  }
  return rows;
}

async function sentToday() {
  const db = await requireDb();
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(mktSends).where(and(eq(mktSends.status, "enviado"), gte(mktSends.sentAt, startOfTodayBrasilia())));
  return Number(row?.count ?? 0);
}

/* Envio em fila, respeitando o limite diário ------------------------------ */

let workerRunning = false;
/** Endereço do site guardado da última ação no painel, para os links dos e-mails enviados pela fila automática. */
let knownOrigin: string | null = null;
const SITE_FALLBACK = "https://raiox360-lfbgosfs.manus.space";
const BATCH = 20;
const PLATFORM_STAGE_TAGS = ["aceitou-receber", "sem-aceite", "sem-diagnostico", "resultado-gratuito", "relatorio-completo"];

/** Cria a fila de envio de uma campanha a partir do público (calculado na hora de começar). */
async function queueCampaign(campaignId: number, audience: Audience) {
  const db = await requireDb();
  const contacts = await audienceContacts(audience);
  for (let i = 0; i < contacts.length; i += 500) {
    await db.insert(mktSends).values(contacts.slice(i, i + 500).map(contact => ({ campaignId, contactId: contact.id, token: randomBytes(15).toString("base64url") })));
  }
  return contacts.length;
}

/**
 * Começa as campanhas agendadas cujo horário já chegou.
 * O público é calculado só agora, então listas importadas depois do agendamento também entram.
 * Se o público estiver vazio, a campanha volta para rascunho (o painel avisa que o agendamento não saiu).
 */
export async function startDueScheduledCampaigns(now = new Date()) {
  const db = await getDb();
  if (!db) return { started: 0 };
  const due = await db.select().from(mktCampaigns).where(and(eq(mktCampaigns.status, "agendada"), lte(mktCampaigns.scheduledAt, now)));
  let started = 0;
  for (const campaign of due) {
    // Reserva a campanha para não iniciar duas vezes.
    const claim = await db.update(mktCampaigns).set({ status: "enviando", startedAt: now }).where(and(eq(mktCampaigns.id, campaign.id), eq(mktCampaigns.status, "agendada")));
    if (((claim as unknown as [{ affectedRows?: number }])[0]?.affectedRows ?? 1) === 0) continue;
    try {
      const queued = await queueCampaign(campaign.id, parseAudience(campaign.audience));
      if (queued === 0) {
        await db.update(mktCampaigns).set({ status: "rascunho", startedAt: null }).where(eq(mktCampaigns.id, campaign.id));
        console.warn(`[Marketing] Campanha agendada ${campaign.id} não saiu: nenhum contato ativo no público.`);
      } else started++;
    } catch (error) {
      await db.update(mktCampaigns).set({ status: "agendada", startedAt: null }).where(eq(mktCampaigns.id, campaign.id)).catch(() => undefined);
      console.error(`[Marketing] Falha ao iniciar a campanha agendada ${campaign.id}:`, error);
    }
  }
  return { started };
}

export async function processMarketingQueue(origin?: string) {
  if (workerRunning) return { sent: 0 };
  workerRunning = true;
  let sent = 0;
  try {
    const db = await getDb();
    if (!db) return { sent };
    if (origin) knownOrigin = origin;
    await startDueScheduledCampaigns();
    const base = appUrl(knownOrigin) || SITE_FALLBACK;
    const room = Math.min(BATCH, dailyLimit() - (await sentToday()));
    if (room <= 0) return { sent };
    const sending = await db.select().from(mktCampaigns).where(eq(mktCampaigns.status, "enviando")).orderBy(mktCampaigns.startedAt);
    let left = room;
    for (const campaign of sending) {
      if (left <= 0) break;
      const queue = await db.select({ send: mktSends, contact: mktContacts }).from(mktSends).innerJoin(mktContacts, eq(mktContacts.id, mktSends.contactId)).where(and(eq(mktSends.campaignId, campaign.id), eq(mktSends.status, "fila"))).limit(left);
      if (queue.length === 0) {
        await db.update(mktCampaigns).set({ status: "enviada", finishedAt: new Date() }).where(eq(mktCampaigns.id, campaign.id));
        continue;
      }
      for (const { send, contact } of queue) {
        // Reserva o envio antes de mandar, para não duplicar se dois processos rodarem juntos.
        const claim = await db.update(mktSends).set({ status: "enviando" }).where(and(eq(mktSends.id, send.id), eq(mktSends.status, "fila")));
        if (((claim as unknown as [{ affectedRows?: number }])[0]?.affectedRows ?? 1) === 0) continue;
        if (contact.status !== "ativo") {
          await db.update(mktSends).set({ status: "erro", error: "Contato descadastrado ou inválido; não enviado." }).where(eq(mktSends.id, send.id));
          continue;
        }
        const unsubscribeUrl = `${base}/api/mkt/sair/${send.token}`;
        const { html, text } = renderCampaignEmail({
          body: campaign.body,
          name: contact.name,
          trackLink: url => `${linkUrl()}/api/mkt/c/${send.token}?u=${encodeURIComponent(url)}`,
          pixelUrl: `${linkUrl()}/api/mkt/o/${send.token}.gif`,
          // Rodapé com o endereço da marca; o cabeçalho de descadastro de um clique (POST) usa o endereço direto.
          unsubscribeUrl: `${linkUrl()}/api/mkt/sair/${send.token}`,
        });
        const subject = campaign.subject.replace(/\{\{\s*nome\s*\}\}/gi, (contact.name ?? "").split(" ")[0] || "").replace(/\s{2,}/g, " ").replace(/^[\s,]+|[\s,]+$/g, "");
        const ok = await sendEmail(contact.email, subject, html, text, { headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
        await db.update(mktSends).set(ok ? { status: "enviado", sentAt: new Date(), error: null } : { status: "erro", error: (lastEmailError() ?? "Falha no envio").slice(0, 480) }).where(eq(mktSends.id, send.id));
        if (ok) sent++;
        left--;
        if (left <= 0) break;
      }
    }
    return { sent };
  } catch (error) {
    console.error("[Marketing] Falha na fila de envio:", error);
    return { sent };
  } finally {
    workerRunning = false;
  }
}

export function startMarketingWorker() {
  // A cada 2 minutos manda o próximo lote; o limite diário segura o volume.
  setInterval(() => { void processMarketingQueue(); }, 2 * 60 * 1000).unref?.();
}

/* Rotas públicas: abertura, clique e descadastro -------------------------- */

const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

async function findSend(token: string) {
  const db = await getDb();
  if (!db || !/^[A-Za-z0-9_-]{10,40}$/.test(token)) return null;
  const [row] = await db.select().from(mktSends).where(eq(mktSends.token, token)).limit(1);
  return row ? { db, send: row } : null;
}

async function unsubscribe(token: string) {
  const found = await findSend(token);
  if (!found) return false;
  const now = new Date();
  await found.db.update(mktSends).set({ unsubscribedAt: now }).where(and(eq(mktSends.id, found.send.id), isNull(mktSends.unsubscribedAt)));
  await found.db.update(mktContacts).set({ status: "descadastrado", unsubscribedAt: now }).where(eq(mktContacts.id, found.send.contactId));
  const [contact] = await found.db.select({ email: mktContacts.email }).from(mktContacts).where(eq(mktContacts.id, found.send.contactId)).limit(1);
  if (contact?.email) await setEmailOptOutByEmail(contact.email).catch(() => undefined);
  return true;
}

const page = (title: string, body: string) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="margin:0;background:#faf8f5;font-family:Arial,Helvetica,sans-serif;color:#2a2622"><div style="max-width:480px;margin:80px auto;padding:32px;background:#fff;border-radius:24px;border:1px solid #eee;text-align:center"><p style="font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#a65e3f">Taynara Campos</p><h1 style="font-family:Georgia,serif;font-weight:normal">${title}</h1>${body}</div></body></html>`;

export function registerMarketingRoutes(app: Express) {
  app.get("/api/mkt/o/:token.gif", async (req, res) => {
    const found = await findSend(req.params.token).catch(() => null);
    if (found) await found.db.update(mktSends).set({ openCount: sql`${mktSends.openCount} + 1`, openedAt: found.send.openedAt ?? new Date() }).where(eq(mktSends.id, found.send.id)).catch(() => undefined);
    res.set({ "Content-Type": "image/gif", "Cache-Control": "no-store, max-age=0" }).send(PIXEL);
  });

  app.get("/api/mkt/c/:token", async (req, res) => {
    const target = typeof req.query.u === "string" ? req.query.u : "";
    if (!/^https?:\/\//i.test(target)) { res.status(400).send("Link inválido."); return; }
    const found = await findSend(req.params.token).catch(() => null);
    if (found) {
      const now = new Date();
      // Um clique também prova que o e-mail foi aberto (alguns programas bloqueiam a imagem de abertura).
      await found.db.update(mktSends).set({ clickCount: sql`${mktSends.clickCount} + 1`, clickedAt: found.send.clickedAt ?? now, openedAt: found.send.openedAt ?? now }).where(eq(mktSends.id, found.send.id)).catch(() => undefined);
    }
    res.redirect(302, target);
  });

  app.get("/api/mkt/sair/:token", async (req, res) => {
    const found = await findSend(req.params.token).catch(() => null);
    if (!found) { res.status(404).type("html").send(page("Link inválido", "<p>Não encontramos este cadastro.</p>")); return; }
    res.type("html").send(page("Descadastrar", `<p style="line-height:1.6">Você não vai mais receber os e-mails de conteúdo e novidades da Taynara Campos.</p><form method="post"><button style="margin-top:16px;padding:12px 24px;border:0;border-radius:999px;background:#a65e3f;color:#fff;font-weight:bold;cursor:pointer">Confirmar descadastro</button></form>`));
  });
  app.post("/api/mkt/sair/:token", async (req, res) => {
    const ok = await unsubscribe(req.params.token).catch(() => false);
    res.type("html").send(page(ok ? "Pronto" : "Link inválido", ok ? "<p style=\"line-height:1.6\">Seu e-mail foi descadastrado. Se mudar de ideia, é só responder qualquer e-mail meu.</p>" : "<p>Não encontramos este cadastro.</p>"));
  });
}

/* Painel ------------------------------------------------------------------ */

const audienceInput = z.object({ tags: z.array(z.string().max(60)).max(20).optional(), origins: z.array(z.enum(MKT_ORIGINS)).max(3).optional(), notOpenedCampaignId: z.number().int().positive().optional() });

export const marketingRouter = router({
  overview: adminProcedure.query(async () => {
    const db = await requireDb();
    const contacts = await db.select().from(mktContacts).orderBy(desc(mktContacts.createdAt));
    const campaigns = await db.select().from(mktCampaigns).orderBy(desc(mktCampaigns.createdAt));
    const stats = await db.select({
      campaignId: mktSends.campaignId,
      total: sql<number>`count(*)`,
      queued: sql<number>`sum(case when ${mktSends.status} in ('fila','enviando') then 1 else 0 end)`,
      sent: sql<number>`sum(case when ${mktSends.status} = 'enviado' then 1 else 0 end)`,
      failed: sql<number>`sum(case when ${mktSends.status} = 'erro' then 1 else 0 end)`,
      opened: sql<number>`sum(case when ${mktSends.openedAt} is not null then 1 else 0 end)`,
      clicked: sql<number>`sum(case when ${mktSends.clickedAt} is not null then 1 else 0 end)`,
      replied: sql<number>`sum(case when ${mktSends.repliedAt} is not null then 1 else 0 end)`,
      unsubscribed: sql<number>`sum(case when ${mktSends.unsubscribedAt} is not null then 1 else 0 end)`,
    }).from(mktSends).groupBy(mktSends.campaignId);
    const byCampaign = new Map(stats.map(row => [row.campaignId, Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Number(value ?? 0)]))]));
    const tags = Array.from(new Set(contacts.flatMap(contact => normalizeTags(contact.tags)))).sort();
    const today = await sentToday();
    return {
      contacts,
      tags,
      dailyLimit: dailyLimit(),
      sentToday: today,
      campaigns: campaigns.map(campaign => ({ ...campaign, audience: parseAudience(campaign.audience), stats: byCampaign.get(campaign.id) ?? { total: 0, queued: 0, sent: 0, failed: 0, opened: 0, clicked: 0, replied: 0, unsubscribed: 0 } })),
    };
  }),

  /** Acompanhamento: funil, listas, dia a dia e a jornada de cada contato (com o que fez na ferramenta). */
  journey: adminProcedure.input(z.object({ campaignId: z.number().int().positive().nullable().optional() })).query(async ({ input }) => {
    const db = await requireDb();
    const [contacts, campaigns, sends] = await Promise.all([
      db.select().from(mktContacts),
      db.select({ id: mktCampaigns.id, name: mktCampaigns.name, status: mktCampaigns.status, startedAt: mktCampaigns.startedAt }).from(mktCampaigns).orderBy(desc(mktCampaigns.createdAt)),
      input.campaignId ? db.select().from(mktSends).where(eq(mktSends.campaignId, input.campaignId)) : db.select().from(mktSends),
    ]);
    const emailById = new Map(contacts.map(c => [c.id, c.email.toLowerCase()]));
    const emails = Array.from(new Set(sends.map(send => emailById.get(send.contactId)).filter((e): e is string => Boolean(e))));
    const platform: JourneyPlatform[] = [];
    for (let i = 0; i < emails.length; i += 500) {
      const chunk = emails.slice(i, i + 500);
      const found = await db.select({ id: users.id, email: users.email, createdAt: users.createdAt }).from(users).where(inArray(sql`lower(${users.email})`, chunk));
      if (!found.length) continue;
      const tests = await db.select({ userId: assessments.userId, submittedAt: assessments.submittedAt, paidAt: assessments.paidAt, paymentStatus: assessments.paymentStatus }).from(assessments).where(inArray(assessments.userId, found.map(u => u.id)));
      for (const user of found) {
        const mine = tests.filter(t => t.userId === user.id);
        const first = (values: (Date | null)[]) => values.filter((v): v is Date => Boolean(v)).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
        platform.push({ email: user.email ?? "", signedUpAt: user.createdAt, diagnosticAt: first(mine.map(t => t.submittedAt)), paidAt: first(mine.filter(t => t.paymentStatus === "paid").map(t => t.paidAt)) });
      }
    }
    return { campaigns, ...buildJourney({ contacts, sends, campaigns, platform, campaignId: input.campaignId ?? null }) };
  }),

  importContacts: adminProcedure.input(z.object({ csv: z.string().min(3).max(2_000_000), origin: z.enum(MKT_ORIGINS), tags: z.string().max(300).optional() })).mutation(async ({ input }) => {
    const db = await requireDb();
    const parsed = parseContactsCsv(input.csv);
    if (parsed.contacts.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Não encontramos nenhum e-mail válido na lista." });
    if (parsed.contacts.length > 10000) throw new TRPCError({ code: "BAD_REQUEST", message: "Importe até 10.000 contatos por vez." });
    const newTags = normalizeTags(input.tags);
    const existing = await db.select().from(mktContacts).where(inArray(mktContacts.email, parsed.contacts.map(contact => contact.email)));
    const byEmail = new Map(existing.map(row => [row.email, row]));
    let created = 0, updated = 0, skippedUnsubscribed = 0;
    for (const contact of parsed.contacts) {
      const current = byEmail.get(contact.email);
      if (current) {
        if (current.status === "descadastrado") skippedUnsubscribed++;
        await db.update(mktContacts).set({
          name: current.name || contact.name || null,
          company: current.company || contact.company || null,
          phone: current.phone || contact.phone || null,
          tags: normalizeTags([...normalizeTags(current.tags), ...newTags]).join(","),
        }).where(eq(mktContacts.id, current.id));
        updated++;
      } else {
        await db.insert(mktContacts).values({ email: contact.email, name: contact.name || null, company: contact.company || null, phone: contact.phone || null, origin: input.origin, tags: newTags.join(",") });
        created++;
      }
    }
    return { created, updated, skippedUnsubscribed, invalid: parsed.invalid.length, invalidSample: parsed.invalid.slice(0, 5), duplicates: parsed.duplicates };
  }),

  /**
   * Traz os leads da plataforma para a lista de disparo, com etiquetas por situação:
   * "plataforma", "aceitou-receber" ou "sem-aceite", e "sem-diagnostico", "resultado-gratuito" ou "relatorio-completo".
   * Não importa contas de teste nem quem pediu para não receber e-mails; não reativa quem se descadastrou.
   */
  importPlatformLeads: adminProcedure.mutation(async () => {
    const db = await requireDb();
    const { userRows, companyRows, assessmentRows } = await getLeadData();
    const leads = platformLeadContacts(userRows, companyRows, assessmentRows);
    if (leads.length === 0) return { created: 0, updated: 0, skippedUnsubscribed: 0, total: 0 };
    const existing = await db.select().from(mktContacts).where(inArray(mktContacts.email, leads.map(lead => lead.email)));
    const byEmail = new Map(existing.map(row => [row.email, row]));
    let created = 0, updated = 0, skippedUnsubscribed = 0;
    for (const lead of leads) {
      const current = byEmail.get(lead.email);
      if (current) {
        if (current.status === "descadastrado") skippedUnsubscribed++;
        // Atualiza as etiquetas de situação (troca a etapa antiga pela atual) e mantém as outras.
        const keep = normalizeTags(current.tags).filter(tag => !PLATFORM_STAGE_TAGS.includes(tag));
        await db.update(mktContacts).set({
          name: current.name || lead.name || null,
          company: current.company || lead.company || null,
          phone: current.phone || lead.phone || null,
          tags: normalizeTags([...keep, ...lead.tags]).join(","),
        }).where(eq(mktContacts.id, current.id));
        updated++;
      } else {
        await db.insert(mktContacts).values({ email: lead.email, name: lead.name || null, company: lead.company || null, phone: lead.phone || null, origin: lead.origin, tags: lead.tags.join(",") });
        created++;
      }
    }
    return { created, updated, skippedUnsubscribed, total: leads.length };
  }),

  setContactStatus: adminProcedure.input(z.object({ contactId: z.number().int().positive(), status: z.enum(["ativo", "descadastrado", "invalido"]) })).mutation(async ({ input }) => {
    const db = await requireDb();
    await db.update(mktContacts).set({ status: input.status, unsubscribedAt: input.status === "descadastrado" ? new Date() : null }).where(eq(mktContacts.id, input.contactId));
    return { saved: true };
  }),

  saveCampaign: adminProcedure.input(z.object({ id: z.number().int().positive().optional(), name: z.string().trim().min(2).max(180), subject: z.string().trim().min(2).max(200), body: z.string().trim().min(10).max(100000), audience: audienceInput })).mutation(async ({ input }) => {
    const db = await requireDb();
    const values = { name: input.name, subject: input.subject, body: input.body, audience: JSON.stringify(input.audience) };
    if (input.id) {
      const [current] = await db.select().from(mktCampaigns).where(eq(mktCampaigns.id, input.id)).limit(1);
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Campanha não encontrada." });
      // Agendada continua editável: o texto e o público são lidos de novo na hora em que o envio começa.
      if (current.status !== "rascunho" && current.status !== "agendada") throw new TRPCError({ code: "BAD_REQUEST", message: "Esta campanha já começou a ser enviada e não pode mais ser editada. Duplique para fazer outra." });
      await db.update(mktCampaigns).set(values).where(eq(mktCampaigns.id, input.id));
      return { id: input.id };
    }
    const result = await db.insert(mktCampaigns).values(values);
    return { id: Number((result as unknown as [{ insertId: number }])[0].insertId) };
  }),

  audienceCount: adminProcedure.input(audienceInput).query(async ({ input }) => {
    const contacts = await audienceContacts(input);
    const today = await sentToday();
    return { count: contacts.length, days: sendingDays(contacts.length, dailyLimit(), today), dailyLimit: dailyLimit() };
  }),

  sendTest: adminProcedure.input(z.object({ to: z.string().email(), subject: z.string().min(2).max(200), body: z.string().min(10).max(100000) })).mutation(async ({ input }) => {
    const { html, text } = renderCampaignEmail({ body: input.body, name: "Taynara" });
    const ok = await sendEmail(input.to, `[Teste] ${input.subject.replace(/\{\{\s*nome\s*\}\}/gi, "Taynara")}`, html, text);
    if (!ok) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `O teste não foi enviado: ${lastEmailError() ?? "erro desconhecido"}` });
    return { sent: true };
  }),

  start: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
    const db = await requireDb();
    const [campaign] = await db.select().from(mktCampaigns).where(eq(mktCampaigns.id, input.id)).limit(1);
    if (!campaign) throw new TRPCError({ code: "NOT_FOUND", message: "Campanha não encontrada." });
    if (campaign.status !== "rascunho") throw new TRPCError({ code: "BAD_REQUEST", message: "Esta campanha já foi iniciada." });
    const contacts = await audienceContacts(parseAudience(campaign.audience));
    if (contacts.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Nenhum contato ativo neste público." });
    await queueCampaign(campaign.id, parseAudience(campaign.audience));
    await db.update(mktCampaigns).set({ status: "enviando", startedAt: new Date() }).where(eq(mktCampaigns.id, campaign.id));
    void processMarketingQueue((ctx.req as Request).get("origin"));
    return { queued: contacts.length };
  }),

  /** Agenda o início do envio. A campanha sai sozinha no horário (a fila confere a cada 2 minutos). */
  schedule: adminProcedure.input(z.object({ id: z.number().int().positive(), scheduledAt: z.string().datetime() })).mutation(async ({ input, ctx }) => {
    const db = await requireDb();
    const when = new Date(input.scheduledAt);
    const now = Date.now();
    if (when.getTime() < now + 60_000) throw new TRPCError({ code: "BAD_REQUEST", message: "Escolha um horário pelo menos alguns minutos no futuro." });
    if (when.getTime() > now + 366 * 86_400_000) throw new TRPCError({ code: "BAD_REQUEST", message: "Agende para, no máximo, daqui a um ano." });
    const [campaign] = await db.select().from(mktCampaigns).where(eq(mktCampaigns.id, input.id)).limit(1);
    if (!campaign) throw new TRPCError({ code: "NOT_FOUND", message: "Campanha não encontrada." });
    if (campaign.status !== "rascunho") throw new TRPCError({ code: "BAD_REQUEST", message: "Só dá para agendar uma campanha que ainda é rascunho." });
    await db.update(mktCampaigns).set({ status: "agendada", scheduledAt: when }).where(and(eq(mktCampaigns.id, campaign.id), eq(mktCampaigns.status, "rascunho")));
    const ctxOrigin = (ctx.req as Request).get("origin");
    if (ctxOrigin) knownOrigin = ctxOrigin;
    const contacts = await audienceContacts(parseAudience(campaign.audience));
    return { scheduledAt: when, contactsNow: contacts.length };
  }),

  /** Cancela o agendamento: a campanha volta a ser rascunho e pode ser editada. */
  unschedule: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
    const db = await requireDb();
    await db.update(mktCampaigns).set({ status: "rascunho", scheduledAt: null }).where(and(eq(mktCampaigns.id, input.id), eq(mktCampaigns.status, "agendada")));
    return { saved: true };
  }),

  setPaused: adminProcedure.input(z.object({ id: z.number().int().positive(), paused: z.boolean() })).mutation(async ({ input, ctx }) => {
    const db = await requireDb();
    await db.update(mktCampaigns).set({ status: input.paused ? "pausada" : "enviando" }).where(and(eq(mktCampaigns.id, input.id), inArray(mktCampaigns.status, input.paused ? ["enviando"] : ["pausada"])));
    if (!input.paused) void processMarketingQueue((ctx.req as Request).get("origin"));
    return { saved: true };
  }),

  deleteDraft: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
    const db = await requireDb();
    await db.delete(mktCampaigns).where(and(eq(mktCampaigns.id, input.id), inArray(mktCampaigns.status, ["rascunho"])));
    return { deleted: true };
  }),

  recipients: adminProcedure.input(z.object({ campaignId: z.number().int().positive() })).query(async ({ input }) => {
    const db = await requireDb();
    return db.select({ send: mktSends, contact: mktContacts }).from(mktSends).innerJoin(mktContacts, eq(mktContacts.id, mktSends.contactId)).where(eq(mktSends.campaignId, input.campaignId)).orderBy(desc(mktSends.clickedAt), desc(mktSends.openedAt), mktSends.id);
  }),

  followUp: adminProcedure.input(z.object({ sendId: z.number().int().positive(), replied: z.boolean().optional(), note: z.string().max(2000).nullable().optional() })).mutation(async ({ input }) => {
    const db = await requireDb();
    const patch: Partial<typeof mktSends.$inferInsert> = {};
    if (input.replied !== undefined) patch.repliedAt = input.replied ? new Date() : null;
    if (input.note !== undefined) patch.followUpNote = input.note?.trim() || null;
    if (Object.keys(patch).length) await db.update(mktSends).set(patch).where(eq(mktSends.id, input.sendId));
    return { saved: true };
  }),

  /** Manda agora o próximo lote (o envio automático já roda a cada 2 minutos). */
  runQueue: adminProcedure.mutation(async ({ ctx }) => processMarketingQueue((ctx.req as Request).get("origin"))),
});
