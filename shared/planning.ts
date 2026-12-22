/**
 * Planejamento Estratégico Inteligente (Produto 2).
 *
 * Este módulo é a fonte de verdade da metodologia: formato dos dados, regras de
 * cálculo das matrizes e as ligações entre elas. Tudo aqui é puro e determinístico
 * (sem IA e sem banco), para que o mesmo plano produza sempre o mesmo resultado.
 *
 * Fluxo: Diagnóstico 360º → Sessão de clareza → Análises (SWOT, GUT, Ishikawa,
 * BCG, GE-McKinsey, Ansoff, RFM, Conteúdo) → Mapa de oportunidades → Iniciativas
 * (priorizadas e aprovadas) → Plano de ação 5W2H + riscos → Roadmap → Relatório.
 */
import { z } from "zod";

export const PLAN_METHOD_VERSION = "p1.0";
export const PRODUCT2_NAME = "Planejamento Estratégico Inteligente";

/* ------------------------------------------------------------------ */
/* Esquema de dados                                                    */
/* ------------------------------------------------------------------ */

const id = z.string().min(1).max(40);
const shortText = z.string().max(300);
const longText = z.string().max(4000);
const scale5 = z.number().int().min(1).max(5);
const scale3 = z.number().int().min(1).max(3);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal(""));

export const ORIGIN_KINDS = ["diagnostico", "sessao", "swot", "gut", "ishikawa", "bcg", "ge", "ansoff", "rfm", "conteudo", "oportunidade", "manual"] as const;
export const originSchema = z.object({
  kind: z.enum(ORIGIN_KINDS),
  refId: z.string().max(60).optional(),
  label: z.string().max(200).optional(),
});
export type Origin = z.infer<typeof originSchema>;

export const ORIGIN_LABELS: Record<Origin["kind"], string> = {
  diagnostico: "Diagnóstico 360º",
  sessao: "Sessão de clareza",
  swot: "Forças e fraquezas (SWOT)",
  gut: "Prioridade (GUT)",
  ishikawa: "Causas (Ishikawa)",
  bcg: "Produtos (BCG)",
  ge: "Onde investir (GE)",
  ansoff: "Crescimento (Ansoff)",
  rfm: "Clientes (RFM)",
  conteudo: "Plano de conteúdo",
  oportunidade: "Oportunidades",
  manual: "Inclusão manual",
};

export const INSIGHT_TYPES = ["dor", "necessidade_oculta", "objetivo", "restricao", "contradicao", "forca", "fraqueza", "oportunidade", "ameaca", "problema", "causa", "oferta", "cliente", "decisao"] as const;
export const INSIGHT_LABELS: Record<(typeof INSIGHT_TYPES)[number], string> = {
  dor: "Dor declarada",
  necessidade_oculta: "Necessidade real (não dita)",
  objetivo: "Objetivo",
  restricao: "Restrição",
  contradicao: "Contradição",
  forca: "Força",
  fraqueza: "Fraqueza",
  oportunidade: "Oportunidade",
  ameaca: "Ameaça",
  problema: "Problema",
  causa: "Causa",
  oferta: "Produto/serviço",
  cliente: "Cliente/segmento",
  decisao: "Decisão tomada",
};

export const insightSchema = z.object({
  id,
  type: z.enum(INSIGHT_TYPES),
  text: longText,
  evidence: longText.default(""),
  sourceId: z.number().int().optional(),
  status: z.enum(["pendente", "aceito", "descartado"]).default("pendente"),
  /** Onde o insight foi aplicado (ex.: "swot:ab12"). */
  appliedTo: z.string().max(60).optional(),
});

export const sessionQuestionSchema = z.object({
  id,
  text: longText,
  purpose: shortText.default(""),
  linkedTo: z.string().max(60).default(""),
  status: z.enum(["pendente", "feita", "respondida"]).default("pendente"),
  answer: longText.default(""),
  fromAI: z.boolean().default(false),
});

export const swotItemSchema = z.object({ id, quadrant: z.enum(["S", "W", "O", "T"]), text: longText, weight: scale3.default(2), origin: originSchema });

export const problemSchema = z.object({ id, title: shortText, description: longText.default(""), g: scale5, u: scale5, t: scale5, validated: z.boolean().default(false), origin: originSchema });

export const ISHIKAWA_CATEGORIES = [
  { id: "metodo", label: "Método", hint: "Processos, rotinas, critérios de decisão" },
  { id: "pessoas", label: "Pessoas", hint: "Capacidade, papéis, competências, liderança" },
  { id: "tecnologia", label: "Máquinas e tecnologia", hint: "Ferramentas, sistemas, automação" },
  { id: "materiais", label: "Materiais e oferta", hint: "Produto, serviço, insumos, portfólio" },
  { id: "medicao", label: "Medição", hint: "Indicadores, dados, acompanhamento" },
  { id: "meio", label: "Meio e mercado", hint: "Concorrência, clientes, contexto externo" },
] as const;
export const causeSchema = z.object({ id, category: z.enum(["metodo", "pessoas", "tecnologia", "materiais", "medicao", "meio"]), text: longText, isRoot: z.boolean().default(false) });
export const ishikawaSchema = z.object({ problemId: id, causes: z.array(causeSchema).max(60).default([]) });

export const GE_ATTRACTIVENESS_FACTORS = [
  { id: "tamanho", label: "Tamanho do mercado" },
  { id: "crescimento", label: "Crescimento do mercado" },
  { id: "margem", label: "Margem e rentabilidade" },
  { id: "concorrencia", label: "Baixa intensidade competitiva" },
] as const;
export const GE_STRENGTH_FACTORS = [
  { id: "participacao", label: "Participação e reconhecimento" },
  { id: "diferenciacao", label: "Diferenciação percebida" },
  { id: "capacidade", label: "Capacidade de entrega" },
  { id: "preco", label: "Competitividade de preço/custo" },
] as const;

export const offeringSchema = z.object({
  id,
  name: shortText,
  /** Receita anual estimada (R$). Tamanho da bolha na BCG. */
  revenue: z.number().min(0).max(1e12).default(0),
  /** Crescimento anual do mercado em %. */
  marketGrowth: z.number().min(-100).max(1000).default(0),
  /** Participação relativa: sua participação ÷ a do maior concorrente. */
  relativeShare: z.number().min(0).max(100).default(1),
  attractiveness: z.record(z.string(), scale5).default({}),
  strength: z.record(z.string(), scale5).default({}),
  notes: longText.default(""),
});

export const ansoffMoveSchema = z.object({ id, title: shortText, product: z.enum(["atual", "novo"]), market: z.enum(["atual", "novo"]), notes: longText.default("") });

export const rfmCustomerSchema = z.object({ code: z.string().max(40), recencyDays: z.number().min(0).max(100000), frequency: z.number().min(0).max(1e6), monetary: z.number().min(0).max(1e12) });

export const CONTENT_QUADRANTS = [
  { id: "entreter", label: "Entreter", axis: "Emocional · Atração", hint: "Vídeos leves, bastidores, tendências, humor" },
  { id: "inspirar", label: "Inspirar", axis: "Emocional · Conversão", hint: "Histórias de clientes, depoimentos, comunidade" },
  { id: "educar", label: "Educar", axis: "Racional · Atração", hint: "Guias, artigos, aulas, checklists" },
  { id: "convencer", label: "Convencer", axis: "Racional · Conversão", hint: "Cases, comparativos, demonstrações, ofertas" },
] as const;
export const FUNNEL_STAGES = [
  { id: "descoberta", label: "Descoberta" },
  { id: "consideracao", label: "Consideração" },
  { id: "decisao", label: "Decisão" },
  { id: "fidelizacao", label: "Fidelização" },
] as const;
export const contentItemSchema = z.object({
  id,
  title: shortText,
  quadrant: z.enum(["entreter", "inspirar", "educar", "convencer"]),
  funnel: z.enum(["descoberta", "consideracao", "decisao", "fidelizacao"]),
  channel: shortText.default(""),
  frequency: shortText.default(""),
  objectiveId: z.string().max(40).default(""),
  rfmSegment: z.string().max(40).default(""),
});

export const opportunitySchema = z.object({ id, title: shortText, description: longText.default(""), impact: scale5, effort: scale5, origin: originSchema });

export const kpiSchema = z.object({ id, name: shortText, unit: z.string().max(30).default(""), baseline: z.string().max(40).default(""), target: z.string().max(40).default(""), deadline: isoDate.default(""), frequency: z.enum(["semanal", "quinzenal", "mensal", "trimestral"]).default("mensal") });
export const OBJECTIVE_PERSPECTIVES = [
  { id: "financeiro", label: "Financeiro" },
  { id: "clientes", label: "Clientes e mercado" },
  { id: "processos", label: "Processos internos" },
  { id: "pessoas", label: "Pessoas e aprendizado" },
] as const;
export const objectiveSchema = z.object({
  id,
  title: shortText,
  description: longText.default(""),
  perspective: z.enum(["financeiro", "clientes", "processos", "pessoas"]).default("clientes"),
  dimensionIds: z.array(z.string().max(40)).max(8).default([]),
  kpis: z.array(kpiSchema).max(8).default([]),
});

export const initiativeSchema = z.object({
  id,
  title: shortText,
  description: longText.default(""),
  objectiveId: z.string().max(40).default(""),
  impact: scale5,
  urgency: scale5,
  effort: scale5,
  costEstimate: z.number().min(0).max(1e10).default(0),
  status: z.enum(["proposta", "aprovada", "descartada"]).default("proposta"),
  execution: z.enum(["interna", "apoio", "parceiro"]).default("interna"),
  serviceId: z.string().max(40).default(""),
  /** Nome do parceiro indicado, quando a execução é de um parceiro (fornecedor especializado). */
  partner: z.string().max(120).default(""),
  origin: originSchema,
});

