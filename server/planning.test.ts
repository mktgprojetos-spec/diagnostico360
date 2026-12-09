import { describe, expect, it } from "vitest";
import {
  actionSpan, ansoffStrategy, approveInitiative, bcgQuadrant, collectOpportunitySuggestions, computeRfm, contentCoverage, emptyPlan,
  PLAN_TIERS, actionsBeyondHorizon, planEndDate, geEvaluation, inheritedUrgency, initiativePriority, minimumTierFor, tierAllows, tierViolations, opportunityQuadrant, parsePlanData, parseRfmCsv, planHealth, planSummary, rankProblems, rfmSegmentFor,
  riskLevel, roadmapMonths, seedPlanFromDiagnostic, unapproveInitiative, type PlanData,
} from "@shared/planning";
import { calculateDiagnostic } from "./diagnostic";
import { cleanTranscript } from "./planning";

const answers = { A1: 1, A2: 1, A3: 0, B1: 3, B2: 3, B3: 4, C1: 2, C2: 2, C3: 1, D1: 1, D2: 2, D3: 1, E1: 3, E2: 3, E3: 3, F1: 2, F2: 2, F3: 2, G1: 0, G2: 1, G3: null, H1: 2, H2: 2, H3: 3 };

describe("ponte diagnóstico → planejamento", () => {
  const diagnostic = calculateDiagnostic(answers);
  const plan = seedPlanFromDiagnostic(diagnostic, { challenge: "Vendas caíram e não sabemos por quê.", expectation: "Voltar a crescer." }, new Date("2026-11-26T12:00:00Z"));

  it("leva forças e fraquezas das notas para a SWOT, com origem rastreável", () => {
    expect(plan.swot.some(item => item.quadrant === "S" && item.origin.refId === "positioning")).toBe(true);
    expect(plan.swot.some(item => item.quadrant === "W" && item.origin.refId === "strategy")).toBe(true);
    expect(plan.swot.every(item => item.origin.kind === "diagnostico")).toBe(true);
  });

  it("cria problemas GUT a partir das prioridades, com G pela nota e U/T a validar", () => {
    expect(plan.problems).toHaveLength(5);
    const strategy = plan.problems.find(p => p.origin.refId === "strategy")!;
    expect(strategy.g).toBe(5); // nota 17 → gravidade máxima
    expect(plan.problems.every(p => p.u === 3 && p.t === 3 && !p.validated)).toBe(true);
  });

  it("monta um roteiro enxuto: desafio, uma pergunta por dimensão frágil e a expectativa (lacunas ficam no questionário)", () => {
    expect(plan.questions[0].text).toContain("Vendas caíram");
    expect(plan.questions.some(q => q.linkedTo === "lacunas")).toBe(false);
    expect(plan.questions.filter(q => q.linkedTo.startsWith("dimensao:")).length).toBeLessThanOrEqual(3);
    expect(plan.questions.some(q => q.linkedTo === "objetivos")).toBe(true);
    expect(plan.context.startDate).toBe("2026-12-01");
  });

  it("é determinístico: mesmas respostas geram a mesma estrutura", () => {
    const again = seedPlanFromDiagnostic(diagnostic, { challenge: "Vendas caíram e não sabemos por quê.", expectation: "Voltar a crescer." }, new Date("2026-11-26T12:00:00Z"));
    const strip = (p: PlanData) => JSON.stringify({ ...p, swot: p.swot.map(({ id, ...rest }) => rest), problems: p.problems.map(({ id, ...rest }) => rest), questions: p.questions.map(({ id, ...rest }) => rest) });
    expect(strip(again)).toBe(strip(plan));
  });
});

