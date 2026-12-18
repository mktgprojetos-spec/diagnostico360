import type { Express, Request, Response } from "express";
import { sdk } from "./_core/sdk";
import { claimDiagnosticInvite, getInviteData, releaseDiagnosticInvite } from "./db";
import { appUrl, isEmailConfigured, sendDiagnosticInviteEmail } from "./email";
import { optOutLink, personalAccessLink } from "./emailAccess";

/*
 * Convite automático para o diagnóstico inicial gratuito.
 * Quem recebe: quem se cadastrou com o e-mail há pelo menos 24 horas (e no máximo 30 dias),
 * ainda não enviou nenhum diagnóstico, não pediu para sair da lista e nunca recebeu este convite.
 * Cada pessoa recebe uma única vez. Quem tem respostas salvas recebe a versão "continue de onde parou".
 */

export const INVITE_MIN_AGE_HOURS = 24;
export const INVITE_MAX_AGE_DAYS = 30;
/** Limite por rodada, para respeitar a cota diária do plano gratuito da Brevo (300/dia) junto com os outros e-mails. */
export const INVITE_BATCH = 40;
/** O link pessoal do convite vale por 7 dias. */
export const INVITE_LINK_DAYS = 7;

export type InviteUser = { id: number; email: string | null; role: string; createdAt: Date | string; diagnosticInviteSentAt: Date | string | null; emailOptOutAt: Date | string | null };
export type InviteAssessment = { id: number; userId: number; status: string; paymentStatus: string; isTest: boolean; createdAt: Date | string };

const ms = (value: Date | string) => new Date(value).getTime();

/** Decide se a pessoa deve receber o convite agora e qual versão (com ou sem respostas salvas). */
export function inviteDecision(user: InviteUser, owned: InviteAssessment[], now: Date) {
  if (user.role !== "user" || !user.email || user.diagnosticInviteSentAt || user.emailOptOutAt) return null;
  const age = now.getTime() - ms(user.createdAt);
  if (age < INVITE_MIN_AGE_HOURS * 3600_000 || age > INVITE_MAX_AGE_DAYS * 86_400_000) return null;
  // Já enviou o diagnóstico, pagou algo ou é conta de teste: não recebe.
  if (owned.some(item => item.status !== "draft" || item.paymentStatus !== "pending" || item.isTest)) return null;
  const draft = [...owned].sort((a, b) => ms(b.createdAt) - ms(a.createdAt) || b.id - a.id)[0] ?? null;
  return { hasDraft: Boolean(draft), draftId: draft?.id ?? null };
}

let running = false;

/** Envia os convites pendentes. Nunca lança erro; devolve um resumo. */
export async function runDiagnosticInvites(options: { baseUrl?: string; now?: Date; limit?: number } = {}) {
  const summary = { eligible: 0, sent: 0, failed: 0, skipped: null as string | null };
  if (running) return { ...summary, skipped: "Já existe um envio em andamento." };
  const baseUrl = (options.baseUrl || appUrl()).replace(/\/$/, "");
  if (!baseUrl) return { ...summary, skipped: "PUBLIC_APP_URL não configurado." };
  if (!isEmailConfigured()) return { ...summary, skipped: "SMTP não configurado." };
  if (process.env.DIAGNOSTIC_INVITES_ENABLED === "false") return { ...summary, skipped: "Convites desligados (DIAGNOSTIC_INVITES_ENABLED=false)." };
  running = true;
  try {
    const now = options.now ?? new Date();
    const { userRows, assessmentRows, companyRows } = await getInviteData();
    const queue = userRows
      .map(user => ({ user, decision: inviteDecision(user, assessmentRows.filter(item => item.userId === user.id), now) }))
      .filter((item): item is { user: (typeof userRows)[number]; decision: NonNullable<ReturnType<typeof inviteDecision>> } => Boolean(item.decision))
      .sort((a, b) => ms(a.user.createdAt) - ms(b.user.createdAt));
    summary.eligible = queue.length;
    for (const { user, decision } of queue.slice(0, options.limit ?? INVITE_BATCH)) {
      if (!(await claimDiagnosticInvite(user.id))) continue;
      try {
        const next = decision.draftId ? `/diagnostico?id=${decision.draftId}` : "/comecar";
        const name = companyRows.find(item => item.userId === user.id)?.responsibleName ?? user.name;
        const ok = await sendDiagnosticInviteEmail({
          to: user.email!,
          name,
          hasDraft: decision.hasDraft,
          link: await personalAccessLink(baseUrl, user.id, next, INVITE_LINK_DAYS),
          unsubscribeUrl: await optOutLink(baseUrl, user.id),
        });
        if (ok) summary.sent++;
        else { summary.failed++; await releaseDiagnosticInvite(user.id); }
      } catch (error) {
        summary.failed++;
        await releaseDiagnosticInvite(user.id).catch(() => undefined);
        console.error("[DiagnosticInvite] Falha ao preparar o convite", user.id, error);
      }
    }
    if (summary.sent || summary.failed) console.log("[DiagnosticInvite]", JSON.stringify(summary));
    return summary;
  } catch (error) {
    console.error("[DiagnosticInvite] Rodada interrompida", error);
    return { ...summary, skipped: "Erro ao consultar o banco de dados." };
  } finally {
    running = false;
  }
}

/** Rodada automática dentro do servidor: 5 minutos depois de subir e depois a cada hora. */
export function startDiagnosticInviteSchedule() {
  if (process.env.NODE_ENV !== "production") return;
  const tick = () => { void runDiagnosticInvites(); };
  setTimeout(tick, 5 * 60_000).unref?.();
  setInterval(tick, 60 * 60_000).unref?.();
}

/** Rota para agendador externo (heartbeat do Manus) ou chamada manual da administradora. */
export function registerDiagnosticInviteRoutes(app: Express) {
  app.post("/api/scheduled/convites-diagnostico", async (req: Request, res: Response) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (!user.isCron && user.role !== "admin") return res.status(403).json({ error: "forbidden" });
      res.json(await runDiagnosticInvites({ baseUrl: appUrl(req.get("origin")) }));
    } catch {
      res.status(403).json({ error: "forbidden" });
    }
  });
}
