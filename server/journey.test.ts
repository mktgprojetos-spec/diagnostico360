import { describe, expect, it } from "vitest";
import { CLIENT_JOURNEY_EVENTS, JOURNEY_EVENTS, PLANNING_FUNNEL } from "@shared/journey";
import { LEAD_STAGES, leadStageOf, reachedMilestones } from "@shared/leadStage";

const approved = { status: "approved", paymentStatus: "paid", currentStep: 9, reportViewedAt: new Date() };

describe("jornada rastreável", () => {
  it("a tela só pode registrar cliques e escolhas; pagamentos e sessões vêm do servidor", () => {
    expect(CLIENT_JOURNEY_EVENTS).toEqual(["planejamento_interesse", "planejamento_prazo_escolhido", "sessao_agenda_aberta", "agenda_baixada"]);
    for (const event of PLANNING_FUNNEL) expect(JOURNEY_EVENTS[event]).toBeTruthy();
  });

  it("o funil de leads mostra quem clicou ou abriu o pagamento e não contratou", () => {
    expect(leadStageOf({ hasCompany: true, assessment: approved, sessionBooked: false, planInterest: true })).toBe("plan_interest");
    expect(leadStageOf({ hasCompany: true, assessment: approved, sessionBooked: false, planInterest: true, planCheckout: true })).toBe("plan_checkout");
    expect(leadStageOf({ hasCompany: true, assessment: approved, sessionBooked: false, planInterest: true, planCheckout: true, planPaid: true })).toBe("plan_paid");
    expect(LEAD_STAGES.indexOf("plan_interest")).toBeGreaterThan(LEAD_STAGES.indexOf("report_viewed"));
    expect(reachedMilestones("plan_checkout", { paid: true, emailSent: true })).toMatchObject({ viewed: true, interest: true, plan: false });
  });
});
