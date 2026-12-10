import { describe, expect, it } from "vitest";
import { newAssessmentRule } from "@shared/reassessment";

const now = new Date("2026-12-10T12:00:00-03:00");
const day = 24 * 60 * 60 * 1000;

describe("novo diagnóstico", () => {
  it("quem só fez o diagnóstico gratuito não pode refazer, em nenhum prazo", () => {
    const rule = newAssessmentRule([{ id: 7, status: "submitted", paymentStatus: "pending", submittedAt: new Date(now.getTime() - 400 * day) }], now);
    expect(rule).toEqual({ allowed: false, reason: "free_used", assessmentId: 7 });
  });
  it("quem contratou pode refazer depois de 90 dias", () => {
    expect(newAssessmentRule([{ id: 1, status: "approved", paymentStatus: "paid", submittedAt: new Date(now.getTime() - 30 * day) }], now)).toMatchObject({ allowed: false, reason: "maturation" });
    expect(newAssessmentRule([{ id: 1, status: "approved", paymentStatus: "paid", submittedAt: new Date(now.getTime() - 91 * day) }], now)).toEqual({ allowed: true });
  });
  it("quem ainda não concluiu nenhum pode começar", () => {
    expect(newAssessmentRule([], now)).toEqual({ allowed: true });
    expect(newAssessmentRule([{ id: 2, status: "draft", paymentStatus: "pending", submittedAt: null }], now)).toEqual({ allowed: true });
  });
});