export const actionSchema = z.object({
  id,
  initiativeId: id,
  what: longText,
  why: longText.default(""),
  where: shortText.default(""),
  who: shortText.default(""),
  start: isoDate.default(""),
  end: isoDate.default(""),
  how: longText.default(""),
  howMuch: z.number().min(0).max(1e10).default(0),
  resources: longText.default(""),
  status: z.enum(["nao_iniciada", "em_andamento", "concluida", "bloqueada"]).default("nao_iniciada"),
  /** Horas por mês que a ação pede enquanto dura (estimativa; alimenta o gráfico de carga). */
  hours: z.number().min(0).max(744).default(0),
  /** Dia em que a etapa foi marcada como concluída (pontuação e sequência semanal). */
  doneAt: isoDate.default(""),
});

export const riskSchema = z.object({ id, initiativeId: z.string().max(40).default(""), text: longText, probability: scale3, impact: scale3, mitigation: longText.default(""), owner: shortText.default("") });

/** Resposta a um item do questionário de validação do diagnóstico (texto copiado do relatório na hora da sessão). */
export const reviewEntrySchema = z.object({
  checked: z.boolean().default(false),
  note: z.string().max(2000).default(""),
  text: z.string().max(4000).default(""),
  kind: z.enum(["contexto", "leitura", "especialista", "ponto", "passo", "acao", "sinal", "pergunta", "lacuna"]).default("leitura"),
  dimensionId: z.string().max(40).default(""),
  dimensionTitle: z.string().max(120).default(""),
  priority: z.boolean().default(false),
});
export type ReviewEntry = z.infer<typeof reviewEntrySchema>;

export const planDataSchema = z.object({
  method: z.string().default(PLAN_METHOD_VERSION),
  context: z.object({
    /** Nome de exibição da empresa no plano e no relatório (ex.: nome fantasia). Vazio = nome do cadastro, sem caixa alta e sem "LTDA/ME". */
    displayName: z.string().max(180).default(""),
    mission: longText.default(""),
    vision: longText.default(""),
    horizonMonths: z.number().int().min(3).max(36).default(12),
    startDate: isoDate.default(""),
    sessionDate: isoDate.default(""),
    executiveSummary: z.string().max(8000).default(""),
    consultantNotes: z.string().max(8000).default(""),
    /** Marcado na sessão de clareza quando o diagnóstico foi revisto e confirmado com o cliente. */
    diagnosticValidated: z.boolean().default(false),
    /** Horas por mês disponíveis para executar o plano (somando a equipe). 0 = não informado. */
    capacityHours: z.number().min(0).max(10000).default(0),
  }).prefault({}),
  /** Decisões tomadas no painel, para o histórico (mais recente primeiro). */
  decisionLog: z.array(z.object({ id, at: z.string().max(40), text: z.string().max(400) })).max(100).default([]),
  /** Sugestões do mapa de oportunidades que a consultora ignorou (chave "origem:refId"). */
  dismissedSuggestions: z.array(z.string().max(120)).max(500).default([]),
  insights: z.array(insightSchema).max(400).default([]),
  questions: z.array(sessionQuestionSchema).max(150).default([]),
  swot: z.array(swotItemSchema).max(120).default([]),
  problems: z.array(problemSchema).max(40).default([]),
  ishikawa: z.array(ishikawaSchema).max(40).default([]),
  offerings: z.array(offeringSchema).max(30).default([]),
  bcgGrowthThreshold: z.number().min(-50).max(200).default(10),
  ansoff: z.array(ansoffMoveSchema).max(40).default([]),
  rfmCustomers: z.array(rfmCustomerSchema).max(5000).default([]),
  content: z.array(contentItemSchema).max(120).default([]),
  opportunities: z.array(opportunitySchema).max(120).default([]),
  objectives: z.array(objectiveSchema).max(8).default([]),
  initiatives: z.array(initiativeSchema).max(80).default([]),
  actions: z.array(actionSchema).max(300).default([]),
  risks: z.array(riskSchema).max(120).default([]),
  /** Questionário da sessão de clareza: o que o relatório disse, o que confere e o que já foi feito. */
  diagnosticReview: z.object({
    entries: z.record(z.string().max(80), reviewEntrySchema).default({}),
    generalNote: z.string().max(4000).default(""),
  }).prefault({}),
});

export type PlanData = z.infer<typeof planDataSchema>;
export type Insight = z.infer<typeof insightSchema>;
export type SessionQuestion = z.infer<typeof sessionQuestionSchema>;
export type SwotItem = z.infer<typeof swotItemSchema>;
export type Problem = z.infer<typeof problemSchema>;
export type Cause = z.infer<typeof causeSchema>;
export type Offering = z.infer<typeof offeringSchema>;
export type AnsoffMove = z.infer<typeof ansoffMoveSchema>;
export type RfmCustomer = z.infer<typeof rfmCustomerSchema>;
export type ContentItem = z.infer<typeof contentItemSchema>;
export type Opportunity = z.infer<typeof opportunitySchema>;
export type Objective = z.infer<typeof objectiveSchema>;
export type Kpi = z.infer<typeof kpiSchema>;
export type Initiative = z.infer<typeof initiativeSchema>;
export type Action = z.infer<typeof actionSchema>;
export type Risk = z.infer<typeof riskSchema>;

export function emptyPlan(): PlanData {
  return planDataSchema.parse({});
}

/** Lê dados salvos com tolerância: campos novos recebem valores padrão. */
export function parsePlanData(raw: unknown): PlanData {
  const parsed = planDataSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : emptyPlan();
}

export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

/* ------------------------------------------------------------------ */
/* Prazos contratáveis e entregáveis proporcionais                      */
/* ------------------------------------------------------------------ */

export const PLAN_PERIODS = ["trimestral", "semestral", "anual"] as const;
export type PlanPeriod = (typeof PLAN_PERIODS)[number];
export type PlanStage = "sessao" | "contratacao" | "liberado";

/** Ferramentas que dependem do prazo contratado. Diagnóstico, sessão e objetivos valem para todos. */
export type PlanTool = "swot" | "gut" | "ishikawa" | "oportunidades" | "iniciativas" | "acao" | "roadmap" | "riscos" | "bcg" | "ansoff" | "conteudo" | "ge" | "rfm";

export const PLAN_TIERS: Record<PlanPeriod, {
  label: string;
  months: number;
  priceInCents: number;
  headline: string;
  tools: PlanTool[];
  maxObjectives: number;
  maxKpisPerObjective: number;
  maxApprovedInitiatives: number;
  roadmap: "mensal" | "trimestral";
  deliverables: Array<{ text: string; guide: GuideKey[] }>;
}> = {
  trimestral: {
    label: "Trimestral",
    months: 3,
    priceInCents: 199700,
    headline: "Foco no que resolver primeiro nos próximos 90 dias.",
    tools: ["swot", "gut", "ishikawa", "oportunidades", "iniciativas", "acao", "roadmap"],
    maxObjectives: 2,
    maxKpisPerObjective: 1,
    maxApprovedInitiatives: 5,
    roadmap: "mensal",
    deliverables: [
      { text: "Forças, fraquezas, oportunidades e ameaças", guide: ["swot"] },
      { text: "Prioridade dos problemas e suas causas", guide: ["gut", "ishikawa"] },
      { text: "Oportunidades priorizadas", guide: ["oportunidades"] },
      { text: "Até 2 metas, com 1 forma de medir cada", guide: ["objetivos"] },
      { text: "Até 5 projetos prioritários", guide: ["iniciativas"] },
      { text: "Plano de ação com cronograma mês a mês", guide: ["acao", "roadmap"] },
      { text: "Relatório estratégico", guide: ["relatorio"] },
    ],
  },
  semestral: {
    label: "Semestral",
    months: 6,
    priceInCents: 329700,
    headline: "Crescer com clareza sobre produtos, comunicação e riscos.",
    tools: ["swot", "gut", "ishikawa", "oportunidades", "iniciativas", "acao", "roadmap", "riscos", "bcg", "ansoff", "conteudo"],
    maxObjectives: 3,
    maxKpisPerObjective: 2,
    maxApprovedInitiatives: 8,
    roadmap: "mensal",
    deliverables: [
      { text: "Tudo do Trimestral", guide: [] },
      { text: "Desempenho dos produtos e serviços", guide: ["bcg"] },
      { text: "Caminhos de crescimento", guide: ["ansoff"] },
      { text: "Plano de conteúdo", guide: ["conteudo"] },
      { text: "Até 3 metas, com 2 formas de medir cada", guide: ["objetivos"] },
      { text: "Até 8 projetos prioritários", guide: ["iniciativas"] },
      { text: "Riscos e como preveni-los", guide: ["riscos"] },
    ],
  },
  anual: {
    label: "Anual",
    months: 12,
    priceInCents: 499700,
    headline: "Planejamento completo do ano, com prioridades de investimento e análise da carteira de clientes.",
    tools: ["swot", "gut", "ishikawa", "oportunidades", "iniciativas", "acao", "roadmap", "riscos", "bcg", "ansoff", "conteudo", "ge", "rfm"],
    maxObjectives: 5,
    maxKpisPerObjective: 3,
    maxApprovedInitiatives: 12,
    roadmap: "trimestral",
    deliverables: [
      { text: "Tudo do Semestral", guide: [] },
      { text: "Onde investir", guide: ["ge"] },
      { text: "Clientes que mais valem", guide: ["rfm"] },
      { text: "Até 5 metas, com 3 formas de medir cada", guide: ["objetivos"] },
      { text: "Até 12 projetos prioritários", guide: ["iniciativas"] },
      { text: "Cronograma por trimestre", guide: ["roadmap"] },
    ],
  },
};

