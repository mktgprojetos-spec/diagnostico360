import { describe, expect, it } from "vitest";
import { normalizeTags, parseContactsCsv, personalize, renderCampaignEmail, sendingDays } from "@shared/marketing";

describe("importação de listas", () => {
  it("lê CSV com cabeçalho e ponto e vírgula (Excel em português)", () => {
    const csv = "Nome;E-mail;Empresa;Telefone\nAna Souza;ANA@Exemplo.com;Studio Ana;14 99999-0000\nBia;bia@exemplo.com;;\nsem email;;;\nAna de novo;ana@exemplo.com;;";
    const result = parseContactsCsv(csv);
    expect(result.contacts).toEqual([
      { email: "ana@exemplo.com", name: "Ana Souza", company: "Studio Ana", phone: "14 99999-0000" },
      { email: "bia@exemplo.com", name: "Bia", company: undefined, phone: undefined },
    ]);
    expect(result.invalid).toHaveLength(1);
    expect(result.duplicates).toBe(1);
  });
  it("aceita um e-mail por linha e aspas com vírgula", () => {
    expect(parseContactsCsv("ana@x.com\nbia@y.com.br").contacts.map(c => c.email)).toEqual(["ana@x.com", "bia@y.com.br"]);
    expect(parseContactsCsv('email,nome\nc@z.com,"Silva, Carla"').contacts[0].name).toBe("Silva, Carla");
  });
  it("normaliza etiquetas", () => {
    expect(normalizeTags("Evento Dez, clientes,evento dez")).toEqual(["evento-dez", "clientes"]);
  });
});

describe("montagem do e-mail", () => {
  it("personaliza o nome e some com {{nome}} quando não há nome", () => {
    expect(personalize("Olá, {{nome}}! Tudo bem?", "ana souza")).toBe("Olá, Ana! Tudo bem?");
    expect(personalize("Olá, {{nome}}! Tudo bem?", null)).toBe("Olá! Tudo bem?");
  });
  it("gera parágrafos, marcadores, links rastreados, pixel e descadastro", () => {
    const { html, text } = renderCampaignEmail({
      body: "Olá, {{nome}}!\n\nNovidades:\n- item um\n- item dois\n\nVeja: https://taynaracampos.com.br/x",
      name: "Bia",
      trackLink: url => `https://site/c?u=${encodeURIComponent(url)}`,
      pixelUrl: "https://site/o.gif",
      unsubscribeUrl: "https://site/sair",
    });
    expect(html).toContain("<p style=\"margin:0 0 14px;line-height:1.6\">Olá, Bia!</p>");
    expect(html).toContain("<li>item um</li><li>item dois</li>");
    expect(html).toContain('href="https://site/c?u=https%3A%2F%2Ftaynaracampos.com.br%2Fx"');
    expect(html).toContain('src="https://site/o.gif"');
    expect(html).toContain("Não quero mais receber estes e-mails");
    expect(html).not.toContain("Você recebeu este e-mail");
    expect(text).toContain("Não quero mais receber estes e-mails: https://site/sair");
  });
});

describe("limite diário", () => {
  it("estima os dias de envio", () => {
    expect(sendingDays(200, 250, 0)).toBe(1);
    expect(sendingDays(600, 250, 0)).toBe(3);
    expect(sendingDays(600, 250, 250)).toBe(4);
    expect(sendingDays(0, 250, 0)).toBe(0);
  });
});

import { platformLeadContacts } from "@shared/marketing";

describe("platformLeadContacts", () => {
  const updatedAt = new Date("2026-12-10T12:00:00Z");
  it("separa por aceite e etapa, sem testes, admins nem quem pediu para sair", () => {
    const users = [
      { id: 1, email: "Ana@Exemplo.com", name: null, role: "user", marketingConsent: true, emailOptOutAt: null },
      { id: 2, email: "bia@exemplo.com", name: "Bia", role: "user", marketingConsent: false, emailOptOutAt: null },
      { id: 3, email: "teste@exemplo.com", name: null, role: "user", marketingConsent: true, emailOptOutAt: null },
      { id: 4, email: "saiu@exemplo.com", name: null, role: "user", marketingConsent: true, emailOptOutAt: updatedAt },
      { id: 5, email: "admin@exemplo.com", name: null, role: "admin", marketingConsent: true, emailOptOutAt: null },
      { id: 6, email: "cris@exemplo.com", name: null, role: "user", marketingConsent: false, emailOptOutAt: null },
    ];
    const companies = [{ userId: 1, name: "Studio Ana", responsibleName: "Ana Souza", phone: "14999990000", updatedAt }];
    const assessments = [
      { userId: 1, status: "submitted", paymentStatus: "pending", isTest: false },
      { userId: 3, status: "approved", paymentStatus: "paid", isTest: true },
      { userId: 6, status: "approved", paymentStatus: "paid", isTest: false },
    ];
    const result = platformLeadContacts(users, companies, assessments);
    expect(result.map(item => item.email)).toEqual(["ana@exemplo.com", "bia@exemplo.com", "cris@exemplo.com"]);
    expect(result[0]).toMatchObject({ name: "Ana Souza", company: "Studio Ana", origin: "inscritos", tags: ["plataforma", "aceitou-receber", "resultado-gratuito"] });
    expect(result[1]).toMatchObject({ origin: "clientes", tags: ["plataforma", "sem-aceite", "sem-diagnostico"] });
    expect(result[2].tags).toContain("relatorio-completo");
  });
});

describe("modelo visual em HTML", () => {
  const modelo = `<!doctype html><html><head><link href="https://fonts.googleapis.com/css2?family=Outfit" rel="stylesheet"><style>p{margin:0}</style></head><body><p>Olá, {{nome}}!</p><a href="https://diagnostico.taynaracampos.com.br">Fazer meu diagnóstico</a><a href="{{descadastro}}">Não quero mais receber estes e-mails</a></body></html>`;

  it("reconhece o HTML e troca nome, links e descadastro", async () => {
    const { renderCampaignEmail, isHtmlBody } = await import("@shared/marketing");
    expect(isHtmlBody(modelo)).toBe(true);
    expect(isHtmlBody("Olá, {{nome}}!")).toBe(false);
    const { html, text } = renderCampaignEmail({ body: modelo, name: "ana <b>souza", trackLink: url => `https://t/${encodeURIComponent(url)}`, pixelUrl: "https://p/1.gif", unsubscribeUrl: "https://sair/x" });
    expect(html).toContain("Olá, Ana!");
    expect(html).toContain('href="https://t/https%3A%2F%2Fdiagnostico.taynaracampos.com.br"');
    expect(html).toContain('href="https://fonts.googleapis.com/css2?family=Outfit"');
    expect(html).toContain('href="https://sair/x"');
    expect(html.match(/Não quero mais receber/g)?.length).toBe(1);
    expect(html).toContain('<img src="https://p/1.gif"');
    expect(html.indexOf("https://p/1.gif")).toBeLessThan(html.indexOf("</body>"));
    expect(text).toContain("Olá, Ana!");
    expect(text).not.toContain("p{margin");
  });

  it("sem nome some a vírgula e sem {{descadastro}} o link entra no fim", async () => {
    const { renderCampaignEmail } = await import("@shared/marketing");
    const { html, text } = renderCampaignEmail({ body: "<html><body><p>Olá, {{nome}}!</p></body></html>", name: null, unsubscribeUrl: "https://sair/y" });
    expect(html).toContain("<p>Olá!</p>");
    expect(html).toContain('href="https://sair/y"');
    expect(text).toContain("Não quero mais receber estes e-mails: https://sair/y");
  });
});
