/**
 * Acompanhamento do e-mail marketing: funil, comportamento por lista, evolução por dia
 * e a jornada de cada contato (do envio até o diagnóstico feito e o relatório comprado).
 * Funções puras: o servidor só busca os dados e chama buildJourney.
 */
import { normalizeTags } from "./marketing";

export type JourneyContact = { id: number; email: string; name: string | null; company: string | null; phone: string | null; tags: string; origin: string; status: string; unsubscribedAt: Date | string | null };
export type JourneySend = { campaignId: number; contactId: number; status: string; error?: string | null; sentAt: Date | string | null; openedAt: Date | string | null; openCount: number; clickedAt: Date | string | null; clickCount: number; repliedAt: Date | string | null; unsubscribedAt: Date | string | null; followUpNote?: string | null };
export type JourneyCampaign = { id: number; name: string };
/** O que a pessoa fez na ferramenta de diagnóstico (encontrada pelo e-mail). */
export type JourneyPlatform = { email: string; signedUpAt: Date | string | null; diagnosticAt: Date | string | null; paidAt: Date | string | null };

export const JOURNEY_STAGES = ["erro", "na-fila", "recebeu", "abriu", "clicou", "respondeu", "fez-diagnostico", "comprou", "saiu"] as const;
export type JourneyStage = (typeof JOURNEY_STAGES)[number];
export const JOURNEY_STAGE_LABEL: Record<JourneyStage, string> = {
  erro: "Erro no envio",
  "na-fila": "Na fila",
  recebeu: "Recebeu, não abriu",
  abriu: "Abriu",
  clicou: "Clicou no link",
  respondeu: "Respondeu",
  "fez-diagnostico": "Fez o diagnóstico",
  comprou: "Comprou o relatório",
  saiu: "Saiu da lista",
};

export type JourneyEventType = "enviado" | "erro" | "abriu" | "clicou" | "respondeu" | "saiu" | "cadastro" | "diagnostico" | "compra";
export type JourneyEvent = { at: string; type: JourneyEventType; campaign?: string; detail?: string };

export type FunnelCounts = { contacts: number; queued: number; failed: number; sent: number; opened: number; clicked: number; replied: number; unsubscribed: number; diagnostic: number; paid: number };

export type JourneyRow = {
  contactId: number; email: string; name: string | null; company: string | null; phone: string | null; tags: string[]; origin: string;
  stage: JourneyStage; campaigns: number; opens: number; clicks: number; lastAt: string | null; notes: string[]; events: JourneyEvent[];
};

const iso = (value: Date | string | null | undefined) => (value ? new Date(value).toISOString() : null);
const dayBrasilia = (value: string) => new Date(value).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const emptyFunnel = (): FunnelCounts => ({ contacts: 0, queued: 0, failed: 0, sent: 0, opened: 0, clicked: 0, replied: 0, unsubscribed: 0, diagnostic: 0, paid: 0 });