/* ------------------------------------------------------------------ */
/* Preço: tabela, lançamento e crédito de quem fez o diagnóstico         */
/* ------------------------------------------------------------------ */

/** Preço de lançamento (dezembro de 2026). Último instante válido no horário de Brasília. */
export const PLAN_LAUNCH = {
  endsAt: new Date("2026-12-31T23:59:59-03:00"),
  priceInCents: { trimestral: 159700, semestral: 269700, anual: 399700 } as Record<PlanPeriod, number>,
};

/** Desconto para quem contrata o planejamento até 30 dias depois de receber o diagnóstico. Não soma com o lançamento. */
export const DIAGNOSTIC_CREDIT = { amountInCents: 19700, days: 30 };

/** Prazo destacado nos cartões. */
export const PLAN_HIGHLIGHT: PlanPeriod = "semestral";

export type PlanPriceQuote = {
  period: PlanPeriod;
  priceInCents: number;
  regularInCents: number;
  monthlyInCents: number;
  /** Desconto sobre o preço cheio, arredondado para baixo (nunca anuncia mais do que o real). */
  percentOff: number;
  savingsInCents: number;
  reason: "lancamento" | "credito_diagnostico" | null;
  label: string | null;
  validUntil: Date | null;
};

const fmtDay = (date: Date) => date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });

/** Preço de um prazo num instante: lançamento > crédito do diagnóstico > tabela (o maior benefício, sem somar). */
export function quotePlanPrice(period: PlanPeriod, options: { now?: Date; diagnosticReleasedAt?: Date | string | null } = {}): PlanPriceQuote {
  const now = options.now ?? new Date();
  const tier = PLAN_TIERS[period];
  const regularInCents = tier.priceInCents;
  const build = (priceInCents: number, reason: PlanPriceQuote["reason"], label: string | null, validUntil: Date | null): PlanPriceQuote =>
    ({ period, priceInCents, regularInCents, monthlyInCents: Math.round(priceInCents / tier.months), percentOff: Math.floor(((regularInCents - priceInCents) * 100) / regularInCents), savingsInCents: regularInCents - priceInCents, reason, label, validUntil });
  if (now.getTime() <= PLAN_LAUNCH.endsAt.getTime()) {
    return build(PLAN_LAUNCH.priceInCents[period], "lancamento", `Preço de lançamento até ${fmtDay(PLAN_LAUNCH.endsAt)}`, PLAN_LAUNCH.endsAt);
  }
  if (options.diagnosticReleasedAt) {
    const until = new Date(new Date(options.diagnosticReleasedAt).getTime() + DIAGNOSTIC_CREDIT.days * 86400000);
    if (now.getTime() <= until.getTime()) {
      return build(regularInCents - DIAGNOSTIC_CREDIT.amountInCents, "credito_diagnostico", `Desconto de ${formatBRL(DIAGNOSTIC_CREDIT.amountInCents / 100)} por ter feito o Diagnóstico 360º, até ${fmtDay(until)}`, until);
    }
  }
  return build(regularInCents, null, null, null);
}

export function quoteAllPeriods(options: { now?: Date; diagnosticReleasedAt?: Date | string | null } = {}) {
  return Object.fromEntries(PLAN_PERIODS.map(period => [period, quotePlanPrice(period, options)])) as Record<PlanPeriod, PlanPriceQuote>;
}

/* ------------------------------------------------------------------ */
/* Glossário: nome simples, nome técnico e pergunta que cada ferramenta responde */
/* ------------------------------------------------------------------ */

export type GuideKey = PlanTool | "sessao" | "objetivos" | "diagnostico" | "relatorio";

/**
 * Fonte única dos nomes exibidos. O cliente vê o nome simples e a pergunta; o nome técnico
 * aparece como selo do método. Mudou aqui, muda em todas as telas e no relatório.
 */
export const TOOL_GUIDE: Record<GuideKey, { name: string; short: string; tag: string; technical: string; question: string; howToRead: string }> = {
  diagnostico: { short: "Diagnóstico 360º", tag: "Ponto de partida", name: "Ponto de partida", technical: "Diagnóstico Estratégico 360º", question: "Como a empresa está hoje em cada área da gestão?", howToRead: "Notas de 0 a 100 por área; quanto maior, mais estruturada." },
  sessao: { short: "Sessão de clareza", tag: "Entrevista", name: "Sessão de clareza", technical: "Entrevista estratégica", question: "O que não apareceu no questionário e qual é a necessidade real do negócio?", howToRead: "Destaques da conversa, sempre com o trecho que os sustenta." },
  objetivos: { short: "Metas e como medir", tag: "Objetivos e KPIs", name: "Metas e como medir", technical: "Objetivos estratégicos e indicadores (KPIs)", question: "Aonde queremos chegar e como saber se está dando certo?", howToRead: "Cada meta tem o número de hoje, o número desejado e o prazo." },
  swot: { short: "Forças e fraquezas", tag: "SWOT", name: "Forças, fraquezas, oportunidades e ameaças", technical: "Matriz SWOT / FOFA", question: "Onde a empresa está forte ou vulnerável, por dentro e por fora?", howToRead: "Forças e fraquezas são internas; oportunidades e ameaças vêm do mercado." },
  gut: { short: "Prioridade dos problemas", tag: "GUT", name: "Prioridade dos problemas", technical: "Matriz GUT", question: "Qual problema resolver primeiro?", howToRead: "Cada problema recebe nota de gravidade, urgência e tendência; quanto maior o total, mais prioritário." },
  ishikawa: { short: "Causas dos problemas", tag: "Ishikawa", name: "Causas dos problemas", technical: "Diagrama de Ishikawa (espinha de peixe)", question: "Por que esse problema acontece?", howToRead: "As causas são organizadas por tipo; as marcadas como causa-raiz são as que mais valem a pena atacar." },
  bcg: { short: "Produtos e serviços", tag: "BCG", name: "Desempenho dos produtos e serviços", technical: "Matriz BCG", question: "Quais produtos sustentam o negócio e quais pedem uma decisão?", howToRead: "Estrela: cresce e lidera. Vaca leiteira: gera caixa. Interrogação: cresce, mas ainda sem liderança. Abacaxi: pouco crescimento e pouca participação." },
  ge: { short: "Onde investir", tag: "GE-McKinsey", name: "Onde investir", technical: "Matriz GE-McKinsey", question: "Em quais produtos ou mercados vale apostar mais?", howToRead: "Cruza a atratividade do mercado com a força da empresa: investir, ser seletivo ou colher." },
  ansoff: { short: "Caminhos de crescimento", tag: "Ansoff", name: "Caminhos de crescimento", technical: "Matriz Ansoff", question: "Crescer vendendo mais do mesmo, lançando algo novo ou buscando novos públicos?", howToRead: "Quanto mais longe do produto e do público atuais, maior o risco." },
  rfm: { short: "Clientes que mais valem", tag: "RFM", name: "Clientes que mais valem", technical: "Matriz RFM (recência, frequência e valor)", question: "Quem são os melhores clientes e quem está se afastando?", howToRead: "Os clientes são agrupados pelo tempo desde a última compra, quantas vezes compram e quanto gastam." },
  conteudo: { short: "Plano de conteúdo", tag: "Matriz de conteúdo", name: "Plano de conteúdo", technical: "Matriz de marketing de conteúdo", question: "O que comunicar, para quem e em que momento?", howToRead: "Equilibra conteúdos que atraem e que convencem, emocionais e racionais, em cada etapa da compra." },
  oportunidades: { short: "Oportunidades", tag: "Impacto × esforço", name: "Oportunidades priorizadas", technical: "Matriz impacto × esforço", question: "O que traz mais resultado com menos esforço?", howToRead: "Ganhos rápidos vêm primeiro; grandes apostas pedem recursos planejados." },
  iniciativas: { short: "Projetos prioritários", tag: "Iniciativas", name: "Projetos prioritários", technical: "Priorização de iniciativas", question: "Em que vale investir tempo e dinheiro agora?", howToRead: "Ordenados por impacto, urgência e facilidade; cada projeto atende a uma meta." },
  acao: { short: "Plano de ação", tag: "5W2H", name: "Plano de ação", technical: "Método 5W2H", question: "Quem faz o quê, onde, como, até quando e com quanto?", howToRead: "Cada linha responde: o quê, por quê, onde, quem, quando, como e quanto custa." },
  roadmap: { short: "Cronograma", tag: "Roadmap", name: "Cronograma", technical: "Roadmap", question: "O que acontece em cada mês ou trimestre?", howToRead: "Cada etapa aparece no dia do prazo; cada etapa concluída rende pontos e conquistas." },
  riscos: { short: "Riscos", tag: "Probabilidade × impacto", name: "Riscos e como preveni-los", technical: "Matriz de probabilidade × impacto", question: "O que pode atrapalhar e o que fazer antes?", howToRead: "Riscos com probabilidade e impacto altos precisam de um plano de prevenção e um responsável." },
  relatorio: { short: "Relatório", tag: "Documento final", name: "Relatório estratégico", technical: "Documento do planejamento", question: "O que foi decidido e por quê?", howToRead: "Reúne todas as análises, metas e o plano em um documento para consulta." },
};

/** Menor prazo que inclui a ferramenta (para mostrar o que um upgrade libera). */
export function minimumTierFor(tool: PlanTool): PlanPeriod {
  return PLAN_PERIODS.find(period => PLAN_TIERS[period].tools.includes(tool)) ?? "anual";
}