describe("matrizes", () => {
  it("GUT multiplica e ordena", () => {
    const ranked = rankProblems([{ id: "a", title: "A", description: "", g: 2, u: 2, t: 2, validated: true, origin: { kind: "manual" } }, { id: "b", title: "B", description: "", g: 5, u: 4, t: 3, validated: true, origin: { kind: "manual" } }]);
    expect(ranked[0].id).toBe("b");
    expect(ranked[0].score).toBe(60);
  });

  it("BCG classifica pelos limites de crescimento e participação relativa", () => {
    expect(bcgQuadrant({ marketGrowth: 15, relativeShare: 1.5 })).toBe("estrela");
    expect(bcgQuadrant({ marketGrowth: 3, relativeShare: 2 })).toBe("vaca");
    expect(bcgQuadrant({ marketGrowth: 20, relativeShare: 0.4 })).toBe("interrogacao");
    expect(bcgQuadrant({ marketGrowth: 2, relativeShare: 0.3 })).toBe("abacaxi");
    expect(bcgQuadrant({ marketGrowth: 8, relativeShare: 1 }, 5)).toBe("estrela");
  });

  it("GE-McKinsey usa média dos fatores e a matriz 3×3", () => {
    expect(geEvaluation({ attractiveness: { tamanho: 5, crescimento: 4, margem: 4, concorrencia: 4 }, strength: { participacao: 3, diferenciacao: 3, capacidade: 3, preco: 3 } }).strategy).toBe("investir");
    expect(geEvaluation({ attractiveness: { tamanho: 3, crescimento: 3, margem: 3, concorrencia: 3 }, strength: { participacao: 3, diferenciacao: 3, capacidade: 3, preco: 3 } }).strategy).toBe("seletividade");
    expect(geEvaluation({ attractiveness: { tamanho: 1, crescimento: 2 }, strength: { participacao: 2 } }).strategy).toBe("colher");
    expect(geEvaluation({ attractiveness: {}, strength: {} }).strategy).toBeNull();
  });

  it("Ansoff cruza produto e mercado", () => {
    expect(ansoffStrategy({ product: "atual", market: "atual" })).toBe("penetracao");
    expect(ansoffStrategy({ product: "novo", market: "novo" })).toBe("diversificacao");
  });

  it("RFM pontua por quintis e segmenta", () => {
    const { customers } = parseRfmCsv("codigo;dias;compras;valor\n" + Array.from({ length: 10 }, (_, i) => `C${i};${(i + 1) * 30};${10 - i};${(10 - i) * 1000}`).join("\n"));
    expect(customers).toHaveLength(10);
    const rfm = computeRfm(customers);
    expect(rfm.scored[0].segment).toBe("campeoes");
    expect(rfm.scored[9].segment).toBe("perdidos");
    expect(rfm.segments.reduce((sum, s) => sum + s.count, 0)).toBe(10);
    expect(rfmSegmentFor(1, 5, 5)).toBe("nao_perder");
    expect(rfmSegmentFor(5, 1, 1)).toBe("novos");
  });

  it("matriz de conteúdo aponta quadrantes e etapas sem cobertura", () => {
    const coverage = contentCoverage([{ id: "1", title: "Guia", quadrant: "educar", funnel: "descoberta", channel: "", frequency: "", objectiveId: "", rfmSegment: "" }]);
    expect(coverage.missingQuadrants).toContain("Convencer");
    expect(coverage.missingStages).toContain("Decisão");
    expect(coverage.withoutObjective).toBe(1);
  });

  it("mapa de oportunidades separa impacto × esforço", () => {
    expect(opportunityQuadrant({ impact: 5, effort: 1 })).toBe("ganho_rapido");
    expect(opportunityQuadrant({ impact: 2, effort: 5 })).toBe("evitar");
  });
});

