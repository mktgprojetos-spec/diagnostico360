import { describe, expect, it } from "vitest";
import { parsePlanData } from "@shared/planning";
import { goalCounts, goalProgress, googleCalendarLink, planCalendarIcs, planScore, setActionStatus, stepReward, weeklyStreak } from "@shared/planProgress";

const base = () => parsePlanData({
  context: { startDate: "2027-01-01", horizonMonths: 6 },
  objectives: [
    { id: "o1", title: "Previsibilidade", kpis: [] },
    { id: "o2", title: "Clientes novos", kpis: [] },
    { id: "o3", title: "Margem", kpis: [] },
  ],
  initiatives: [
    { id: "i1", title: "Registro de vendas", objectiveId: "o1", impact: 4, urgency: 4, effort: 2, status: "aprovada", origin: { kind: "manual" } },
    { id: "i2", title: "Etapas da venda", objectiveId: "o2", impact: 4, urgency: 3, effort: 2, status: "aprovada", origin: { kind: "manual" } },
    { id: "i3", title: "Preço", objectiveId: "o3", impact: 3, urgency: 3, effort: 3, status: "proposta", origin: { kind: "manual" } },
  ],
  actions: [
    { id: "a1", initiativeId: "i1", what: "Planilha", who: "Ana", start: "2027-01-04", end: "2027-01-29" },
    { id: "a2", initiativeId: "i1", what: "Rotina semanal", who: "Ana", start: "2027-02-01", end: "2027-02-26" },
    { id: "a3", initiativeId: "i2", what: "Etapas, prazos; revisão", who: "Taynara", start: "2027-02-01", end: "2027-03-31", how: "Mapear o funil" },
  ],
});

describe("andamento das metas", () => {
  it("separa metas a decidir, decididas, em execução e concluídas", () => {
    let plan = base();
    expect(goalCounts(plan)).toMatchObject({ total: 3, a_decidir: 1, decidida: 2, em_execucao: 0, concluida: 0 });
    plan = setActionStatus(plan, "a1", "concluida", "2027-01-20");
    expect(goalProgress(plan).find(g => g.id === "o1")!.stage).toBe("em_execucao");
    plan = setActionStatus(plan, "a2", "concluida", "2027-02-10");
    expect(goalProgress(plan).find(g => g.id === "o1")).toMatchObject({ stage: "concluida", done: 2, steps: 2 });
  });

  it("registra o dia da conclusão e limpa ao reabrir", () => {
    let plan = setActionStatus(base(), "a1", "concluida", "2027-01-20");
    expect(plan.actions.find(a => a.id === "a1")!.doneAt).toBe("2027-01-20");
    plan = setActionStatus(plan, "a1", "concluida", "2027-02-02");
    expect(plan.actions.find(a => a.id === "a1")!.doneAt).toBe("2027-01-20");
    plan = setActionStatus(plan, "a1", "em_andamento", "2027-02-02");
    expect(plan.actions.find(a => a.id === "a1")!.doneAt).toBe("");
  });
});

describe("pontuação do cronograma", () => {
  it("dá pontos por etapa, bônus no prazo, projeto e meta concluídos", () => {
    let plan = base();
    expect(planScore(plan, "2027-01-10")).toMatchObject({ points: 0, level: "Largada", done: 0, steps: 3 });
    plan = setActionStatus(plan, "a1", "concluida", "2027-01-20");
    expect(planScore(plan, "2027-01-21").points).toBe(15);
    plan = setActionStatus(plan, "a2", "concluida", "2027-03-05"); // depois do prazo: sem bônus
    const score = planScore(plan, "2027-03-06");
    expect(score.points).toBe(15 + 10 + 20 + 50);
    expect(score.level).toBe("Ritmo firme");
    expect(score.badges.find(b => b.id === "projeto")!.earned).toBe(true);
    expect(score.badges.find(b => b.id === "meta")!.earned).toBe(true);
    expect(score.badges.find(b => b.id === "final")!.earned).toBe(false);
  });

  it("mostra quanto a etapa vale antes do clique", () => {
    const action = base().actions[0];
    expect(stepReward(action, "2027-01-15")).toBe(15);
    expect(stepReward(action, "2027-02-15")).toBe(10);
  });

  it("conta semanas seguidas com etapa concluída", () => {
    const actions = parsePlanData({ actions: [
      { id: "x1", initiativeId: "i", what: "a", status: "concluida", doneAt: "2027-01-12" },
      { id: "x2", initiativeId: "i", what: "b", status: "concluida", doneAt: "2027-01-19" },
      { id: "x3", initiativeId: "i", what: "c", status: "concluida", doneAt: "2027-01-27" },
    ] }).actions;
    expect(weeklyStreak(actions, "2027-01-28")).toBe(3);
    expect(weeklyStreak(actions, "2027-02-02")).toBe(3); // semana atual ainda sem etapa: conta até a anterior
    expect(weeklyStreak(actions, "2027-02-09")).toBe(0);
  });
});

describe("agenda", () => {
  it("gera um .ics com um evento de dia inteiro por etapa aberta", () => {
    const plan = setActionStatus(base(), "a1", "concluida", "2027-01-20");
    const ics = planCalendarIcs(plan, { planId: 7, companyName: "Empresa X", stamp: new Date("2027-01-01T12:00:00Z") });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain("UID:plano-7-a3@taynaracampos.com.br");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270331");
    expect(ics).toContain("DTEND;VALUE=DATE:20270401");
    expect(ics).toContain("SUMMARY:Prazo: Etapas\\, prazos\\; revisão");
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics).not.toContain("Planilha");
  });

  it("monta o link do Google Agenda no dia do prazo", () => {
    const link = googleCalendarLink(base().actions[2], "Etapas da venda");
    const url = new URL(link);
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("dates")).toBe("20270331/20270401");
    expect(url.searchParams.get("text")).toBe("Prazo: Etapas, prazos; revisão");
  });
});