/** Sem prazo contratado, nenhuma ferramenta de planejamento está liberada. */
export function tierAllows(period: PlanPeriod | null | undefined, tool: PlanTool) {
  return Boolean(period && PLAN_TIERS[period].tools.includes(tool));
}

/** O que no plano ultrapassa os limites do prazo contratado. */
export function tierViolations(plan: PlanData, period: PlanPeriod | null | undefined): string[] {
  if (!period) return [];
  const tier = PLAN_TIERS[period];
  const issues: string[] = [];
  if (plan.objectives.length > tier.maxObjectives) issues.push(`O plano ${tier.label} permite até ${tier.maxObjectives} objetivo(s); há ${plan.objectives.length}.`);
  for (const objective of plan.objectives) {
    if (objective.kpis.length > tier.maxKpisPerObjective) issues.push(`“${objective.title}” tem ${objective.kpis.length} indicadores; o plano ${tier.label} permite ${tier.maxKpisPerObjective}.`);
  }
  const approved = plan.initiatives.filter(item => item.status === "aprovada").length;
  if (approved > tier.maxApprovedInitiatives) issues.push(`O plano ${tier.label} permite até ${tier.maxApprovedInitiatives} iniciativas aprovadas; há ${approved}.`);
  return issues;
}

/* ------------------------------------------------------------------ */
/* Cardápio de serviços (Produto 4) ligado às iniciativas               */
/* ------------------------------------------------------------------ */

export const SERVICE_MENU = [
  { id: "acompanhamento", name: "Gestão Estratégica e Acompanhamento", area: "Acompanhamento" },
  { id: "mentoria", name: "Mentoria de alinhamento", area: "Acompanhamento" },
  { id: "posicionamento", name: "Posicionamento e proposta de valor", area: "Consultoria Personalizada" },
  { id: "precificacao", name: "Precificação", area: "Consultoria Personalizada" },
  { id: "funil", name: "Processo comercial", area: "Consultoria Personalizada" },
  { id: "indicadores", name: "Indicadores e painel de gestão", area: "Consultoria Personalizada" },
  { id: "pesquisa", name: "Público e jornada do cliente", area: "Consultoria Personalizada" },
  { id: "benchmark", name: "Mercado e concorrência", area: "Consultoria Personalizada" },
  { id: "presenca_digital", name: "Análise da presença digital", area: "Consultoria Personalizada" },
  { id: "conteudo", name: "Linha editorial e calendário de comunicação", area: "Consultoria Personalizada" },
  { id: "eventos", name: "Eventos", area: "Projetos Pontuais" },
  { id: "campanhas", name: "Campanhas e lançamentos", area: "Projetos Pontuais" },
  { id: "processos", name: "Estruturação de processos", area: "Projetos Pontuais" },
] as const;

/**
 * Quem executa um projeto do plano. Reflete a 3ª fase da jornada (acompanhamento), à escolha do cliente:
 * seguir sozinho com o plano (equipe do cliente), contratar a consultoria (acompanhamento/gestão,
 * mentoria de alinhamento, projeto pontual ou consultoria personalizada) ou um parceiro indicado.
 */
export const EXECUTION_LABELS = { interna: "Equipe do cliente", apoio: "Consultoria", parceiro: "Parceiro indicado" } as const;

/**
 * Fase 3 (acompanhamento: serviços da consultoria e parceiros indicados) fica só no painel da
 * consultora até a estruturação terminar (decidido em 16/12/2026). Enquanto for false, a visão do
 * cliente (painel e relatório) recebe o plano sem quem executa nem serviços citados.
 */
export const PHASE3_VISIBLE_TO_CLIENT = false;

const PHASE3_PREFIXES = ["Consultoria:", "Parceiro indicado:", "Apoio especializado:"];

/** Plano como o cliente vê: sem a fase 3, enquanto ela não for liberada. */
export function clientSafePlan(data: PlanData): PlanData {
  if (PHASE3_VISIBLE_TO_CLIENT) return data;
  return {
    ...data,
    initiatives: data.initiatives.map(item => ({ ...item, execution: "interna" as const, serviceId: "", partner: "" })),
    actions: data.actions.map(action => PHASE3_PREFIXES.some(prefix => action.resources.trim().startsWith(prefix)) ? { ...action, resources: "" } : action),
  };
}

/** Texto curto de quem executa, para listas, relatório e plano de ação. */
export function executionLabel(initiative: Pick<Initiative, "execution" | "serviceId" | "partner">) {
  if (initiative.execution === "apoio") {
    const service = SERVICE_MENU.find(s => s.id === initiative.serviceId)?.name;
    return `Consultoria: ${service ?? "serviço a definir"}`;
  }
  if (initiative.execution === "parceiro") return `Parceiro indicado: ${initiative.partner?.trim() || "a definir"}`;
  return EXECUTION_LABELS.interna;
}

/* ------------------------------------------------------------------ */
/* Ponte com o Diagnóstico 360º                                        */
/* ------------------------------------------------------------------ */

/** Formato mínimo do resultado do Diagnóstico 360º usado pelo planejamento. */
export type DiagnosticInput = {
  overallScore: number | null;
  confidenceLabel: string;
  dimensions: Array<{ id: string; title: string; score: number | null; answered: number; total: number }>;
  priorities: Array<{ dimensionId: string; title: string; score: number; reason: string; nextStep: string }>;
  strengths: Array<{ title: string; score: number }>;
  gaps: string[];
};
export type DiagnosticContext = { challenge?: string | null; expectation?: string | null; moments?: string | null };

/** Perguntas da sessão de clareza por dimensão: buscam o que não aparece no questionário. */
export const CLARITY_QUESTION_BANK: Record<string, Array<{ text: string; purpose: string }>> = {
  strategy: [
    { text: "Se a empresa só pudesse atingir um resultado nos próximos 12 meses, qual seria? O que você aceitaria deixar de fazer para chegar lá?", purpose: "Revelar a prioridade real e as renúncias aceitas" },
    { text: "Quais decisões recentes foram tomadas por urgência e não por estratégia? O que levou a isso?", purpose: "Identificar onde os objetivos não orientam as decisões" },
  ],
  positioning: [
    { text: "Quando um cliente indica a empresa para alguém, o que ele costuma dizer? E o que você gostaria que ele dissesse?", purpose: "Comparar valor percebido e valor pretendido" },
    { text: "Para qual tipo de cliente vocês já disseram não, ou deveriam dizer?", purpose: "Delimitar o público prioritário" },
  ],
  market: [
    { text: "Quem são os três clientes que mais geram resultado hoje? O que eles têm em comum?", purpose: "Mapear o perfil de maior valor (base para RFM e BCG)" },
    { text: "Qual mudança no mercado ou na concorrência mais preocupa você hoje? Por quê?", purpose: "Levantar ameaças e oportunidades externas" },
  ],
  marketing: [
    { text: "Qual ação de marketing trouxe clientes de verdade no último ano? Como vocês sabem disso?", purpose: "Separar percepção de evidência" },
    { text: "Que conteúdo ou mensagem os clientes mais comentam ou pedem?", purpose: "Alimentar a matriz de conteúdo" },
  ],
  sales: [
    { text: "Descreva a última venda perdida que mais incomodou. Em que momento ela foi perdida?", purpose: "Encontrar causas de perda (Ishikawa)" },
    { text: "Quem decide a compra do lado do cliente e quanto tempo leva entre o primeiro contato e o fechamento?", purpose: "Entender o ciclo e os decisores" },
  ],
  operations: [
    { text: "Se a pessoa-chave da operação tirasse 30 dias de férias amanhã, o que pararia?", purpose: "Revelar dependências e gargalos" },
    { text: "Onde a equipe mais refaz trabalho ou espera por alguém?", purpose: "Mapear retrabalho e gargalos" },
  ],
  metrics: [
    { text: "Quais três números você olha para saber se o mês foi bom? Com que frequência?", purpose: "Definir indicadores e linha de base" },
    { text: "Quando um número ficou abaixo do esperado, o que aconteceu em seguida?", purpose: "Testar a cultura de ação corretiva" },
  ],
  evolution: [
    { text: "Qual iniciativa importante dos últimos anos não deu certo? O que vocês aprenderam?", purpose: "Levantar riscos recorrentes" },
    { text: "Que tipo de reunião acontece hoje para acompanhar prioridades, e o que sai dela?", purpose: "Desenhar o ritual de acompanhamento" },
  ],
};

function gravityFromScore(score: number) {
  if (score < 25) return 5;
  if (score < 50) return 4;
  if (score < 75) return 3;
  return 2;
}

/**
 * Cria o plano inicial a partir do diagnóstico aprovado. Nada é inventado: forças e
 * fraquezas vêm das notas, os problemas vêm das prioridades (com G derivado da nota e
 * U/T neutros para validar na sessão) e as perguntas cobrem as dimensões frágeis e as lacunas.
 */
