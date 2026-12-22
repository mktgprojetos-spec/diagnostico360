/**
 * Painel de decisão do planejamento: o que está pendente de decisão, o impacto de cada
 * escolha, a carga de trabalho por mês e a trajetória das metas. Funções puras, usadas
 * pela área de trabalho (que decide) e pela visão do cliente (que só lê).
 */
import {
  PLAN_TIERS,
  actionSpan,
  approveInitiative,
  formatBRL,
  initiativePriority,
  newId,
  planEndDate,
  roadmapMonths,
  unapproveInitiative,
  type Action,
  type Initiative,
  type Kpi,
  type PlanData,
  type PlanPeriod,
} from "./planning";

/* Projetos ------------------------------------------------------------ */

export type ProjectView = {
  id: string;
  title: string;
  initiative: Initiative;
  objectiveTitle: string;
  priority: number;
  actions: Action[];
  cost: number;
  start: string;
  end: string;
  owner: string;
  hours: number;
};

/** Projetos aprovados com o que o painel precisa: período, custo, responsável e horas. */
export function approvedProjects(plan: PlanData): ProjectView[] {
  return plan.initiatives
    .filter(item => item.status === "aprovada")
    .map(initiative => {
      const actions = plan.actions.filter(action => action.initiativeId === initiative.id);
      const starts = actions.map(a => a.start).filter(Boolean).sort();
      const ends = actions.map(a => a.end || a.start).filter(Boolean).sort();
      const owners = [...new Set(actions.map(a => a.who.trim()).filter(Boolean))];
      return {
        id: initiative.id,
        title: initiative.title,
        initiative,
        objectiveTitle: plan.objectives.find(o => o.id === initiative.objectiveId)?.title ?? "",
        priority: initiativePriority(initiative),
        actions,
        cost: actions.length ? actions.reduce((sum, a) => sum + (a.howMuch || 0), 0) : initiative.costEstimate,
        start: starts[0] ?? "",
        end: ends[ends.length - 1] ?? "",
        owner: owners.join(", "),
        hours: actions.reduce((sum, a) => sum + (a.hours || 0), 0),
      };
    })
    .sort((a, b) => (a.start || "9999").localeCompare(b.start || "9999") || b.priority - a.priority);
}

/** Ordem de ataque: prioridade primeiro; empate, quem começa antes. */
export function attackOrder(projects: ProjectView[]) {
  return [...projects].sort((a, b) => b.priority - a.priority || (a.start || "9999").localeCompare(b.start || "9999"));
}

/* Carga de trabalho ------------------------------------------------------ */

export type MonthLoad = { key: string; label: string; total: number; parts: Array<{ projectId: string; hours: number }> };

/** Horas por mês pedidas pelas ações aprovadas, distribuídas nos meses em que cada ação acontece. */
export function monthlyLoad(plan: PlanData): MonthLoad[] {
  const months = roadmapMonths(plan.context.startDate, plan.context.horizonMonths);
  const load: MonthLoad[] = months.map(m => ({ key: m.key, label: m.label, total: 0, parts: [] }));
  const approved = new Set(plan.initiatives.filter(i => i.status === "aprovada").map(i => i.id));
  for (const action of plan.actions) {
    if (!approved.has(action.initiativeId) || !(action.hours > 0)) continue;
    const span = actionSpan(action, months);
    if (!span) continue;
    for (let index = span.from; index <= span.to; index++) {
      const month = load[index];
      month.total += action.hours;
      const part = month.parts.find(p => p.projectId === action.initiativeId);
      if (part) part.hours += action.hours; else month.parts.push({ projectId: action.initiativeId, hours: action.hours });
    }
  }
  return load;
}

export function monthsOverCapacity(plan: PlanData) {
  const capacity = plan.context.capacityHours;
  if (!capacity) return [];
  return monthlyLoad(plan).filter(m => m.total > capacity);
}

/* Trajetória das metas ----------------------------------------------------- */

