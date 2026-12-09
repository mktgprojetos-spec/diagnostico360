import { describe, expect, it } from "vitest";
import { parsePlanData } from "@shared/planning";
import { applyDecision, approvedProjects, attackOrder, kpiTrajectory, monthlyLoad, monthsOverCapacity, parseKpiNumber, pendingDecisions } from "@shared/planDecisions";

const base = () => parsePlanData({
  context: { startDate: "2027-01-01", horizonMonths: 6, capacityHours: 30 },
  objectives: [
    { id: "o1", title: "Previsibilidade", kpis: [{ id: "k1", name: "Faturamento mensal", baseline: "R$ 25 mil", target: "R$ 40 mil", deadline: "2027-06-30" }] },
    { id: "o2", title: "Clientes novos", kpis: [] },
  ],
  initiatives: [
    { id: "i1", title: "Registro de vendas", objectiveId: "o1", impact: 4, urgency: 5, effort: 2, status: "aprovada", origin: { kind: "manual" } },
    { id: "i2", title: "Etapas da venda", objectiveId: "o1", impact: 4, urgency: 4, effort: 2, status: "aprovada", origin: { kind: "manual" } },
    { id: "i3", title: "Curso online", objectiveId: "o1", impact: 4, urgency: 3, effort: 3, status: "aprovada", origin: { kind: "manual" } },
    { id: "i4", title: "Preço com margem", objectiveId: "o1", impact: 4, urgency: 3, effort: 3, costEstimate: 1200, status: "proposta", origin: { kind: "manual" } },
  ],
  actions: [
    { id: "a1", initiativeId: "i1", what: "Planilha", who: "Assistente", start: "2027-01-04", end: "2027-01-29", hours: 8 },
    { id: "a2", initiativeId: "i2", what: "Etapas", who: "Taynara", start: "2027-02-01", end: "2027-03-31", hours: 10, howMuch: 800 },
    { id: "a3", initiativeId: "i3", what: "Curso", who: "Taynara", start: "2027-03-01", end: "2027-09-30", hours: 25, howMuch: 3500 },
  ],
});

describe("painel de decisão", () => {
  it("lê números de metas escritos de vários jeitos", () => {
    expect(parseKpiNumber("R$ 25 mil")).toBe(25000);
    expect(parseKpiNumber("25.000")).toBe(25000);
    expect(parseKpiNumber("2,5 mil")).toBe(2500);
    expect(parseKpiNumber("40k")).toBe(40000);
    expect(parseKpiNumber("6 clientes")).toBe(6);
    expect(parseKpiNumber("a medir")).toBeNull();
  });

  it("trajetória da meta: marcos mensais em linha reta até o prazo", () => {
    const plan = base();
    const t = kpiTrajectory(plan.objectives[0].kpis[0], plan)!;
    expect(t.points).toHaveLength(6);
    expect(t.step).toBe(2500);
    expect(t.points[5].value).toBe(40000);
  });

  it("carga por mês soma as horas das ações aprovadas nos meses em que acontecem", () => {
    const load = monthlyLoad(base());
    expect(load.map(m => m.total)).toEqual([8, 10, 35, 25, 25, 25]);
    expect(monthsOverCapacity(base()).map(m => m.key)).toEqual(["2027-03"]);
  });

  it("decisões na ordem que travam o plano: prazo, meta sem indicador, aprovação", () => {
    const decisions = pendingDecisions(base(), "semestral");
    expect(decisions.map(d => d.key)).toEqual(["prazo:i3", "meta:o2", "aprovar:i4"]);
    const adiar = decisions[0].choices.find(c => c.id === "adiar")!;
    expect(adiar.deltas.map(d => d.text.replace(/\s/g, " "))).toEqual(expect.arrayContaining(["−R$ 3.500", "março cabe na agenda", "−1 projeto"]));
    const aprovar = decisions[2].choices.find(c => c.id === "aprovar")!;
    expect(aprovar.deltas.map(d => d.text.replace(/\s/g, " "))).toContain("+R$ 1.200");
  });

  it("aplicar uma escolha muda o plano e registra no histórico", () => {
    const plan = base();
    const [prazo] = pendingDecisions(plan, "semestral");
    const encurtar = prazo.choices.find(c => c.id === "encurtar")!;
    const after = applyDecision(plan, prazo, encurtar, new Date("2026-12-09T12:00:00Z")).plan;
    expect(after.actions.find(a => a.id === "a3")!.end).toBe("2027-06-30");
    expect(after.decisionLog[0].text).toContain("encurtar até 30/06/2027");
    expect(pendingDecisions(after, "semestral").some(d => d.key === "prazo:i3")).toBe(false);
  });

  it("ordem de ataque: maior prioridade primeiro", () => {
    expect(attackOrder(approvedProjects(base())).map(p => p.id)).toEqual(["i1", "i2", "i3"]);
  });
});