describe("conexões: matrizes → oportunidades → iniciativas → 5W2H", () => {
  function basePlan(): PlanData {
    const plan = emptyPlan();
    plan.objectives.push({ id: "obj1", title: "Aumentar a recorrência", description: "", perspective: "clientes", dimensionIds: [], kpis: [] });
    plan.swot.push({ id: "o1", quadrant: "O", text: "Demanda crescente por planos mensais", weight: 3, origin: { kind: "sessao" } });
    plan.offerings.push({ id: "p1", name: "Consultoria", revenue: 100000, marketGrowth: 20, relativeShare: 1.2, attractiveness: {}, strength: {}, notes: "" });
    plan.problems.push({ id: "pb1", title: "Baixa conversão", description: "", g: 4, u: 4, t: 3, validated: true, origin: { kind: "manual" } });
    plan.ishikawa.push({ problemId: "pb1", causes: [{ id: "c1", category: "metodo", text: "Sem follow-up das propostas", isRoot: true }] });
    return plan;
  }

  it("sugere oportunidades de SWOT, BCG e causas-raiz, sem duplicar o que já foi usado", () => {
    const plan = basePlan();
    const suggestions = collectOpportunitySuggestions(plan);
    expect(suggestions.map(s => s.origin.kind).sort()).toEqual(["bcg", "ishikawa", "swot"]);
    plan.opportunities.push({ id: "op1", title: suggestions[0].title, description: "", impact: 4, effort: 2, origin: suggestions[0].origin });
    expect(collectOpportunitySuggestions(plan)).toHaveLength(2);
  });

  it("só aprova iniciativa ligada a objetivo e cria a ação 5W2H uma única vez", () => {
    let plan = basePlan();
    plan.initiatives.push({ id: "i1", title: "Rotina de follow-up", description: "", objectiveId: "", impact: 4, urgency: 4, effort: 2, costEstimate: 500, status: "proposta", execution: "interna", serviceId: "", origin: { kind: "ishikawa", refId: "c1" } });
    expect(approveInitiative(plan, "i1").error).toBeTruthy();
    plan.initiatives[0].objectiveId = "obj1";
    plan = approveInitiative(plan, "i1").plan;
    plan = approveInitiative(plan, "i1").plan;
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0].why).toContain("Aumentar a recorrência");
    expect(plan.actions[0].howMuch).toBe(500);
    plan = unapproveInitiative(plan, "i1", "descartada");
    expect(plan.actions).toHaveLength(0);
  });

  it("iniciativa vinda de causa-raiz herda a urgência do problema na GUT", () => {
    const plan = basePlan();
    expect(inheritedUrgency(plan, { origin: { kind: "ishikawa", refId: "c1" } })).toBe(4);
    expect(inheritedUrgency(plan, { origin: { kind: "swot", refId: "o1" } })).toBe(3);
  });

  it("prioridade das iniciativas e nível de risco", () => {
    expect(initiativePriority({ impact: 5, urgency: 5, effort: 1 })).toBe(125);
    expect(initiativePriority({ impact: 1, urgency: 1, effort: 5 })).toBe(1);
    expect(riskLevel({ probability: 3, impact: 2 }).level).toBe("alto");
    expect(riskLevel({ probability: 1, impact: 2 }).level).toBe("baixo");
  });

  it("painel aponta lacunas e calcula prontidão", () => {
    let plan = basePlan();
    plan.initiatives.push({ id: "i1", title: "Rotina de follow-up", description: "", objectiveId: "obj1", impact: 4, urgency: 4, effort: 2, costEstimate: 500, status: "proposta", execution: "interna", serviceId: "", origin: { kind: "manual" } });
    plan = approveInitiative(plan, "i1").plan;
    const alerts = planHealth(plan).map(a => a.text).join(" | ");
    expect(alerts).toContain("sem indicador");
    expect(alerts).toContain("sem responsável ou prazo");
    plan.objectives[0].kpis.push({ id: "k1", name: "Clientes recorrentes", unit: "%", baseline: "20", target: "40", deadline: "2027-06-30", frequency: "mensal" });
    plan.actions[0] = { ...plan.actions[0], who: "Ana", start: "2026-12-01", end: "2027-02-28" };
    plan.risks.push({ id: "r1", initiativeId: "i1", text: "Equipe sem tempo", probability: 2, impact: 2, mitigation: "Bloquear agenda", owner: "Ana" });
    const summary = planSummary(plan, new Date("2026-11-26T12:00:00Z"));
    expect(summary.blocking).toBe(0);
    expect(summary.readiness).toBe(100);
    expect(summary.next90).toHaveLength(1);
    expect(summary.totalCost).toBe(500);
  });

  it("roadmap posiciona ações pelos meses do horizonte", () => {
    const months = roadmapMonths("2026-12-01", 12);
    expect(months[0].key).toBe("2026-12");
    expect(actionSpan({ start: "2027-01-10", end: "2027-03-05" }, months)).toEqual({ from: 1, to: 3 });
    expect(actionSpan({ start: "", end: "" }, months)).toBeNull();
    expect(actionSpan({ start: "2028-05-01", end: "2028-06-01" }, months)).toBeNull();
  });
});