export function seedPlanFromDiagnostic(result: DiagnosticInput, context: DiagnosticContext = {}, today = new Date()): PlanData {
  const plan = emptyPlan();
  plan.context.startDate = firstDayOfNextMonth(today);

  for (const dimension of result.dimensions) {
    if (dimension.score === null) continue;
    if (dimension.score >= 62) {
      plan.swot.push({ id: newId(), quadrant: "S", text: `${dimension.title}: base estruturada (nota ${dimension.score}/100 no diagnóstico).`, weight: dimension.score >= 75 ? 3 : 2, origin: { kind: "diagnostico", refId: dimension.id, label: dimension.title } });
    } else if (dimension.score < 50) {
      plan.swot.push({ id: newId(), quadrant: "W", text: `${dimension.title}: estrutura frágil (nota ${dimension.score}/100 no diagnóstico).`, weight: dimension.score < 25 ? 3 : 2, origin: { kind: "diagnostico", refId: dimension.id, label: dimension.title } });
    }
  }

  for (const priority of result.priorities.slice(0, 5)) {
    plan.problems.push({
      id: newId(),
      title: priority.title,
      description: priority.reason,
      g: gravityFromScore(priority.score),
      u: 3,
      t: 3,
      validated: false,
      origin: { kind: "diagnostico", refId: priority.dimensionId, label: `Prioridade do diagnóstico (nota ${priority.score})` },
    });
  }

  // Roteiro enxuto: uma pergunta de aprofundamento para cada uma das três dimensões mais frágeis.
  // As lacunas e as perguntas estratégicas do relatório já estão no questionário de validação.
  const weakIds = result.priorities.slice(0, 3).map(item => item.dimensionId);
  for (const dimensionId of weakIds) {
    const question = (CLARITY_QUESTION_BANK[dimensionId] ?? [])[0];
    if (question) plan.questions.push({ id: newId(), text: question.text, purpose: question.purpose, linkedTo: `dimensao:${dimensionId}`, status: "pendente", answer: "", fromAI: false });
  }
  if (context.challenge) {
    plan.questions.unshift({ id: newId(), text: `No diagnóstico, o principal desafio foi descrito assim: “${clipText(context.challenge, 280)}”. O que está por trás disso? Desde quando acontece e quanto custa para a empresa?`, purpose: "Aprofundar o desafio declarado até a necessidade real", linkedTo: "desafio", status: "pendente", answer: "", fromAI: false });
  }
  if (context.expectation) {
    plan.questions.push({ id: newId(), text: `A expectativa registrada foi: “${clipText(context.expectation, 240)}”. Como você vai saber, ao fim do período do plano, que isso foi alcançado?`, purpose: "Transformar expectativa em objetivo mensurável", linkedTo: "objetivos", status: "pendente", answer: "", fromAI: false });
  }
  return plan;
}

function firstDayOfNextMonth(date: Date) {
  const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
  return next.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Matrizes                                                            */
/* ------------------------------------------------------------------ */

export function gutScore(problem: Pick<Problem, "g" | "u" | "t">) {
  return problem.g * problem.u * problem.t;
}

export function rankProblems(problems: Problem[]) {
  // Empate mantém a ordem de cadastro, que segue as prioridades do diagnóstico (sort é estável).
  return [...problems].map(problem => ({ ...problem, score: gutScore(problem) })).sort((a, b) => b.score - a.score);
}

export type BcgQuadrant = "estrela" | "vaca" | "interrogacao" | "abacaxi";
export const BCG_LABELS: Record<BcgQuadrant, { label: string; action: string }> = {
  estrela: { label: "Estrela", action: "Investir para sustentar o crescimento e defender a liderança." },
  vaca: { label: "Vaca leiteira", action: "Proteger margem e usar o caixa gerado para financiar estrelas e interrogações." },
  interrogacao: { label: "Interrogação", action: "Decidir: investir para ganhar participação ou reduzir esforço." },
  abacaxi: { label: "Abacaxi", action: "Reposicionar, simplificar ou descontinuar, liberando recursos." },
};
export function bcgQuadrant(offering: Pick<Offering, "marketGrowth" | "relativeShare">, growthThreshold = 10): BcgQuadrant {
  const highGrowth = offering.marketGrowth >= growthThreshold;
  const highShare = offering.relativeShare >= 1;
  if (highGrowth && highShare) return "estrela";
  if (!highGrowth && highShare) return "vaca";
  if (highGrowth && !highShare) return "interrogacao";
  return "abacaxi";
}

export type GeBand = "baixa" | "media" | "alta";
export type GeStrategy = "investir" | "seletividade" | "colher";
export const GE_LABELS: Record<GeStrategy, { label: string; action: string }> = {
  investir: { label: "Investir e crescer", action: "Priorizar recursos, ampliar presença e capacidade." },
  seletividade: { label: "Seletividade", action: "Investir com critério nos segmentos mais rentáveis e acompanhar de perto." },
  colher: { label: "Colher ou desinvestir", action: "Maximizar o caixa com investimento mínimo ou planejar a saída." },
};
function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}
function band(value: number | null): GeBand | null {
  if (value === null) return null;
  if (value < 2.34) return "baixa";
  if (value < 3.67) return "media";
  return "alta";
}
export function geEvaluation(offering: Pick<Offering, "attractiveness" | "strength">) {
  const attractiveness = average(GE_ATTRACTIVENESS_FACTORS.map(factor => offering.attractiveness[factor.id]).filter((v): v is number => typeof v === "number"));
  const strength = average(GE_STRENGTH_FACTORS.map(factor => offering.strength[factor.id]).filter((v): v is number => typeof v === "number"));
  const a = band(attractiveness);
  const s = band(strength);
  let strategy: GeStrategy | null = null;
  if (a && s) {
    const points = { baixa: 0, media: 1, alta: 2 } as const;
    const total = points[a] + points[s];
    strategy = total >= 3 ? "investir" : total === 2 ? "seletividade" : "colher";
  }
  return { attractiveness, strength, attractivenessBand: a, strengthBand: s, strategy };
}

export type AnsoffStrategy = "penetracao" | "desenvolvimento_produto" | "desenvolvimento_mercado" | "diversificacao";
export const ANSOFF_LABELS: Record<AnsoffStrategy, { label: string; risk: string; riskLevel: number }> = {
  penetracao: { label: "Penetração de mercado", risk: "Risco baixo", riskLevel: 1 },
  desenvolvimento_produto: { label: "Desenvolvimento de produto", risk: "Risco moderado", riskLevel: 2 },
  desenvolvimento_mercado: { label: "Desenvolvimento de mercado", risk: "Risco moderado", riskLevel: 2 },
  diversificacao: { label: "Diversificação", risk: "Risco alto", riskLevel: 3 },
};
export function ansoffStrategy(move: Pick<AnsoffMove, "product" | "market">): AnsoffStrategy {
  if (move.product === "atual" && move.market === "atual") return "penetracao";
  if (move.product === "novo" && move.market === "atual") return "desenvolvimento_produto";
  if (move.product === "atual" && move.market === "novo") return "desenvolvimento_mercado";
  return "diversificacao";
}

/* RFM -------------------------------------------------------------- */

export const RFM_SEGMENTS = {
  campeoes: { label: "Campeões", action: "Reconhecer, pedir indicação e depoimento, oferecer novidades primeiro.", content: "inspirar" },
  nao_perder: { label: "Não pode perder", action: "Contato pessoal imediato para entender o afastamento e recuperar.", content: "convencer" },
  leais: { label: "Leais", action: "Programa de relacionamento e venda complementar.", content: "inspirar" },
  em_risco: { label: "Em risco", action: "Campanha de reativação com oferta relevante e escuta ativa.", content: "convencer" },
  potenciais: { label: "Potenciais leais", action: "Incentivar a segunda e a terceira compra com conteúdo de uso.", content: "educar" },
  novos: { label: "Novos clientes", action: "Boas-vindas e acompanhamento da primeira experiência.", content: "educar" },
  atencao: { label: "Precisam de atenção", action: "Ofertas por tempo limitado e lembretes baseados no histórico.", content: "convencer" },
  hibernando: { label: "Hibernando", action: "Conteúdo de reaproximação com baixo custo.", content: "entreter" },
  perdidos: { label: "Perdidos", action: "Pesquisa de motivo de saída; investimento mínimo.", content: "entreter" },
} as const;
export type RfmSegmentId = keyof typeof RFM_SEGMENTS;

/** Nota 1–5 por posição (quintis). Valores iguais recebem a mesma nota. */
function quintileScores(values: number[], higherIsBetter: boolean) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  return values.map(value => {
    const below = sorted.filter(item => item < value).length;
    const equal = sorted.filter(item => item === value).length;
    const percentile = (below + equal / 2) / n;
    const score = Math.min(5, Math.max(1, Math.ceil(percentile * 5)));
    return higherIsBetter ? score : 6 - score;
  });
}

export function rfmSegmentFor(r: number, f: number, m: number): RfmSegmentId {
  const fm = (f + m) / 2;
  if (r >= 4 && fm >= 4) return "campeoes";
  if (r <= 2 && fm >= 4.5) return "nao_perder";
  if (r >= 3 && fm >= 3.5) return "leais";
  if (r <= 2 && fm >= 3) return "em_risco";
  if (r >= 4 && f <= 1) return "novos";
  if (r >= 3 && fm >= 2) return "potenciais";
  if (r === 3) return "atencao";
  if (r === 2) return "hibernando";
  return "perdidos";
}

export function computeRfm(customers: RfmCustomer[]) {
  if (!customers.length) return { scored: [], segments: [] as Array<{ id: RfmSegmentId; label: string; action: string; count: number; revenue: number; revenueShare: number; customerShare: number }>, totalRevenue: 0 };
  const r = quintileScores(customers.map(c => c.recencyDays), false);
  const f = quintileScores(customers.map(c => c.frequency), true);
  const m = quintileScores(customers.map(c => c.monetary), true);
  const scored = customers.map((customer, index) => ({ ...customer, r: r[index], f: f[index], m: m[index], segment: rfmSegmentFor(r[index], f[index], m[index]) }));
  const totalRevenue = customers.reduce((sum, c) => sum + c.monetary, 0);
  const segments = (Object.keys(RFM_SEGMENTS) as RfmSegmentId[]).map(segmentId => {
    const members = scored.filter(item => item.segment === segmentId);
    const revenue = members.reduce((sum, item) => sum + item.monetary, 0);
    return { id: segmentId, label: RFM_SEGMENTS[segmentId].label, action: RFM_SEGMENTS[segmentId].action, count: members.length, revenue, revenueShare: totalRevenue ? revenue / totalRevenue : 0, customerShare: members.length / customers.length };
  }).filter(segment => segment.count > 0);
  return { scored, segments, totalRevenue };
}

