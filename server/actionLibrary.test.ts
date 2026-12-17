import { describe, expect, it } from "vitest";
import { ACTION_LIBRARY, guessLibraryGoal, libraryActionCount } from "@shared/actionLibrary";
import { SERVICE_MENU, executionLabel } from "@shared/planning";

describe("cardápio de oportunidades", () => {
  it("tem as 58 ações da planilha, todas com indicador e dica, sem ids repetidos", () => {
    expect(libraryActionCount).toBe(58);
    const ids = ACTION_LIBRARY.flatMap(g => g.actions.map(a => a.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const action of ACTION_LIBRARY.flatMap(g => g.actions)) {
      expect(action.kpis.trim().length).toBeGreaterThan(3);
      expect(action.tip.trim().length).toBeGreaterThan(10);
    }
  });

  it("sorteios e concursos trazem o alerta de autorização; avaliações sem incentivo", () => {
    const all = ACTION_LIBRARY.flatMap(g => g.actions);
    for (const id of ["com-sorteio", "ind-concurso"]) expect(all.find(a => a.id === id)?.tip).toContain("Lei 5.768/1971");
    expect(all.some(a => /incentivos? para avalia/i.test(a.title))).toBe(false);
  });

  it("sugere o tipo de meta pelo título", () => {
    expect(guessLibraryGoal("Aumentar as vendas por indicação")).toMatch(/vendas|indicacoes/);
    expect(guessLibraryGoal("Gerar 40 leads qualificados por mês")).toBe("leads");
    expect(guessLibraryGoal("Fortalecer a marca na região")).toBe("reconhecimento");
    expect(guessLibraryGoal("Meta sem palavra-chave")).toBe("reconhecimento");
    expect(guessLibraryGoal("Ter previsibilidade de vendas")).toBe("vendas");
  });

  it("serviços seguem a esteira da consultoria, sem serviços de execução de agência", () => {
    const names = SERVICE_MENU.map(s => s.name.toLowerCase()).join(" | ");
    expect(names).not.toMatch(/mídia paga|tráfego|identidade visual|gestão de redes/);
    expect(SERVICE_MENU.some(s => s.id === "acompanhamento")).toBe(true);
    expect(SERVICE_MENU.some(s => s.id === "mentoria")).toBe(true);
  });

  it("descreve quem executa, inclusive serviços antigos e parceiros", () => {
    expect(executionLabel({ execution: "interna", serviceId: "", partner: "" })).toBe("Equipe do cliente");
    expect(executionLabel({ execution: "apoio", serviceId: "acompanhamento", partner: "" })).toBe("Consultoria: Gestão Estratégica e Acompanhamento");
    // Serviço que saiu da lista (planos antigos) não reaparece com o nome antigo.
    expect(executionLabel({ execution: "apoio", serviceId: "midia_paga", partner: "" })).toBe("Consultoria: serviço a definir");
    expect(executionLabel({ execution: "parceiro", serviceId: "", partner: "Estúdio X" })).toBe("Parceiro indicado: Estúdio X");
  });
});

describe("fase 3 só para a consultora", () => {
  it("a visão do cliente tira quem executa e os serviços citados nas etapas", async () => {
    const { clientSafePlan, parsePlanData, PHASE3_VISIBLE_TO_CLIENT } = await import("@shared/planning");
    expect(PHASE3_VISIBLE_TO_CLIENT).toBe(false);
    const plan = parsePlanData({});
    plan.initiatives.push({ id: "i", title: "Projeto", description: "", objectiveId: "", impact: 3, urgency: 3, effort: 3, costEstimate: 0, status: "aprovada", execution: "parceiro", serviceId: "", partner: "Estúdio X", origin: { source: "manual", ref: "", label: "" } } as never);
    plan.actions.push({ id: "a", initiativeId: "i", what: "Etapa", why: "", where: "", who: "", start: "", end: "", how: "", howMuch: 0, resources: "Parceiro indicado: Estúdio X", status: "nao_iniciada", hours: 0, doneAt: "" });
    plan.actions.push({ id: "b", initiativeId: "i", what: "Outra", why: "", where: "", who: "", start: "", end: "", how: "", howMuch: 0, resources: "Planilha de vendas", status: "nao_iniciada", hours: 0, doneAt: "" });
    const safe = clientSafePlan(plan);
    expect(safe.initiatives[0]).toMatchObject({ execution: "interna", partner: "", serviceId: "" });
    expect(safe.actions.map(a => a.resources)).toEqual(["", "Planilha de vendas"]);
    expect(JSON.stringify(safe)).not.toContain("Estúdio X");
  });
});

describe("cardápio: recomendadas", () => {
  it("cada meta tem 3 recomendadas válidas e frase de benefício em todas as ações", async () => {
    const { ACTION_LIBRARY, libraryView } = await import("@shared/actionLibrary");
    for (const goal of ACTION_LIBRARY) {
      for (const id of goal.recommended) expect(goal.actions.some(a => a.id === id)).toBe(true);
      const view = libraryView(goal.id, false);
      expect(view.recommended).toHaveLength(Math.min(3, goal.actions.filter(a => !a.products).length));
      expect(view.recommended.some(a => view.others.includes(a))).toBe(false);
      for (const action of goal.actions) expect(action.benefit.length).toBeGreaterThan(15);
    }
    expect(libraryView("vendas", false).others.some(a => a.products)).toBe(false);
    expect(libraryView("vendas", true).hiddenProducts).toBe(0);
  });
});