describe("dados e materiais", () => {
  it("dados antigos ou incompletos recebem padrões em vez de quebrar", () => {
    const plan = parsePlanData({ objectives: [{ id: "x", title: "Crescer" }] });
    expect(plan.objectives[0].kpis).toEqual([]);
    expect(plan.context.horizonMonths).toBe(12);
    expect(parsePlanData("lixo").swot).toEqual([]);
  });

  it("limpa marcas de tempo de transcrições .vtt/.srt", () => {
    const text = cleanTranscript("WEBVTT\n\n1\n00:00:01.000 --> 00:00:04.000\nTaynara: Qual é a meta?\n\n2\n00:00:05,000 --> 00:00:07,000\nCliente: Dobrar a recorrência.");
    expect(text).toBe("Taynara: Qual é a meta?\n\nCliente: Dobrar a recorrência.");
  });
});

describe("prazos contratáveis", () => {
  function plan(): PlanData {
    const p = emptyPlan();
    p.objectives = [1, 2, 3].map(n => ({ id: `o${n}`, title: `Objetivo ${n}`, description: "", perspective: "clientes" as const, dimensionIds: [], kpis: [{ id: `k${n}`, name: "x", unit: "", baseline: "1", target: "2", deadline: "", frequency: "mensal" as const }, { id: `k${n}b`, name: "y", unit: "", baseline: "1", target: "2", deadline: "", frequency: "mensal" as const }] }));
    p.initiatives = Array.from({ length: 6 }, (_, n) => ({ id: `i${n}`, title: `Iniciativa ${n}`, description: "", objectiveId: "o1", impact: 3, urgency: 3, effort: 3, costEstimate: 0, status: "proposta" as const, execution: "interna" as const, serviceId: "", origin: { kind: "manual" as const } }));
    return p;
  }

  it("preços e entregáveis crescem com o prazo", () => {
    expect(PLAN_TIERS.trimestral.priceInCents).toBe(199700);
    expect(PLAN_TIERS.semestral.priceInCents).toBe(329700);
    expect(PLAN_TIERS.anual.priceInCents).toBe(499700);
    expect(PLAN_TIERS.trimestral.tools.length).toBeLessThan(PLAN_TIERS.semestral.tools.length);
    expect(PLAN_TIERS.semestral.tools.length).toBeLessThan(PLAN_TIERS.anual.tools.length);
    expect(PLAN_TIERS.trimestral.maxApprovedInitiatives).toBeLessThan(PLAN_TIERS.anual.maxApprovedInitiatives);
  });

  it("ferramentas liberadas por prazo; sem contratação nada é liberado", () => {
    expect(tierAllows(null, "swot")).toBe(false);
    expect(tierAllows("trimestral", "bcg")).toBe(false);
    expect(tierAllows("semestral", "bcg")).toBe(true);
    expect(tierAllows("semestral", "rfm")).toBe(false);
    expect(tierAllows("anual", "rfm")).toBe(true);
    expect(minimumTierFor("ge")).toBe("anual");
    expect(minimumTierFor("riscos")).toBe("semestral");
  });

  it("aponta o que excede o prazo e bloqueia aprovação acima do limite", () => {
    let p = plan();
    expect(tierViolations(p, "trimestral").join(" ")).toContain("até 2 objetivo");
    expect(tierViolations(p, "semestral")).toEqual([]);
    for (let n = 0; n < 5; n++) p = approveInitiative(p, `i${n}`, "trimestral").plan;
    expect(p.initiatives.filter(i => i.status === "aprovada")).toHaveLength(5);
    const blocked = approveInitiative(p, "i5", "trimestral");
    expect(blocked.error).toContain("até 5");
    expect(approveInitiative(p, "i5", "semestral").error).toBeUndefined();
  });

  it("sugestões de oportunidade respeitam as matrizes do prazo", () => {
    const p = emptyPlan();
    p.offerings.push({ id: "b", name: "Plano", revenue: 1, marketGrowth: 30, relativeShare: 2, attractiveness: {}, strength: {}, notes: "" });
    p.swot.push({ id: "o", quadrant: "O", text: "Demanda", weight: 2, origin: { kind: "manual" } });
    expect(collectOpportunitySuggestions(p, "trimestral").map(s => s.origin.kind)).toEqual(["swot"]);
    expect(collectOpportunitySuggestions(p, "semestral").map(s => s.origin.kind).sort()).toEqual(["bcg", "swot"]);
  });

  it("prontidão desconsidera riscos quando o prazo não inclui gestão de riscos", () => {
    let p = plan();
    p.objectives = p.objectives.slice(0, 1).map(o => ({ ...o, kpis: o.kpis.slice(0, 1) }));
    p = approveInitiative(p, "i0", "trimestral").plan;
    p.actions[0] = { ...p.actions[0], who: "Ana", start: "2026-12-01", end: "2027-01-31" };
    expect(planSummary(p, new Date("2026-11-29"), "trimestral").readiness).toBe(100);
    expect(planSummary(p, new Date("2026-11-29"), "semestral").readiness).toBe(85);
  });
});