/** Lê CSV/planilha colada: código; dias desde a última compra; nº de compras; valor total. */
export function parseRfmCsv(text: string): { customers: RfmCustomer[]; errors: string[] } {
  const customers: RfmCustomer[] = [];
  const errors: string[] = [];
  // Aceita "1.234,56", "1234,56", "1234.56" e "R$ 1.234".
  const toNumber = (value: string) => {
    const clean = value.trim().replace(/R\$\s?/i, "");
    if (!clean) return Number.NaN;
    return Number(clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(clean) ? clean.replace(/\./g, "") : clean);
  };
  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    const separator = /[;\t]/.test(line) ? /[;\t]/ : /,/;
    const cells = line.split(separator).map(cell => cell.trim().replace(/^"|"$/g, ""));
    if (cells.length < 4) { errors.push(`Linha ${index + 1}: esperado 4 colunas.`); return; }
    const [code, recency, frequency, monetary] = cells;
    const values = [toNumber(recency), toNumber(frequency), toNumber(monetary)];
    if (values.some(value => Number.isNaN(value))) {
      if (index === 0) return; // cabeçalho
      errors.push(`Linha ${index + 1}: valores numéricos inválidos.`);
      return;
    }
    customers.push({ code: code.slice(0, 40), recencyDays: values[0], frequency: values[1], monetary: values[2] });
  });
  return { customers: customers.slice(0, 5000), errors };
}

/* Conteúdo --------------------------------------------------------- */

export function contentCoverage(items: ContentItem[]) {
  const byQuadrant = Object.fromEntries(CONTENT_QUADRANTS.map(q => [q.id, items.filter(item => item.quadrant === q.id).length])) as Record<ContentItem["quadrant"], number>;
  const byFunnel = Object.fromEntries(FUNNEL_STAGES.map(s => [s.id, items.filter(item => item.funnel === s.id).length])) as Record<ContentItem["funnel"], number>;
  const missingQuadrants = CONTENT_QUADRANTS.filter(q => byQuadrant[q.id] === 0).map(q => q.label);
  const missingStages = FUNNEL_STAGES.filter(s => byFunnel[s.id] === 0).map(s => s.label);
  const withoutObjective = items.filter(item => !item.objectiveId).length;
  return { byQuadrant, byFunnel, missingQuadrants, missingStages, withoutObjective };
}

/* Oportunidades ---------------------------------------------------- */

export type OpportunityQuadrant = "ganho_rapido" | "grande_aposta" | "complementar" | "evitar";
export const OPPORTUNITY_QUADRANTS: Record<OpportunityQuadrant, { label: string; hint: string }> = {
  ganho_rapido: { label: "Ganhos rápidos", hint: "Alto impacto, baixo esforço: fazer primeiro" },
  grande_aposta: { label: "Grandes apostas", hint: "Alto impacto, alto esforço: planejar com recursos" },
  complementar: { label: "Complementares", hint: "Baixo impacto, baixo esforço: encaixar quando houver folga" },
  evitar: { label: "Evitar por agora", hint: "Baixo impacto, alto esforço: adiar ou descartar" },
};
export function opportunityQuadrant(item: Pick<Opportunity, "impact" | "effort">): OpportunityQuadrant {
  const highImpact = item.impact >= 3;
  const highEffort = item.effort >= 3;
  if (highImpact && !highEffort) return "ganho_rapido";
  if (highImpact && highEffort) return "grande_aposta";
  if (!highImpact && !highEffort) return "complementar";
  return "evitar";
}

export type OpportunitySuggestion = {
  title: string; description: string; impact: number; effort: number; origin: Origin;
  /** Para a tela: chave estável, observação da sessão e outras pendências da mesma dimensão. */
  key?: string; note?: string; related?: string[]; relatedKeys?: string[];
};
export const suggestionKey = (origin: Origin) => `${origin.kind}:${origin.refId ?? ""}`;

/** Coleta, de todas as matrizes, candidatos ao mapa de oportunidades que ainda não estão nele. */
/* Semelhança entre textos ---------------------------------------- */

const STOPWORDS = new Set("para pelo pela pelos pelas como com sem sobre entre ante desde ate até mais menos muito muita muitos muitas cada todo toda todos todas outro outra outros outras esse essa esses essas este esta estes estas isso isto aquilo qual quais quando onde porque porquê que uma umas uns dos das nos nas aos seu sua seus suas voce você negocio negócio empresa hoje ainda tambem também ser ter faz fazer feito está esta são sao foi vai".split(" ").map(w => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "")));

/** Palavras significativas de um texto, sem acento e reduzidas ao radical (5 letras). */
export function textTokens(text: string) {
  return new Set(text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !STOPWORDS.has(w)).map(w => w.slice(0, 5)));
}

/**
 * Dois textos dizem praticamente a mesma coisa? Compara as palavras significativas pela
 * sobreposição sobre o texto mais curto (um texto curto contido num longo também conta).
 */
export function isSimilarText(a: string, b: string, threshold = 0.6) {
  const ta = textTokens(a), tb = textTokens(b);
  const small = ta.size <= tb.size ? ta : tb, large = ta.size <= tb.size ? tb : ta;
  if (small.size < 3) return a.trim().toLowerCase() === b.trim().toLowerCase();
  let shared = 0;
  small.forEach(token => { if (large.has(token)) shared++; });
  return shared / small.size >= threshold;
}

/** Perguntas novas que não repetem as existentes (nem umas às outras), nem os textos de referência. */
export function newDistinctQuestions<T extends { text: string }>(existing: Array<{ text: string }>, incoming: T[], reference: string[] = []) {
  const kept: T[] = [];
  for (const question of incoming) {
    const pool = [...existing.map(q => q.text), ...reference, ...kept.map(q => q.text)];
    if (!question.text.trim() || pool.some(text => isSimilarText(text, question.text))) continue;
    kept.push(question);
  }
  return kept;
}

/** Corta um texto no limite, na última palavra inteira, com reticências. */
export function clipText(text: string, max: number) {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  const space = clean.lastIndexOf(" ", max - 1);
  return `${clean.slice(0, space > max * 0.6 ? space : max - 1).trimEnd()}…`;
}

export function collectOpportunitySuggestions(plan: PlanData, period?: PlanPeriod | null): OpportunitySuggestion[] {
  const allowed = (tool: PlanTool) => period === undefined || tierAllows(period, tool);
  const used = new Set([...[...plan.opportunities, ...plan.initiatives].map(item => suggestionKey(item.origin)), ...plan.dismissedSuggestions]);
  const suggestions: OpportunitySuggestion[] = [];
  const push = (s: OpportunitySuggestion) => { const key = suggestionKey(s.origin); if (!used.has(key)) suggestions.push({ ...s, key }); };

  if (allowed("swot")) for (const item of plan.swot.filter(i => i.quadrant === "O")) push({ title: clipText(item.text, 160), description: "Oportunidade externa registrada na SWOT.", impact: item.weight + 2, effort: 3, origin: { kind: "swot", refId: item.id, label: "Oportunidade" } });
  for (const item of plan.offerings) {
    const quadrant = bcgQuadrant(item, plan.bcgGrowthThreshold);
    if (allowed("bcg") && (quadrant === "estrela" || quadrant === "interrogacao")) push({ title: `${quadrant === "estrela" ? "Acelerar" : "Testar ganho de participação de"} ${item.name}`, description: `${BCG_LABELS[quadrant].label} na BCG: ${BCG_LABELS[quadrant].action}`, impact: quadrant === "estrela" ? 5 : 4, effort: quadrant === "estrela" ? 3 : 4, origin: { kind: "bcg", refId: item.id, label: BCG_LABELS[quadrant].label } });
    const ge = geEvaluation(item);
    if (allowed("ge") && ge.strategy === "investir") push({ title: `Investir em ${item.name}`, description: `GE-McKinsey: ${GE_LABELS.investir.action}`, impact: 5, effort: 4, origin: { kind: "ge", refId: item.id, label: GE_LABELS.investir.label } });
  }
  for (const move of allowed("ansoff") ? plan.ansoff : []) {
    const strategy = ansoffStrategy(move);
    push({ title: move.title, description: `${ANSOFF_LABELS[strategy].label} (${ANSOFF_LABELS[strategy].risk.toLowerCase()}).`, impact: 4, effort: ANSOFF_LABELS[strategy].riskLevel + 1, origin: { kind: "ansoff", refId: move.id, label: ANSOFF_LABELS[strategy].label } });
  }
  const rfm = computeRfm(allowed("rfm") ? plan.rfmCustomers : []);
  for (const segment of rfm.segments) {
    if (["em_risco", "nao_perder", "campeoes", "potenciais"].includes(segment.id) && segment.count > 0) push({ title: `${segment.label}: ${segment.action.split(".")[0].toLowerCase()}`, description: `${segment.count} cliente(s), ${(segment.revenueShare * 100).toFixed(0)}% da receita analisada.`, impact: segment.revenueShare >= 0.2 ? 5 : 3, effort: 2, origin: { kind: "rfm", refId: segment.id, label: segment.label } });
  }
  for (const diagram of allowed("ishikawa") ? plan.ishikawa : []) {
    const problem = plan.problems.find(p => p.id === diagram.problemId);
    for (const cause of diagram.causes.filter(c => c.isRoot)) push({ title: `Resolver causa: ${clipText(cause.text, 140)}`, description: `Causa-raiz de “${problem?.title ?? "problema"}”.`, impact: problem ? Math.min(5, Math.max(3, problem.g)) : 4, effort: 3, origin: { kind: "ishikawa", refId: cause.id, label: `Causa-raiz de: ${clipText(problem?.title ?? "", 80)}` } });
  }
  // Recomendações das dimensões prioritárias que a validação mostrou ainda não feitas:
  // uma sugestão por dimensão (o passo a dar primeiro), com as demais pendências na descrição,
  // para não inundar o mapa. Ao promover uma, a próxima pendência da dimensão vira a sugestão.
  const pendingByDimension = new Map<string, Array<[string, ReviewEntry]>>();
  for (const [key, entry] of Object.entries(plan.diagnosticReview.entries)) {
    if (!entry.priority || entry.checked || (entry.kind !== "passo" && entry.kind !== "acao")) continue;
    if (used.has(`diagnostico:${key.slice(0, 60)}`)) continue;
    const list = pendingByDimension.get(entry.dimensionId) ?? [];
    list.push([key, entry]);
    pendingByDimension.set(entry.dimensionId, list);
  }
  for (const list of pendingByDimension.values()) {
    list.sort((a, b) => (a[1].kind === "passo" ? 0 : 1) - (b[1].kind === "passo" ? 0 : 1));
    const [[key, lead], ...others] = list;
    const title = lead.text.replace(/^Próximo passo da prioridade:\s*/, "");
    const plain = (text: string) => text.replace(/^Próximo passo da prioridade:\s*/, "").trim().replace(/[.;:\s]+$/, "");
    const rest = others.length ? ` Também pendente: ${others.slice(0, 4).map(([, e]) => plain(e.text)).join("; ")}${others.length > 4 ? `; e mais ${others.length - 4}` : ""}.` : "";
    push({ title: clipText(title, 160), description: clipText(`Recomendação do Diagnóstico 360º (${lead.dimensionTitle}) ainda não efetivada.${lead.note.trim() ? ` Obs.: ${lead.note.trim().replace(/[.\s]+$/, "")}.` : ""}${rest}`, 2000), impact: lead.kind === "passo" ? 4 : 3, effort: 2, origin: { kind: "diagnostico", refId: key.slice(0, 60), label: `Não efetivado: ${lead.dimensionTitle}`.slice(0, 200) }, note: lead.note.trim() || undefined, related: others.map(([, e]) => plain(e.text)), relatedKeys: others.map(([k]) => `diagnostico:${k.slice(0, 60)}`) });
  }
  return suggestions;
}