/** Lê números escritos como "R$ 25 mil", "25.000", "2,5 mil", "40k", "12%". Devolve null se não houver número. */
export function parseKpiNumber(text: string): number | null {
  const clean = text.toLowerCase().replace(/r\$\s*/g, "").trim();
  const match = clean.match(/-?\d[\d.]*(,\d+)?/);
  if (!match) return null;
  let raw = match[0];
  // "25.000" (milhar) vs "2.5" (decimal em inglês): ponto seguido de 3 dígitos é milhar.
  raw = /\.\d{3}(\D|$)/.test(raw) ? raw.replace(/\./g, "") : raw;
  const value = Number(raw.replace(",", "."));
  if (!Number.isFinite(value)) return null;
  const rest = clean.slice((match.index ?? 0) + match[0].length);
  if (/^\s*(mil|k)\b/.test(rest)) return value * 1000;
  if (/^\s*(mi|milh)/.test(rest)) return value * 1_000_000;
  return value;
}

export type Trajectory = { from: number; to: number; step: number; points: Array<{ key: string; label: string; value: number }> };

/** Marcos mensais em linha reta entre o valor de hoje e a meta, ao longo do plano (ou até o prazo do indicador). */
export function kpiTrajectory(kpi: Kpi, plan: PlanData): Trajectory | null {
  const from = parseKpiNumber(kpi.baseline);
  const to = parseKpiNumber(kpi.target);
  if (from === null || to === null || from === to) return null;
  let months = roadmapMonths(plan.context.startDate, plan.context.horizonMonths);
  if (kpi.deadline) {
    const cut = months.filter(m => m.key <= kpi.deadline.slice(0, 7));
    if (cut.length) months = cut;
  }
  const steps = months.length;
  const step = (to - from) / steps;
  return { from, to, step, points: months.map((m, index) => ({ key: m.key, label: m.label, value: from + step * (index + 1) })) };
}