describe("fim do prazo do plano", () => {
  it("calcula o último dia do horizonte", () => {
    expect(planEndDate({ startDate: "2026-12-01", horizonMonths: 3 })).toBe("2027-02-28");
    expect(planEndDate({ startDate: "2026-12-01", horizonMonths: 12 })).toBe("2027-11-30");
    expect(planEndDate({ startDate: "", horizonMonths: 3 })).toBe("");
  });

  it("aponta ações aprovadas que passam do prazo", () => {
    let p = emptyPlan();
    p.context.startDate = "2026-12-01";
    p.context.horizonMonths = 3;
    p.objectives.push({ id: "o", title: "O", description: "", perspective: "clientes", dimensionIds: [], kpis: [] });
    p.initiatives.push({ id: "i", title: "Plano mensal", description: "", objectiveId: "o", impact: 4, urgency: 3, effort: 3, costEstimate: 0, status: "proposta", execution: "interna", serviceId: "", origin: { kind: "manual" } });
    p = approveInitiative(p, "i").plan;
    p.actions[0] = { ...p.actions[0], who: "Ana", start: "2027-01-11", end: "2027-05-31" };
    expect(actionsBeyondHorizon(p)).toHaveLength(1);
    expect(planHealth(p, "trimestral").map(a => a.text).join(" ")).toContain("depois do fim do prazo do plano (28/02/2027)");
    p.actions[0] = { ...p.actions[0], end: "2027-02-26" };
    expect(actionsBeyondHorizon(p)).toHaveLength(0);
  });
});

describe("glossário em linguagem simples", () => {
  it("toda ferramenta tem nome simples, método, pergunta e como ler", async () => {
    const { TOOL_GUIDE, PLAN_TIERS } = await import("@shared/planning");
    for (const [key, guide] of Object.entries(TOOL_GUIDE)) {
      expect(guide.name, key).toBeTruthy();
      expect(guide.technical, key).toBeTruthy();
      expect(guide.question.endsWith("?"), key).toBe(true);
      expect(guide.howToRead.length, key).toBeGreaterThan(20);
    }
    for (const tier of Object.values(PLAN_TIERS)) for (const item of tier.deliverables) for (const key of item.guide) expect(TOOL_GUIDE[key], key).toBeDefined();
    expect(TOOL_GUIDE.acao.name).toBe("Plano de ação");
    expect(TOOL_GUIDE.acao.technical).toContain("5W2H");
  });
});

describe("preço do planejamento", () => {
  it("dezembro de 2026 usa o preço de lançamento, sem somar o desconto do diagnóstico", async () => {
    const { quotePlanPrice } = await import("@shared/planning");
    const quote = quotePlanPrice("anual", { now: new Date("2026-12-31T23:00:00-03:00"), diagnosticReleasedAt: new Date("2026-12-20T10:00:00-03:00") });
    expect(quote.priceInCents).toBe(399700);
    expect(quote.regularInCents).toBe(499700);
    expect(quote.reason).toBe("lancamento");
    expect(quote.monthlyInCents).toBe(33308);
    expect(quote.percentOff).toBe(20);
    expect(quote.savingsInCents).toBe(100000);
    expect(quotePlanPrice("semestral", { now: new Date("2026-12-10T10:00:00-03:00") }).percentOff).toBe(18);
  });
  it("a partir de janeiro: preço cheio, ou R$ 197 a menos até 30 dias depois do diagnóstico liberado", async () => {
    const { quotePlanPrice } = await import("@shared/planning");
    const released = new Date("2026-12-20T10:00:00-03:00");
    const credit = quotePlanPrice("trimestral", { now: new Date("2027-01-10T10:00:00-03:00"), diagnosticReleasedAt: released });
    expect(credit.priceInCents).toBe(180000);
    expect(credit.reason).toBe("credito_diagnostico");
    expect(credit.percentOff).toBe(9);
    expect(credit.label).toContain("19/01/2027");
    const late = quotePlanPrice("trimestral", { now: new Date("2027-01-20T10:00:00-03:00"), diagnosticReleasedAt: released });
    expect(late.priceInCents).toBe(199700);
    expect(late.reason).toBeNull();
    expect(late.percentOff).toBe(0);
    expect(quotePlanPrice("semestral", { now: new Date("2027-02-01T10:00:00-03:00") }).priceInCents).toBe(329700);
  });
  it("o preço por mês cai conforme o prazo aumenta", async () => {
    const { quoteAllPeriods } = await import("@shared/planning");
    for (const now of [new Date("2026-12-10T10:00:00-03:00"), new Date("2027-03-01T10:00:00-03:00")]) {
      const q = quoteAllPeriods({ now });
      expect(q.trimestral.monthlyInCents).toBeGreaterThan(q.semestral.monthlyInCents);
      expect(q.semestral.monthlyInCents).toBeGreaterThan(q.anual.monthlyInCents);
    }
  });
});