/* Validação do diagnóstico ---------------------------------------- */

const FINDING_KINDS = new Set<ReviewEntry["kind"]>(["contexto", "leitura", "especialista", "ponto"]);
const SUGGESTION_KINDS = new Set<ReviewEntry["kind"]>(["passo", "acao"]);

export function reviewSummary(plan: PlanData) {
  const entries = Object.values(plan.diagnosticReview.entries);
  const findings = entries.filter(e => FINDING_KINDS.has(e.kind));
  const suggestions = entries.filter(e => SUGGESTION_KINDS.has(e.kind));
  const ofKind = (kind: ReviewEntry["kind"]) => { const list = entries.filter(e => e.kind === kind); return { total: list.length, checked: list.filter(e => e.checked).length }; };
  return {
    started: entries.length > 0,
    findings: findings.length,
    confirmed: findings.filter(e => e.checked).length,
    suggestions: suggestions.length,
    done: suggestions.filter(e => e.checked).length,
    signals: ofKind("sinal"),
    questions: ofKind("pergunta"),
    gaps: ofKind("lacuna"),
    notes: entries.filter(e => e.note.trim()).length,
    notConfirmed: findings.filter(e => !e.checked),
    pending: suggestions.filter(e => !e.checked),
    effective: suggestions.filter(e => e.checked),
    findingNotes: findings.filter(e => e.note.trim()),
    answered: entries.filter(e => (e.kind === "pergunta" || e.kind === "lacuna" || e.kind === "sinal") && e.note.trim()),
  };
}

/** Texto curto para a IA: o que se confirmou, o que já foi feito e o que ficou pendente. */
export function reviewForPrompt(plan: PlanData, limit = 40) {
  const entries = Object.values(plan.diagnosticReview.entries);
  if (!entries.length) return null;
  const line = (e: ReviewEntry) => `- [${e.dimensionTitle}] ${e.text.slice(0, 220)}${e.note.trim() ? ` (obs.: ${e.note.trim().slice(0, 300)})` : ""}`;
  const r = reviewSummary(plan);
  return [
    `Validação do diagnóstico na sessão (relatório revisado pela especialista): ${r.confirmed}/${r.findings} leituras, pontos e observações conferem; ${r.done}/${r.suggestions} recomendações já efetivadas; ${r.signals.checked}/${r.signals.total} sinais de avanço já aparecem.`,
    r.notConfirmed.length ? `Não conferem:\n${r.notConfirmed.slice(0, limit).map(line).join("\n")}` : "",
    r.effective.length ? `Já efetivadas:\n${r.effective.slice(0, limit).map(line).join("\n")}` : "",
    r.pending.length ? `Ainda não efetivadas:\n${r.pending.slice(0, limit).map(line).join("\n")}` : "",
    r.findingNotes.filter(e => e.checked).length ? `Complementos às leituras que conferem:\n${r.findingNotes.filter(e => e.checked).slice(0, limit).map(line).join("\n")}` : "",
    r.answered.length ? `Respostas e esclarecimentos (perguntas, lacunas, sinais):\n${r.answered.slice(0, limit).map(line).join("\n")}` : "",
    plan.diagnosticReview.generalNote.trim() ? `Observação geral: ${plan.diagnosticReview.generalNote.trim().slice(0, 1500)}` : "",
  ].filter(Boolean).join("\n\n");
}

/* Iniciativas, ações e riscos ------------------------------------- */

/**
 * Urgência sugerida para uma iniciativa nascida de uma oportunidade: quando a origem é uma
 * causa-raiz do Ishikawa, herda a urgência (U) do problema na GUT; nos demais casos, 3.
 */
export function inheritedUrgency(plan: PlanData, opportunity: Pick<Opportunity, "origin">) {
  if (opportunity.origin.kind === "diagnostico") {
    // Recomendação não efetivada (refId "dimensão:item"): herda a urgência do problema da GUT daquela dimensão.
    const dimensionId = (opportunity.origin.refId ?? "").split(":")[0];
    return plan.problems.find(p => p.origin.kind === "diagnostico" && p.origin.refId === dimensionId)?.u ?? 3;
  }
  if (opportunity.origin.kind !== "ishikawa") return 3;
  const diagram = plan.ishikawa.find(d => d.causes.some(c => c.id === opportunity.origin.refId));
  return plan.problems.find(p => p.id === diagram?.problemId)?.u ?? 3;
}

/** Prioridade = impacto × urgência × facilidade (6 − esforço). Escala de 1 a 125. */
export function initiativePriority(item: Pick<Initiative, "impact" | "urgency" | "effort">) {
  return item.impact * item.urgency * (6 - item.effort);
}

export function rankInitiatives(initiatives: Initiative[]) {
  return [...initiatives].map(item => ({ ...item, priority: initiativePriority(item) })).sort((a, b) => b.priority - a.priority || a.title.localeCompare(b.title));
}

export function riskLevel(risk: Pick<Risk, "probability" | "impact">) {
  const value = risk.probability * risk.impact;
  return { value, level: value >= 6 ? "alto" as const : value >= 3 ? "medio" as const : "baixo" as const };
}

/**
 * Aprova uma iniciativa e cria a ação 5W2H correspondente (se ainda não existir).
 * Regra: só é aprovada uma iniciativa ligada a um objetivo.
 */
export function approveInitiative(plan: PlanData, initiativeId: string, period?: PlanPeriod | null): { plan: PlanData; error?: string } {
  const initiative = plan.initiatives.find(item => item.id === initiativeId);
  if (!initiative) return { plan, error: "Iniciativa não encontrada." };
  if (period && initiative.status !== "aprovada") {
    const tier = PLAN_TIERS[period];
    const approvedCount = plan.initiatives.filter(item => item.status === "aprovada").length;
    if (approvedCount >= tier.maxApprovedInitiatives) return { plan, error: `O plano ${tier.label} permite até ${tier.maxApprovedInitiatives} iniciativas aprovadas. Descarte uma ou contrate um prazo maior.` };
  }
  const objective = plan.objectives.find(item => item.id === initiative.objectiveId);
  if (!objective) return { plan, error: "Ligue a iniciativa a um objetivo estratégico antes de aprovar." };
  const initiatives = plan.initiatives.map(item => item.id === initiativeId ? { ...item, status: "aprovada" as const } : item);
  const hasAction = plan.actions.some(action => action.initiativeId === initiativeId);
  const actions = hasAction ? plan.actions : [...plan.actions, {
    id: newId(),
    initiativeId,
    what: initiative.title,
    why: `Contribui para o objetivo “${objective.title}”.${initiative.description ? ` ${initiative.description}` : ""}`.slice(0, 4000),
    where: "",
    who: "",
    start: "",
    end: "",
    how: "",
    howMuch: initiative.costEstimate,
    resources: initiative.execution === "interna" ? "" : executionLabel(initiative),
    status: "nao_iniciada" as const,
    hours: 0,
    doneAt: "",
  }];
  return { plan: { ...plan, initiatives, actions } };
}

