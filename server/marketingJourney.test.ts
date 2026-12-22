import { describe, expect, it } from "vitest";
import { buildJourney } from "@shared/marketingJourney";

const contacts = [
  { id: 1, email: "ana@x.com", name: "Ana", company: null, phone: null, tags: "gmail-pessoal,linkedin", origin: "clientes", status: "ativo", unsubscribedAt: null },
  { id: 2, email: "bia@x.com", name: "Bia", company: null, phone: null, tags: "linkedin", origin: "clientes", status: "descadastrado", unsubscribedAt: "2026-12-22T15:00:00Z" },
  { id: 3, email: "caio@x.com", name: "Caio", company: null, phone: null, tags: "piloto-120km", origin: "terceiros", status: "ativo", unsubscribedAt: null },
  { id: 4, email: "duda@x.com", name: "Duda", company: null, phone: null, tags: "piloto-120km", origin: "terceiros", status: "ativo", unsubscribedAt: null },
  { id: 5, email: "eva@x.com", name: "Eva", company: null, phone: null, tags: "piloto-120km", origin: "terceiros", status: "ativo", unsubscribedAt: null },
];
const base = { openedAt: null, openCount: 0, clickedAt: null, clickCount: 0, repliedAt: null, unsubscribedAt: null };
const sends = [
  { ...base, campaignId: 10, contactId: 1, status: "enviado", sentAt: "2026-12-22T12:00:00Z", openedAt: "2026-12-22T13:00:00Z", openCount: 2, clickedAt: "2026-12-22T13:05:00Z", clickCount: 1 },
  { ...base, campaignId: 10, contactId: 2, status: "enviado", sentAt: "2026-12-22T12:00:00Z", openedAt: "2026-12-22T14:00:00Z", openCount: 1, unsubscribedAt: "2026-12-22T15:00:00Z" },
  { ...base, campaignId: 10, contactId: 3, status: "enviado", sentAt: "2026-12-23T12:00:00Z" },
  { ...base, campaignId: 10, contactId: 4, status: "fila", sentAt: null },
  { ...base, campaignId: 10, contactId: 5, status: "erro", sentAt: null, error: "caixa cheia" },
  { ...base, campaignId: 11, contactId: 1, status: "enviado", sentAt: "2026-12-30T12:00:00Z" },
];
const platform = [
  { email: "ANA@x.com", signedUpAt: "2026-12-22T13:10:00Z", diagnosticAt: "2026-12-22T13:20:00Z", paidAt: "2026-12-24T10:00:00Z" },
  { email: "caio@x.com", signedUpAt: "2026-11-01T10:00:00Z", diagnosticAt: "2026-11-01T10:10:00Z", paidAt: null },
];

describe("acompanhamento do e-mail marketing", () => {
  it("monta o funil, a etapa de cada contato e liga com a ferramenta pelo e-mail", () => {
    const j = buildJourney({ contacts, sends, campaigns: [{ id: 10, name: "Convite" }, { id: 11, name: "Lembrete" }], platform });
    expect(j.funnel).toMatchObject({ contacts: 5, sent: 3, queued: 1, failed: 1, opened: 2, clicked: 1, unsubscribed: 1, diagnostic: 1, paid: 1 });
    const stage = Object.fromEntries(j.rows.map(r => [r.email, r.stage]));
    expect(stage).toEqual({ "ana@x.com": "comprou", "bia@x.com": "saiu", "caio@x.com": "recebeu", "duda@x.com": "na-fila", "eva@x.com": "erro" });
    const ana = j.rows.find(r => r.email === "ana@x.com")!;
    expect(ana.campaigns).toBe(2);
    expect(ana.events.map(e => e.type)).toEqual(["enviado", "abriu", "clicou", "cadastro", "diagnostico", "compra", "enviado"]);
    expect(j.rows[0].stage).toBe("saiu");
  });

  it("separa por lista, filtra por campanha e agrupa por dia no horário de Brasília", () => {
    const j = buildJourney({ contacts, sends, campaigns: [{ id: 10, name: "Convite" }], platform, campaignId: 10 });
    const linkedin = j.byTag.find(t => t.tag === "linkedin")!;
    expect(linkedin).toMatchObject({ sent: 2, opened: 2, clicked: 1, unsubscribed: 1 });
    expect(j.rows.find(r => r.email === "ana@x.com")!.campaigns).toBe(1);
    expect(j.daily.map(d => d.day)).toEqual(["2026-12-22", "2026-12-23"]);
    expect(j.daily[0]).toMatchObject({ sent: 2, opened: 2, clicked: 1, unsubscribed: 1, diagnostic: 1 });
  });
});