describe("validação do diagnóstico na sessão de clareza", () => {
  const result = {
    overallScore: 55,
    dimensions: [
      { id: "marketing", title: "Marketing", score: 80, label: "Estruturado" },
      { id: "strategy", title: "Estratégia", score: 30, label: "Inicial" },
    ],
    priorities: [{ dimensionId: "strategy", score: 30 }],
    gaps: ["Sem informação sobre o ticket médio."],
  };

  it("repete o relatório revisado na ordem de leitura, com todas as edições individuais", async () => {
    const { buildReviewItems } = await import("@shared/diagnosticReview");
    const items = buildReviewItems({
      result, answers: [{ questionId: "A1", value: 0 }], workMode: "team",
      context: { moments: ["Crescendo"], challenge: "Vender mais", expectation: null },
      edits: {
        centralPattern: "Padrão escrito na revisão.",
        specialistNote: "Primeira observação da especialista.\n\nSegunda: contratar apoio comercial.",
        questions: "Pergunta individual 1\nPergunta individual 2",
        dimensions: { strategy: { actions: "Ação editada 1\nAção editada 2", signal: "Sinal personalizado" } },
        texts: { profileName: "Perfil revisado", "priority.strategy.step": "Passo escrito para este cliente", "priority.strategy.impact": "Impacto crítico" },
      } as Parameters<typeof buildReviewItems>[0]["edits"],
    });
    const general = items.filter(i => i.dimensionId === "geral");
    expect(general.map(i => i.kind)).toEqual(["leitura", "contexto", "contexto", "leitura", "especialista", "especialista"]);
    expect(general[0].text).toContain("Perfil revisado");
    expect(general.some(i => i.text === "Padrão central: Padrão escrito na revisão.")).toBe(true);
    const dims = items.filter(i => i.dimensionId !== "geral" && i.dimensionId !== "perguntas" && i.dimensionId !== "lacunas");
    expect(dims[0].dimensionId).toBe("strategy");
    const strategy = items.filter(i => i.dimensionId === "strategy");
    expect(strategy.map(i => i.kind)).toEqual(["leitura", "ponto", "passo", "passo", "acao", "acao", "sinal"]);
    expect(strategy[0].text).toContain("Nota 30/100");
    expect(strategy[0].text).toContain("Prioridade 1 · Impacto crítico");
    expect(strategy[3].text).toBe("Próximo passo da prioridade: Passo escrito para este cliente");
    expect(strategy.filter(i => i.kind === "acao").map(i => i.text)).toEqual(["Ação editada 1", "Ação editada 2"]);
    expect(strategy[6].text).toBe("Sinal personalizado");
    expect(items.filter(i => i.kind === "pergunta").map(i => i.text)).toEqual(["Pergunta individual 1", "Pergunta individual 2"]);
    expect(items.filter(i => i.kind === "lacuna").length).toBe(1);
    expect(new Set(items.map(i => i.key)).size).toBe(items.length);
  });

  it("conta o que confere e o que foi efetivado, e sugere como oportunidade o que a prioridade ainda não fez", async () => {
    const { buildReviewItems } = await import("@shared/diagnosticReview");
    const { collectOpportunitySuggestions, parsePlanData, reviewSummary, reviewForPrompt } = await import("@shared/planning");
    const items = buildReviewItems({ result, answers: [], edits: {}, workMode: "team" });
    const entries = Object.fromEntries(items.map(i => [i.key, { checked: i.kind === "leitura" || (i.key === "marketing:passo"), note: i.key === "strategy:passo" ? "Começou, mas parou" : "", text: i.text, kind: i.kind, dimensionId: i.dimensionId, dimensionTitle: i.dimensionTitle, priority: i.priorityRank !== null }]));
    const plan = parsePlanData({ diagnosticReview: { entries } });
    const summary = reviewSummary(plan);
    expect(summary.confirmed).toBe(items.filter(i => i.kind === "leitura").length);
    expect(summary.done).toBe(1);
    const fromReview = collectOpportunitySuggestions(plan).filter(s => s.origin.kind === "diagnostico");
    expect(fromReview.length).toBe(1);
    expect(fromReview.some(s => s.description.includes("Começou, mas parou"))).toBe(true);
    expect(reviewForPrompt(plan)).toContain("Ainda não efetivadas");
  });

  it("planos antigos continuam válidos, sem questionário", async () => {
    const { parsePlanData, reviewSummary, reviewForPrompt } = await import("@shared/planning");
    const plan = parsePlanData({});
    expect(plan.diagnosticReview.entries).toEqual({});
    expect(reviewSummary(plan).started).toBe(false);
    expect(reviewForPrompt(plan)).toBeNull();
  });
});