/** Ao descartar ou voltar uma iniciativa para proposta, remove as ações ainda não iniciadas. */
export function unapproveInitiative(plan: PlanData, initiativeId: string, status: "proposta" | "descartada"): PlanData {
  return {
    ...plan,
    initiatives: plan.initiatives.map(item => item.id === initiativeId ? { ...item, status } : item),
    actions: plan.actions.filter(action => action.initiativeId !== initiativeId || action.status !== "nao_iniciada"),
  };
}

/* Roadmap ---------------------------------------------------------- */

/** Nome da empresa para mostrar ao cliente: o nome de exibição, ou o do cadastro sem caixa alta e sem a natureza jurídica. */
export function companyDisplayName(registered: string | null | undefined, displayName?: string | null) {
  const chosen = (displayName ?? "").trim();
  if (chosen) return chosen;
  let name = (registered ?? "").trim();
  if (!name) return null;
  name = name.replace(/[\s,.-]+(LTDA|ME|EPP|EIRELI|S\/?A|MEI|SLU)\.?$/i, "").trim();
  const letters = name.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters && letters === letters.toUpperCase()) {
    const small = new Set(["de", "da", "do", "das", "dos", "e"]);
    name = name.toLowerCase().split(/\s+/).map((word, i) => i > 0 && small.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
  }
  return name;
}

export function roadmapMonths(startDate: string, horizonMonths: number) {
  const base = startDate ? new Date(`${startDate}T00:00:00Z`) : new Date();
  return Array.from({ length: horizonMonths }, (_, index) => {
    const date = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + index, 1));
    return { key: date.toISOString().slice(0, 7), label: date.toLocaleDateString("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" }), quarter: Math.floor(index / 3) + 1 };
  });
}

/** Último dia do horizonte do plano (início + meses − 1 dia), em AAAA-MM-DD. */
export function planEndDate(context: Pick<PlanData["context"], "startDate" | "horizonMonths">) {
  if (!context.startDate) return "";
  const start = new Date(`${context.startDate}T00:00:00Z`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + context.horizonMonths, start.getUTCDate() - 1));
  return end.toISOString().slice(0, 10);
}

/** Ações aprovadas que terminam (ou começam) depois do fim do prazo do plano. */
export function actionsBeyondHorizon(plan: PlanData) {
  const end = planEndDate(plan.context);
  if (!end) return [];
  const approved = new Set(plan.initiatives.filter(i => i.status === "aprovada").map(i => i.id));
  return plan.actions.filter(a => approved.has(a.initiativeId) && ((a.end && a.end > end) || (a.start && a.start > end)));
}

/** Posição de uma ação no roadmap (índices de mês, inclusive), ou null sem datas. */
export function actionSpan(action: Pick<Action, "start" | "end">, months: Array<{ key: string }>) {
  if (!action.start) return null;
  const startKey = action.start.slice(0, 7);
  const endKey = (action.end || action.start).slice(0, 7);
  const first = months.findIndex(m => m.key >= startKey);
  let last = -1;
  months.forEach((m, index) => { if (m.key <= endKey) last = index; });
  if (startKey > months[months.length - 1]?.key || endKey < months[0]?.key) return null;
  return { from: first === -1 ? 0 : first, to: last === -1 ? months.length - 1 : last };
}

/* Saúde do plano e painel ----------------------------------------- */

export type PlanAlert = { level: "alto" | "medio" | "info"; text: string; tab: string };

export function planHealth(plan: PlanData, period?: PlanPeriod | null): PlanAlert[] {
  const alerts: PlanAlert[] = [];
  const allowed = (tool: PlanTool) => period === undefined || tierAllows(period, tool);
  for (const issue of tierViolations(plan, period)) alerts.push({ level: "alto", text: issue, tab: issue.includes("iniciativas") ? "iniciativas" : "objetivos" });
  const pendingInsights = plan.insights.filter(i => i.status === "pendente").length;
  if (pendingInsights) alerts.push({ level: "info", text: `${pendingInsights} insight(s) da sessão de clareza aguardando revisão.`, tab: "sessao" });
  if (!plan.objectives.length) alerts.push({ level: "alto", text: "Nenhum objetivo estratégico definido.", tab: "objetivos" });
  for (const objective of plan.objectives) {
    if (!objective.kpis.length) alerts.push({ level: "alto", text: `Objetivo “${objective.title}” sem indicador.`, tab: "objetivos" });
    else if (objective.kpis.some(k => !k.target)) alerts.push({ level: "medio", text: `Objetivo “${objective.title}” tem indicador sem meta.`, tab: "objetivos" });
    if (!plan.initiatives.some(i => i.objectiveId === objective.id && i.status === "aprovada")) alerts.push({ level: "medio", text: `Objetivo “${objective.title}” ainda sem iniciativa aprovada.`, tab: "iniciativas" });
  }
  if (plan.objectives.length > 5) alerts.push({ level: "medio", text: "Mais de cinco objetivos: o foco tende a se diluir.", tab: "objetivos" });
  if (allowed("gut") && plan.problems.some(p => !p.validated)) alerts.push({ level: "info", text: "Há problemas da GUT ainda não validados na sessão.", tab: "gut" });
  const top = rankProblems(plan.problems)[0];
  if (allowed("ishikawa") && top && !plan.ishikawa.some(d => d.problemId === top.id && d.causes.length)) alerts.push({ level: "medio", text: `O problema mais crítico (“${top.title}”) ainda não tem análise de causas.`, tab: "ishikawa" });
  const approved = plan.initiatives.filter(i => i.status === "aprovada");
  const orphan = plan.initiatives.filter(i => i.status !== "descartada" && !i.objectiveId).length;
  if (orphan) alerts.push({ level: "medio", text: `${orphan} iniciativa(s) sem objetivo ligado.`, tab: "iniciativas" });
  const approvedActions = plan.actions.filter(a => approved.some(i => i.id === a.initiativeId));
  const incomplete = approvedActions.filter(a => !a.who || !a.start || !a.end).length;
  if (incomplete) alerts.push({ level: "alto", text: `${incomplete} ação(ões) do 5W2H sem responsável ou prazo.`, tab: "acao" });
  const beyond = actionsBeyondHorizon(plan);
  if (beyond.length) {
    const end = planEndDate(plan.context).split("-").reverse().join("/");
    alerts.push({ level: "medio", text: `${beyond.length} ação(ões) terminam depois do fim do prazo do plano (${end}). Encurte as ações ou contrate um prazo maior.`, tab: "acao" });
  }
  const highRisksNoMitigation = plan.risks.filter(r => riskLevel(r).level === "alto" && !r.mitigation).length;
  if (allowed("riscos") && highRisksNoMitigation) alerts.push({ level: "alto", text: `${highRisksNoMitigation} risco(s) alto(s) sem plano de mitigação.`, tab: "acao" });
  if (allowed("riscos") && approved.length && !plan.risks.length) alerts.push({ level: "medio", text: "Nenhum risco mapeado para as iniciativas aprovadas.", tab: "acao" });
  if (!period && approved.length > 12) alerts.push({ level: "medio", text: "Mais de 12 iniciativas aprovadas: verifique a capacidade da equipe.", tab: "iniciativas" });
  return alerts;
}

export function planSummary(plan: PlanData, today = new Date(), period?: PlanPeriod | null) {
  const risksIncluded = period === undefined || tierAllows(period, "riscos");
  const approved = plan.initiatives.filter(i => i.status === "aprovada");
  const approvedIds = new Set(approved.map(i => i.id));
  const actions = plan.actions.filter(a => approvedIds.has(a.initiativeId));
  const totalCost = actions.reduce((sum, a) => sum + (a.howMuch || 0), 0);
  const withOwner = actions.filter(a => a.who && a.start && a.end).length;
  const in90 = new Date(today.getTime() + 90 * 86400000).toISOString().slice(0, 10);
  const todayKey = today.toISOString().slice(0, 10);
  const next90 = actions.filter(a => a.start && a.start <= in90 && (a.end || a.start) >= todayKey).sort((a, b) => a.start.localeCompare(b.start));
  const highRisks = plan.risks.filter(r => riskLevel(r).level === "alto").length;
  const kpis = plan.objectives.reduce((sum, o) => sum + o.kpis.length, 0);
  const objectives = plan.objectives.map(objective => {
    const inits = approved.filter(i => i.objectiveId === objective.id);
    const acts = actions.filter(a => inits.some(i => i.id === a.initiativeId));
    return { ...objective, initiatives: inits.length, actions: acts.length, cost: acts.reduce((sum, a) => sum + (a.howMuch || 0), 0) };
  });
  const health = planHealth(plan, period);
  const blocking = health.filter(a => a.level === "alto").length;
  // Riscos só contam quando o prazo contratado inclui gestão de riscos.
  const points =
    (plan.objectives.length ? 20 : 0) +
    (plan.objectives.length && plan.objectives.every(o => o.kpis.length) ? 20 : 0) +
    (approved.length ? 20 : 0) +
    (actions.length ? (withOwner / actions.length) * 25 : 0) +
    (risksIncluded && plan.risks.length ? 15 : 0);
  const readiness = Math.max(0, Math.min(100, Math.round((points / (risksIncluded ? 100 : 85)) * 100)));
  return {
    objectives,
    kpis,
    approvedInitiatives: approved.length,
    proposedInitiatives: plan.initiatives.filter(i => i.status === "proposta").length,
    actions: actions.length,
    actionsReady: withOwner,
    totalCost,
    highRisks,
    next90,
    topProblems: rankProblems(plan.problems).slice(0, 3),
    health,
    blocking,
    readiness,
  };
}

export const formatBRL = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
