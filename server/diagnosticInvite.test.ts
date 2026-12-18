import { describe, expect, it } from "vitest";
import { inviteDecision, type InviteAssessment, type InviteUser } from "./diagnosticInvite";
import { diagnosticInviteContent } from "./email";

const now = new Date("2026-12-18T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);
const user = (over: Partial<InviteUser> = {}): InviteUser => ({ id: 1, email: "ana@exemplo.com", role: "user", createdAt: hoursAgo(30), diagnosticInviteSentAt: null, emailOptOutAt: null, ...over });
const assessment = (over: Partial<InviteAssessment> = {}): InviteAssessment => ({ id: 10, userId: 1, status: "draft", paymentStatus: "pending", isTest: false, createdAt: hoursAgo(29), ...over });

describe("inviteDecision", () => {
  it("convida quem se cadastrou há mais de 24h e não começou", () => {
    expect(inviteDecision(user(), [], now)).toEqual({ hasDraft: false, draftId: null });
  });

  it("usa a versão 'continue de onde parou' para quem tem rascunho", () => {
    expect(inviteDecision(user(), [assessment()], now)).toEqual({ hasDraft: true, draftId: 10 });
  });

  it("espera 24 horas e ignora cadastros com mais de 30 dias", () => {
    expect(inviteDecision(user({ createdAt: hoursAgo(5) }), [], now)).toBeNull();
    expect(inviteDecision(user({ createdAt: hoursAgo(31 * 24) }), [], now)).toBeNull();
  });

  it("não convida quem já enviou, pagou, é teste, já foi convidado ou pediu para sair", () => {
    expect(inviteDecision(user(), [assessment({ status: "submitted" })], now)).toBeNull();
    expect(inviteDecision(user(), [assessment({ paymentStatus: "paid" })], now)).toBeNull();
    expect(inviteDecision(user(), [assessment({ isTest: true })], now)).toBeNull();
    expect(inviteDecision(user({ diagnosticInviteSentAt: hoursAgo(2) }), [], now)).toBeNull();
    expect(inviteDecision(user({ emailOptOutAt: hoursAgo(2) }), [], now)).toBeNull();
    expect(inviteDecision(user({ role: "admin" }), [], now)).toBeNull();
    expect(inviteDecision(user({ email: null }), [], now)).toBeNull();
  });
});

describe("diagnosticInviteContent", () => {
  const base = { name: "Ana Souza", link: "https://exemplo.com/api/auth/email?token=x&next=%2Fcomecar", unsubscribeUrl: "https://exemplo.com/api/email/sair?token=y" };

  it("traz o link pessoal, o descadastro e o primeiro nome", () => {
    const content = diagnosticInviteContent({ ...base, hasDraft: false });
    expect(content.subject).toBe("Seu negócio está travado? Descubra por onde começar");
    expect(content.html).toContain(base.link);
    expect(content.html).toContain(base.unsubscribeUrl);
    expect(content.html).toContain("Olá, Ana!");
    expect(content.html).toContain("Fazer meu diagnóstico inicial gratuito");
    expect(content.text).toContain(base.unsubscribeUrl);
  });

  it("segue as regras de texto: sem preço, sem prometer vídeo, sem frase de cadastro no rodapé", () => {
    const { html, text } = diagnosticInviteContent({ ...base, hasDraft: true });
    for (const value of [html, text]) {
      expect(value).not.toMatch(/R\$\s?\d/);
      expect(value.toLowerCase()).not.toContain("vídeo");
      expect(value).not.toContain("se cadastrou para receber");
    }
    expect(html).toContain("Continuar meu diagnóstico");
  });

  it("escapa o nome digitado pela pessoa", () => {
    const { html } = diagnosticInviteContent({ ...base, name: "<b>Zé</b>", hasDraft: false });
    expect(html).not.toContain("<b>Zé</b>");
  });
});