describe("correções do teste de ponta a ponta (08/12)", () => {
  it("GUT empatada segue a ordem das prioridades do diagnóstico, não a ordem alfabética", async () => {
    const { rankProblems } = await import("@shared/planning");
    const base = { u: 3, t: 3, causesNote: "", validated: false, origin: { kind: "diagnostico" as const } };
    const ranked = rankProblems([{ id: "1", title: "Indicadores e decisões", g: 5, ...base }, { id: "2", title: "Clareza estratégica", g: 5, ...base }] as never);
    expect(ranked[0].title).toBe("Indicadores e decisões");
  });

  it("recomendações não efetivadas viram uma sugestão por dimensão, com as demais na descrição", async () => {
    const { collectOpportunitySuggestions, parsePlanData, inheritedUrgency } = await import("@shared/planning");
    const entry = (kind: string, text: string, dimensionId = "metrics", checked = false) => ({ checked, note: "", text, kind, dimensionId, dimensionTitle: dimensionId === "metrics" ? "Indicadores" : "Vendas", priority: true });
    const plan = parsePlanData({
      problems: [{ id: "p1", title: "Indicadores", g: 5, u: 5, t: 3, origin: { kind: "diagnostico", refId: "metrics" } }],
      diagnosticReview: { entries: {
        "metrics:passo": entry("passo", "Escolha de três a cinco indicadores ligados aos objetivos (por exemplo: faturamento, número de clientes, ticket médio) e acompanhe toda semana numa planilha simples"),
        "metrics:acao:a": entry("acao", "Definir 3 indicadores semanais"),
        "metrics:acao:b": entry("acao", "Registrar vendas numa planilha"),
        "sales:passo": entry("passo", "Desenhar as etapas da venda", "sales"),
        "sales:acao:c": entry("acao", "Fazer follow-up", "sales", true),
      } },
    });
    const fromReview = collectOpportunitySuggestions(plan).filter(s => s.origin.kind === "diagnostico" && s.origin.refId?.includes(":"));
    expect(fromReview).toHaveLength(2);
    const metrics = fromReview.find(s => s.origin.refId === "metrics:passo")!;
    expect(metrics.title.length).toBeLessThanOrEqual(160);
    expect(metrics.title.endsWith("…")).toBe(true);
    expect(metrics.description).toContain("Também pendente: Definir 3 indicadores semanais; Registrar vendas numa planilha");
    expect(inheritedUrgency(plan, metrics)).toBe(5);
    // Promovida a primeira, a próxima pendência da dimensão aparece.
    const after = parsePlanData({ ...plan, opportunities: [{ id: "o1", title: metrics.title, impact: 4, effort: 2, origin: metrics.origin }] });
    expect(collectOpportunitySuggestions(after).some(s => s.origin.refId === "metrics:acao:a")).toBe(true);
  });
});

