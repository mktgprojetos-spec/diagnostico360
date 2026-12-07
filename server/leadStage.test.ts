import { describe, expect, it } from "vitest";
import { leadStageOf, reachedMilestones } from "@shared/leadStage";

const a = (status: string, paymentStatus = "pending", extra: Record<string, unknown> = {}) => ({ status, paymentStatus, currentStep: 9, ...extra });

describe("jornada do lead", () => {
  it("acompanha cada etapa, do e-mail até a sessão de clareza", () => {
    expect(leadStageOf({ hasCompany: false, assessment: null, sessionBooked: false })).toBe("signed_up");
    expect(leadStageOf({ hasCompany: true, assessment: null, sessionBooked: false })).toBe("started");
    expect(leadStageOf({ hasCompany: true, assessment: a("draft", "pending", { currentStep: 0 }), sessionBooked: false })).toBe("started");
    expect(leadStageOf({ hasCompany: true, assessment: a("draft", "pending", { currentStep: 3 }), sessionBooked: false })).toBe("answering");
    expect(leadStageOf({ hasCompany: true, assessment: a("submitted"), sessionBooked: false })).toBe("initial_result");
    expect(leadStageOf({ hasCompany: true, assessment: a("submitted", "paid"), sessionBooked: false })).toBe("to_review");
    expect(leadStageOf({ hasCompany: true, assessment: a("in_review", "paid"), sessionBooked: false })).toBe("to_review");
    expect(leadStageOf({ hasCompany: true, assessment: a("approved", "paid"), sessionBooked: false })).toBe("report_sent");
    expect(leadStageOf({ hasCompany: true, assessment: a("approved", "paid", { reportViewedAt: new Date() }), sessionBooked: false })).toBe("report_viewed");
    expect(leadStageOf({ hasCompany: true, assessment: a("approved", "paid"), sessionBooked: true })).toBe("session_booked");
  });

  it("marca os marcos alcançados", () => {
    expect(reachedMilestones("initial_result", { paid: false, emailSent: false })).toMatchObject({ signup: true, answered: true, paid: false, sent: false });
    expect(reachedMilestones("report_viewed", { paid: true, emailSent: true })).toMatchObject({ paid: true, sent: true, viewed: true, session: false });
  });
});

import { confidenceExplanation } from "@shared/confidence";
describe("explicação da confiança", () => {
  it("explica o nível e quantas ficaram como Não informado", () => {
    expect(confidenceExplanation("Moderada", 1)).toContain("1 pergunta como “Não informado”");
    expect(confidenceExplanation("Moderada", 1)).toContain("sobe para alta");
    expect(confidenceExplanation("Alta", 0)).not.toContain("Não informado");
    expect(confidenceExplanation("Baixa", 6)).toContain("6 perguntas");
  });
});