export function buildJourney(input: { contacts: JourneyContact[]; sends: JourneySend[]; campaigns: JourneyCampaign[]; platform: JourneyPlatform[]; campaignId?: number | null }) {
  const campaignName = new Map(input.campaigns.map(c => [c.id, c.name]));
  const contactById = new Map(input.contacts.map(c => [c.id, c]));
  const platformByEmail = new Map(input.platform.map(p => [p.email.trim().toLowerCase(), p]));
  const sends = input.sends.filter(send => (input.campaignId ? send.campaignId === input.campaignId : true) && contactById.has(send.contactId));

  const sendsByContact = new Map<number, JourneySend[]>();
  for (const send of sends) sendsByContact.set(send.contactId, [...(sendsByContact.get(send.contactId) ?? []), send]);

  const rows: JourneyRow[] = [];
  const funnel = emptyFunnel();
  const byTag = new Map<string, FunnelCounts>();
  const daily = new Map<string, { sent: number; opened: number; clicked: number; unsubscribed: number; diagnostic: number }>();
  const bump = (day: string, key: "sent" | "opened" | "clicked" | "unsubscribed" | "diagnostic") => {
    const entry = daily.get(day) ?? { sent: 0, opened: 0, clicked: 0, unsubscribed: 0, diagnostic: 0 };
    entry[key]++;
    daily.set(day, entry);
  };

  for (const [contactId, contactSends] of Array.from(sendsByContact.entries())) {
    const contact = contactById.get(contactId)!;
    const events: JourneyEvent[] = [];
    const notes: string[] = [];
    let opens = 0, clicks = 0;
    const firstSent = contactSends.map(s => iso(s.sentAt)).filter(Boolean).sort()[0] ?? null;
    for (const send of contactSends) {
      const campaign = campaignName.get(send.campaignId) ?? "Campanha";
      if (send.status === "erro") events.push({ at: iso(send.sentAt) ?? new Date(0).toISOString(), type: "erro", campaign, detail: send.error ?? undefined });
      if (send.sentAt && send.status === "enviado") events.push({ at: iso(send.sentAt)!, type: "enviado", campaign });
      if (send.openedAt) events.push({ at: iso(send.openedAt)!, type: "abriu", campaign, detail: send.openCount > 1 ? `${send.openCount} vezes` : undefined });
      if (send.clickedAt) events.push({ at: iso(send.clickedAt)!, type: "clicou", campaign, detail: send.clickCount > 1 ? `${send.clickCount} cliques` : undefined });
      if (send.repliedAt) events.push({ at: iso(send.repliedAt)!, type: "respondeu", campaign });
      if (send.unsubscribedAt) events.push({ at: iso(send.unsubscribedAt)!, type: "saiu", campaign });
      if (send.followUpNote) notes.push(send.followUpNote);
      opens += send.openCount; clicks += send.clickCount;
    }
    if (!contactSends.some(s => s.unsubscribedAt) && contact.status === "descadastrado" && contact.unsubscribedAt) events.push({ at: iso(contact.unsubscribedAt)!, type: "saiu", detail: "Marcado no painel" });

    // O que veio depois do e-mail na ferramenta (só conta se aconteceu depois do primeiro envio).
    const platform = platformByEmail.get(contact.email.trim().toLowerCase());
    const after = (value: Date | string | null) => { const at = iso(value); return at && firstSent && at >= firstSent ? at : null; };
    const signedUp = platform ? after(platform.signedUpAt) : null;
    const diagnosed = platform ? after(platform.diagnosticAt) : null;
    const paid = platform ? after(platform.paidAt) : null;
    if (signedUp) events.push({ at: signedUp, type: "cadastro" });
    if (diagnosed) events.push({ at: diagnosed, type: "diagnostico" });
    if (paid) events.push({ at: paid, type: "compra" });
    events.sort((a, b) => a.at.localeCompare(b.at));

    const has = (type: JourneyEventType) => events.some(e => e.type === type);
    const queued = contactSends.some(s => s.status === "fila" || s.status === "enviando");
    const stage: JourneyStage = has("saiu") ? "saiu" : paid ? "comprou" : diagnosed ? "fez-diagnostico" : has("respondeu") ? "respondeu" : has("clicou") ? "clicou" : has("abriu") ? "abriu" : has("enviado") ? "recebeu" : queued ? "na-fila" : "erro";

    const tags = normalizeTags(contact.tags);
    const counts: Partial<Record<keyof FunnelCounts, boolean>> = {
      contacts: true, queued, failed: has("erro") && !has("enviado"), sent: has("enviado"), opened: has("abriu"), clicked: has("clicou"),
      replied: has("respondeu"), unsubscribed: has("saiu"), diagnostic: Boolean(diagnosed), paid: Boolean(paid),
    };
    for (const target of [funnel, ...tags.map(tag => { if (!byTag.has(tag)) byTag.set(tag, emptyFunnel()); return byTag.get(tag)!; })]) {
      for (const [key, on] of Object.entries(counts)) if (on) target[key as keyof FunnelCounts]++;
    }

    const firstOf = (type: JourneyEventType) => events.find(e => e.type === type)?.at;
    for (const [type, key] of [["enviado", "sent"], ["abriu", "opened"], ["clicou", "clicked"], ["saiu", "unsubscribed"], ["diagnostico", "diagnostic"]] as const) {
      const at = firstOf(type);
      if (at) bump(dayBrasilia(at), key);
    }

    rows.push({
      contactId, email: contact.email, name: contact.name, company: contact.company, phone: contact.phone, tags, origin: contact.origin,
      stage, campaigns: new Set(contactSends.map(s => s.campaignId)).size, opens, clicks,
      lastAt: events.length ? events[events.length - 1].at : null, notes, events,
    });
  }

  const stageCounts = Object.fromEntries(JOURNEY_STAGES.map(stage => [stage, rows.filter(row => row.stage === stage).length])) as Record<JourneyStage, number>;
  rows.sort((a, b) => JOURNEY_STAGES.indexOf(b.stage) - JOURNEY_STAGES.indexOf(a.stage) || (b.lastAt ?? "").localeCompare(a.lastAt ?? ""));

  return {
    funnel,
    stageCounts,
    byTag: Array.from(byTag.entries()).map(([tag, counts]) => ({ tag, ...counts })).sort((a, b) => b.sent - a.sent || a.tag.localeCompare(b.tag)),
    daily: Array.from(daily.entries()).map(([day, counts]) => ({ day, ...counts })).sort((a, b) => a.day.localeCompare(b.day)),
    rows,
  };
}