describe("ajustes de 08/12: textos, repetição e cupons", () => {
  it("reconhece textos que dizem a mesma coisa e preserva os diferentes", async () => {
    const { isSimilarText } = await import("@shared/planning");
    expect(isSimilarText("Escreva até três objetivos para os próximos 12 meses, em ordem de importância, cada um com um resultado que possa ser verificado.", "Definir até três objetivos para 12 meses, com resultado esperado e prazo.", 0.5)).toBe(true);
    expect(isSimilarText("Registrar todas as oportunidades em uma lista ou planilha com o próximo passo e a data.", "Desenhe as etapas entre o primeiro contato e o fechamento e registre em que etapa está cada oportunidade aberta.", 0.5)).toBe(false);
    expect(isSimilarText("Qual meta de faturamento faz sentido para os próximos 6 meses?", "Quantos clientes novos por mês o negócio consegue atender?")).toBe(false);
  });

  it("o questionário não repete a ação que diz o mesmo que o primeiro passo", async () => {
    const { buildReviewItems } = await import("@shared/diagnosticReview");
    const result = { overallScore: 40, dimensions: [{ id: "strategy", title: "Estratégia", score: 20, label: "Inicial" }], priorities: [{ dimensionId: "strategy", score: 20 }], gaps: [] };
    const items = buildReviewItems({ result, answers: [], workMode: "solo", edits: { dimensions: { strategy: { firstStep: "Escreva até três objetivos para os próximos 12 meses, cada um com resultado verificável.", actions: "Definir até três objetivos para 12 meses, com resultado esperado e prazo.\nListar o que ocupa o seu tempo hoje." } } } });
    const recs = items.filter(i => i.dimensionId === "strategy" && (i.kind === "passo" || i.kind === "acao")).map(i => i.text);
    expect(recs).toEqual(["Escreva até três objetivos para os próximos 12 meses, cada um com resultado verificável.", "Listar o que ocupa o seu tempo hoje."]);
  });

  it("perguntas da IA parecidas com o roteiro ou com o questionário ficam de fora", async () => {
    const { newDistinctQuestions } = await import("@shared/planning");
    const kept = newDistinctQuestions(
      [{ text: "Qual meta de faturamento faz sentido para os próximos 6 meses?" }],
      [{ text: "Que meta de faturamento faz sentido nos próximos seis meses?" }, { text: "Quem decide a compra do lado do cliente?" }, { text: "Quem decide a compra do cliente?" }, { text: "O que ficou sem resposta sobre o ticket médio?" }],
      ["Sem informação sobre o ticket médio."],
    );
    // Fica só a pergunta nova; a do ticket médio repete a lacuna que já está no questionário.
    expect(kept.map(q => q.text)).toEqual(["Quem decide a compra do lado do cliente?"]);
  });

  it("corta textos longos na palavra, com reticências", async () => {
    const { clipText } = await import("@shared/planning");
    expect(clipText("curto", 10)).toBe("curto");
    const clipped = clipText("Escolha de três a cinco indicadores ligados aos objetivos e acompanhe toda semana", 40);
    expect(clipped.endsWith("…")).toBe(true);
    expect(clipped.length).toBeLessThanOrEqual(40);
    expect(clipped).not.toMatch(/ \S{1,2}…$/);
  });
});

describe("lista de ações que repetem o primeiro passo", () => {
  it("toda ação da lista existe no conteúdo do relatório (evita item órfão quando o texto mudar)", async () => {
    const { ACTIONS_COVERED_BY_FIRST_STEP } = await import("@shared/diagnosticReview");
    const { contentFor } = await import("@shared/reportContent");
    const { getDiagnosticDimensions } = await import("@shared/diagnostic");
    const all = new Set<string>();
    for (const d of getDiagnosticDimensions()) for (const band of ["initial", "developing", "structured"] as const) for (const mode of ["solo", "team"] as const) contentFor(d.id, band, mode)?.actions.forEach(a => all.add(a));
    for (const action of ACTIONS_COVERED_BY_FIRST_STEP) expect(all.has(action), action).toBe(true);
  });
});
