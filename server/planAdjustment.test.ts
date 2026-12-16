import { describe, expect, it } from "vitest";
import { activeCredit, adjustmentAmount, adjustmentKind, adjustmentSummary, creditExpiresAt, parseAdjustment, sessionBookableFrom, type PlanAdjustment } from "@shared/planAdjustment";
import { leadStageOf, reachedMilestones } from "@shared/leadStage";

const ymd = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(date);

describe("contratação antes da sessão de clareza", () => {
  it("a sessão abre às 00:00 de Brasília do 8º dia (o dia do pagamento é o 1º)", () => {
    expect(ymd(sessionBookableFrom(new Date("2026-12-15T23:30:00-03:00")))).toBe("2026-12-22, 00:00");
    // 01:00 UTC do dia 16 ainda é dia 15 em Brasília.
    expect(ymd(sessionBookableFrom(new Date("2026-12-16T01:00:00Z")))).toBe("2026-12-22, 00:00");
    expect(ymd(sessionBookableFrom(new Date("2026-12-28T10:00:00-03:00")))).toBe("2027-01-04, 00:00");
  });

  it("o crédito vale 6 meses, até o fim do dia", () => {
    expect(ymd(creditExpiresAt(new Date("2026-12-15T12:00:00-03:00")))).toBe("2027-06-15, 23:59");
    expect(ymd(creditExpiresAt(new Date("2026-08-31T12:00:00-03:00")))).toBe("2027-02-28, 23:59");
  });

  it("upgrade paga a diferença; downgrade gera a diferença em crédito", () => {
    expect(adjustmentKind("trimestral", "semestral")).toBe("upgrade");
    expect(adjustmentKind("anual", "trimestral")).toBe("downgrade");
    expect(adjustmentAmount(159700, 269700, "upgrade")).toBe(110000);
    expect(adjustmentAmount(269700, 159700, "downgrade")).toBe(110000);
    // Teste sem cobrança: o upgrade cobra o prazo inteiro, o downgrade não gera crédito.
    expect(adjustmentAmount(0, 269700, "upgrade")).toBe(269700);
    expect(adjustmentAmount(0, 159700, "downgrade")).toBe(0);
  });

  it("crédito só conta enquanto válido e quando o cliente escolheu crédito", () => {
    const base: PlanAdjustment = { kind: "downgrade", from: "semestral", to: "trimestral", amountInCents: 110000, note: "", status: "credito", proposedAt: "2026-12-20T10:00:00Z", decidedAt: "2026-12-21T10:00:00Z", paymentId: null, creditExpiresAt: "2027-06-21T23:59:59-03:00", refundedAt: null, decidedBy: "cliente" };
    expect(activeCredit(base, new Date("2027-01-10T00:00:00Z"))).toEqual({ amountInCents: 110000, expiresAt: base.creditExpiresAt });
    expect(activeCredit(base, new Date("2027-07-01T00:00:00Z"))).toBeNull();
    expect(activeCredit({ ...base, status: "devolucao_pendente" })).toBeNull();
    expect(adjustmentSummary(base)).toContain("crédito");
    expect(parseAdjustment(JSON.stringify(base))).toEqual(base);
    expect(parseAdjustment("lixo")).toBeNull();
  });

  it("o funil mostra quem contratou e ainda não marcou a sessão", () => {
    const approved = { status: "approved", paymentStatus: "paid", currentStep: 9, reportViewedAt: new Date() };
    expect(leadStageOf({ hasCompany: true, assessment: approved, sessionBooked: false, planPaid: true })).toBe("plan_paid");
    expect(leadStageOf({ hasCompany: true, assessment: approved, sessionBooked: true, planPaid: true })).toBe("session_booked");
    expect(reachedMilestones("plan_paid", { paid: true, emailSent: true })).toMatchObject({ viewed: true, plan: true, session: false });
  });
});