/** Formata como o próprio indicador foi escrito (com R$ quando a meta tinha R$). */
export function formatKpiValue(value: number, kpi: Pick<Kpi, "baseline" | "target" | "unit">) {
  const money = /r\$/i.test(`${kpi.baseline} ${kpi.target} ${kpi.unit}`);
  const abs = Math.abs(value);
  const text = abs >= 1000 ? `${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return money ? `R$ ${text}` : `${text}${kpi.unit && !money ? ` ${kpi.unit}` : ""}`;
}

/* Decisões pendentes --------------------------------------------------------- */

export type DeltaTone = "good" | "warn" | "neutral";
export type DecisionChoice = {
  id: string;
  label: string;
  effect: string;
  deltas: Array<{ text: string; tone: DeltaTone }>;
  /** Muda o plano (decisão tomada no painel)… */
  apply?: (plan: PlanData) => { plan: PlanData; error?: string };
  /** …ou leva para a aba onde ela é resolvida. */
  navigate?: string;
  disabledReason?: string;
};
export type PlanDecision = { key: string; title: string; why: string; choices: DecisionChoice[] };

const monthName = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
const br = (iso: string) => iso.split("-").reverse().join("/");

/** Efeito de uma mudança na carga: meses que passam a caber ou a estourar o limite. */
function loadDeltas(before: PlanData, after: PlanData): Array<{ text: string; tone: DeltaTone }> {
  if (!before.context.capacityHours) return [];
  const was = new Set(monthsOverCapacity(before).map(m => m.key));
  const now = new Set(monthsOverCapacity(after).map(m => m.key));
  const fixed = [...was].filter(k => !now.has(k));
  const broken = [...now].filter(k => !was.has(k));
  const out: Array<{ text: string; tone: DeltaTone }> = [];
  if (fixed.length) out.push({ text: `${fixed.map(monthName).join(", ")} cabe${fixed.length > 1 ? "m" : ""} na agenda`, tone: "good" });
  if (broken.length) out.push({ text: `${broken.map(monthName).join(", ")} acima do limite`, tone: "warn" });
  if (!fixed.length && !broken.length && now.size) out.push({ text: `${[...now].map(monthName).join(", ")} segue acima do limite`, tone: "warn" });
  return out;
}

const costDelta = (before: number, after: number): Array<{ text: string; tone: DeltaTone }> =>
  before === after ? [] : [{ text: `${after < before ? "−" : "+"}${formatBRL(Math.abs(after - before))}`, tone: after < before ? "good" : "neutral" }];

const totalCost = (plan: PlanData) => approvedProjects(plan).reduce((sum, p) => sum + p.cost, 0);

/**
 * Decisões que o painel pede, na ordem em que travam o plano:
 * 1) projeto que passa do fim do prazo; 2) meta sem forma de medir; 3) projeto proposto
 * aguardando aprovação; 4) ações sem responsável ou data.
 */
export function pendingDecisions(plan: PlanData, period?: PlanPeriod | null): PlanDecision[] {
  const decisions: PlanDecision[] = [];
  const end = planEndDate(plan.context);
  const nextLabel = period ? "o próximo plano" : "um próximo ciclo";

  if (end) {
    for (const project of approvedProjects(plan)) {
      if (!project.actions.some(a => (a.end && a.end > end) || (a.start && a.start > end))) continue;
      const share = totalCost(plan) ? Math.round((project.cost / totalCost(plan)) * 100) : 0;
      const postpone = (p: PlanData) => ({ plan: unapproveInitiative(p, project.id, "descartada") });
      const shorten = (p: PlanData) => ({ plan: { ...p, actions: p.actions.map(a => a.initiativeId !== project.id ? a : { ...a, start: a.start && a.start > end ? end : a.start, end: a.end && a.end > end ? end : a.end }) } });
      const afterPostpone = postpone(plan).plan;
      const afterShorten = shorten(plan).plan;
      decisions.push({
        key: `prazo:${project.id}`,
        title: `“${project.title}” termina depois do fim do plano`,
        why: `Vai até ${br(project.end)}, mas o plano acaba em ${br(end)}.${project.cost ? ` Custa ${formatBRL(project.cost)}${share ? ` (${share}% do investimento)` : ""}.` : ""}`,
        choices: [
          { id: "adiar", label: `Adiar para ${nextLabel}`, effect: "Sai deste plano e fica registrado nos projetos descartados.", apply: postpone, deltas: [...costDelta(totalCost(plan), totalCost(afterPostpone)), ...loadDeltas(plan, afterPostpone), { text: "−1 projeto", tone: "neutral" }] },
          { id: "encurtar", label: `Encurtar até ${br(end)}`, effect: "Mantém o projeto, com prazo dentro do plano. Reveja o escopo no plano de ação.", apply: shorten, deltas: [{ text: "mesmo investimento", tone: "neutral" }, ...loadDeltas(plan, afterShorten)] },
        ],
      });
    }
  }

  for (const objective of plan.objectives) {
    if (objective.kpis.length && objective.kpis.every(k => k.target)) continue;
    decisions.push({
      key: `meta:${objective.id}`,
      title: `Como medir “${objective.title}”?`,
      why: "Sem um indicador com valor de hoje e meta, o objetivo não aparece no painel do cliente e não dá para saber se está funcionando.",
      choices: [{ id: "definir", label: "Definir o indicador agora", effect: "Abre Metas e como medir.", navigate: "objetivos", deltas: [{ text: "libera o acompanhamento", tone: "good" }] }],
    });
  }

  for (const initiative of plan.initiatives.filter(i => i.status === "proposta" && i.objectiveId)) {
    const approved = approveInitiative(plan, initiative.id, period);
    const afterApprove = approved.plan;
    const tier = period ? PLAN_TIERS[period] : null;
    decisions.push({
      key: `aprovar:${initiative.id}`,
      title: `Aprovar “${initiative.title}”?`,
      why: `Prioridade ${initiativePriority(initiative)} de 125${initiative.costEstimate ? `, custo estimado de ${formatBRL(initiative.costEstimate)}` : ", sem custo estimado"}.${initiative.description ? ` ${initiative.description}` : ""}`.slice(0, 400),
      choices: [
        { id: "aprovar", label: "Aprovar", effect: "Vira projeto e ganha a primeira ação no plano de ação.", apply: p => approveInitiative(p, initiative.id, period), disabledReason: approved.error, deltas: approved.error ? [{ text: tier ? `limite do plano ${tier.label}` : "limite atingido", tone: "warn" }] : [...costDelta(totalCost(plan), totalCost(afterApprove)), ...loadDeltas(plan, afterApprove), { text: "+1 projeto", tone: "neutral" }] },
        { id: "agora-nao", label: "Agora não", effect: "Fica nos descartados, para retomar depois.", apply: p => ({ plan: unapproveInitiative(p, initiative.id, "descartada") }), deltas: [{ text: "sem custo", tone: "good" }] },
      ],
    });
  }

  const approvedIds = new Set(plan.initiatives.filter(i => i.status === "aprovada").map(i => i.id));
  const incomplete = plan.actions.filter(a => approvedIds.has(a.initiativeId) && (!a.who || !a.start || !a.end));
  if (incomplete.length) {
    decisions.push({
      key: "acoes-incompletas",
      title: `${incomplete.length} ${incomplete.length > 1 ? "ações estão" : "ação está"} sem responsável ou data`,
      why: "Ação sem dono ou sem prazo não sai do papel. É o último passo para o plano ficar pronto.",
      choices: [{ id: "completar", label: "Completar no plano de ação", effect: "Abre o plano de ação com as pendências destacadas.", navigate: "acao", deltas: [{ text: "plano pronto para executar", tone: "good" }] }],
    });
  }
  return decisions;
}

/** Aplica a escolha e registra no histórico. */
export function applyDecision(plan: PlanData, decision: PlanDecision, choice: DecisionChoice, now = new Date()): { plan: PlanData; error?: string } {
  if (!choice.apply) return { plan };
  const result = choice.apply(plan);
  if (result.error) return result;
  const entry = { id: newId(), at: now.toISOString(), text: `${decision.title.replace(/\?$/, "")}: ${choice.label.toLowerCase()}`.slice(0, 400) };
  return { plan: { ...result.plan, decisionLog: [entry, ...result.plan.decisionLog].slice(0, 100) } };
}

/* Etapas da área de trabalho ---------------------------------------------------- */

export type StageId = "escuta" | "direcao" | "analise" | "decisao" | "execucao";
export type StageStatus = { id: StageId; n: number; label: string; hint: string; tabs: string[]; done: number; pending: number; firstTab: string };

const ANALYSIS_TOOLS = ["swot", "gut", "ishikawa", "bcg", "ge", "ansoff", "rfm", "conteudo"] as const;

/** Progresso de cada etapa (0–100) e pendências que pedem ação, a partir dos dados do plano. */
export function stageProgress(plan: PlanData, period: PlanPeriod | null | undefined, alerts: Array<{ tab: string; level: string }>): StageStatus[] {
  const allowed = (tool: (typeof ANALYSIS_TOOLS)[number]) => !period || PLAN_TIERS[period].tools.includes(tool as never);
  const pct = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);
  const pendingIn = (tabs: string[]) => alerts.filter(a => a.level !== "info" && tabs.includes(a.tab)).length;

  const insights = plan.insights.length;
  const reviewed = plan.insights.filter(i => i.status !== "pendente").length;
  const escuta = (plan.context.diagnosticValidated ? 50 : 0) + (insights ? Math.round((reviewed / insights) * 50) : 50);

  const objectivesOk = plan.objectives.filter(o => o.kpis.length && o.kpis.every(k => k.target)).length;
  const direcao = pct(objectivesOk, plan.objectives.length);

  const filled: Record<(typeof ANALYSIS_TOOLS)[number], boolean> = {
    swot: plan.swot.length > 0,
    gut: plan.problems.some(p => p.validated),
    ishikawa: plan.ishikawa.some(d => d.causes.length > 0),
    bcg: plan.offerings.length > 0,
    ge: plan.offerings.some(o => Object.keys(o.attractiveness).length > 0),
    ansoff: plan.ansoff.length > 0,
    rfm: plan.rfmCustomers.length > 0,
    conteudo: plan.content.length > 0,
  };
  const tools = ANALYSIS_TOOLS.filter(allowed);
  const analise = pct(tools.filter(t => filled[t]).length, tools.length);
  const firstMissingTool = tools.find(t => !filled[t]) ?? tools[0] ?? "swot";

  const live = plan.initiatives.filter(i => i.status !== "descartada");
  const approved = live.filter(i => i.status === "aprovada").length;
  const decisao = approved ? pct(approved, live.length) : 0;

  const approvedIds = new Set(plan.initiatives.filter(i => i.status === "aprovada").map(i => i.id));
  const actions = plan.actions.filter(a => approvedIds.has(a.initiativeId));
  const end = planEndDate(plan.context);
  const ready = actions.filter(a => a.who && a.start && a.end && (!end || a.end <= end)).length;
  const execucao = pct(ready, actions.length);

  const stages: Array<Omit<StageStatus, "pending">> = [
    { id: "escuta", n: 1, label: "Escuta", hint: "Sessão, validação e insights", tabs: ["sessao"], done: escuta, firstTab: "sessao" },
    { id: "direcao", n: 2, label: "Direção", hint: "Metas e como medir", tabs: ["objetivos"], done: direcao, firstTab: "objetivos" },
    { id: "analise", n: 3, label: "Análise", hint: `${tools.length} ferramenta(s) do plano`, tabs: [...ANALYSIS_TOOLS], done: analise, firstTab: firstMissingTool },
    { id: "decisao", n: 4, label: "Decisão", hint: "O que vira projeto", tabs: ["oportunidades", "iniciativas"], done: decisao, firstTab: live.length && !approved ? "iniciativas" : "oportunidades" },
    { id: "execucao", n: 5, label: "Execução", hint: "Quem faz o quê e quando", tabs: ["acao", "roadmap"], done: execucao, firstTab: "acao" },
  ];
  return stages.map(stage => ({ ...stage, pending: pendingIn(stage.tabs) }));
}

/** A próxima coisa a fazer no plano, com a aba onde se resolve. */
export function nextBestAction(plan: PlanData, period: PlanPeriod | null | undefined, alerts: Array<{ tab: string; level: string; text: string }>, published = false) {
  const decision = pendingDecisions(plan, period)[0];
  if (decision) {
    const navigate = decision.choices.find(c => c.navigate)?.navigate;
    return { title: decision.title, why: decision.why, tab: navigate ?? "painel", cta: navigate ? decision.choices[0].label : "Decidir no painel" };
  }
  const alert = alerts.find(a => a.level === "alto") ?? alerts.find(a => a.level === "medio");
  if (alert) return { title: alert.text, why: "É o que hoje impede o plano de ficar completo.", tab: alert.tab, cta: "Resolver" };
  // Depois de publicado, a próxima ação é acompanhar a execução, não publicar de novo.
  if (published) return { title: "Plano publicado. Acompanhe a execução das ações", why: "O cliente já vê o plano na Minha área.", tab: "acao", cta: "Ver o plano de ação" };
  return { title: "Revisar o relatório e publicar", why: "Tudo decidido. Falta conferir o relatório do cliente.", tab: "relatorio", cta: "Abrir o relatório" };
}

/* Onde o plano atua ------------------------------------------------------------- */

/**
 * Para cada dimensão do diagnóstico, os projetos (pela posição na ordem de ataque) que
 * atuam nela: pelas dimensões ligadas à meta do projeto ou pela origem do projeto
 * (ex.: "Diagnóstico 360º · Não efetivado: Vendas e processo comercial").
 */
export function dimensionFocus(plan: PlanData, dimensions: Array<{ id: string; title: string }>) {
  const order = attackOrder(approvedProjects(plan));
  const focus: Record<string, number[]> = {};
  order.forEach((project, index) => {
    const objective = plan.objectives.find(o => o.id === project.initiative.objectiveId);
    const text = `${project.initiative.origin.label ?? ""} ${project.initiative.description}`.toLowerCase();
    for (const dimension of dimensions) {
      const linked = objective?.dimensionIds.includes(dimension.id) || text.includes(dimension.title.toLowerCase());
      if (linked) (focus[dimension.id] ??= []).push(index + 1);
    }
  });
  return focus;
}
