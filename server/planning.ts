import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { assessmentReviews, planAiRuns, planSources, strategicPlans, type PlanSource, type StrategicPlan } from "../drizzle/schema";
import { INSIGHT_TYPES, PLAN_TIERS, PRODUCT2_NAME, formatBRL, newId, parsePlanData, planDataSchema, quoteAllPeriods, reviewForPrompt, quotePlanPrice, seedPlanFromDiagnostic, type Insight, type PlanData, type PlanPeriod, type SessionQuestion } from "@shared/planning";
import { getAnswers, getAssessmentById, getAssessmentsForUser, getCompanyById, getDb, getUserById } from "./db";
import { appUrl, sendPlanAdjustmentOwnerEmail, sendPlanPaidOwnerEmail } from "./email";
import { recordJourneyEvent } from "./journey";
import { activeCredit, adjustmentAmount, adjustmentKind, adjustmentSummary, creditExpiresAt, fmtDate, parseAdjustment, sessionBookableFrom, type PlanAdjustment } from "@shared/planAdjustment";
import { calculateDiagnostic, type DiagnosticResult } from "./diagnostic";
import { invokeLLM } from "./_core/llm";
import { buildReviewItems } from "@shared/diagnosticReview";
import { setActionStatus } from "@shared/planProgress";
import { parseReportEdits } from "@shared/reportContent";
import { workModeFromSize } from "@shared/diagnostic";

/**
 * Modo teste: enquanto PLANNING_CLIENT_ENABLED não for "true", o Produto 2 fica visível
 * apenas para administradoras (sem cartão na Minha área, sem acesso do cliente e sem publicar).
 */
export function planningClientEnabled() {
  return process.env.PLANNING_CLIENT_ENABLED === "true";
}

async function db() {
  const database = await getDb();
  if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco indisponível." });
  return database;
}

export async function loadDiagnostic(assessmentId: number) {
  const assessment = await getAssessmentById(assessmentId);
  if (!assessment) throw new TRPCError({ code: "NOT_FOUND", message: "Diagnóstico não encontrado." });
  const answers = await getAnswers(assessment.id);
  const answerMap = Object.fromEntries(answers.map(answer => [answer.questionId, answer.value]));
  const result = calculateDiagnostic(answerMap, assessment.version);
  const company = await getCompanyById(assessment.companyId);
  return { assessment, result, company, answers };
}

/** Itens do questionário de validação, a partir do relatório como o cliente o recebeu (com as edições). */
export function reviewItemsFor(diagnostic: Awaited<ReturnType<typeof loadDiagnostic>>) {
  const { assessment, result, company, answers } = diagnostic;
  let moments: string[] = [];
  try { moments = assessment.contextMoments ? JSON.parse(assessment.contextMoments) as string[] : []; } catch { moments = []; }
  return buildReviewItems({
    result, answers: answers.map(a => ({ questionId: a.questionId, value: a.value })), edits: parseReportEdits(assessment.reportEdits), workMode: workModeFromSize(company?.size), version: assessment.version,
    context: { moments: Array.isArray(moments) ? moments.map(String) : [], challenge: assessment.contextChallenge, expectation: assessment.contextExpectation },
  });
}

export function toClientPlan(plan: StrategicPlan) {
  const data = parsePlanData(safeJson(plan.data));
  // O horizonte do plano é sempre o prazo contratado.
  if (plan.period) data.context.horizonMonths = PLAN_TIERS[plan.period].months;
  return { ...plan, data, adjustment: parseAdjustment(plan.adjustment) };
}

function safeJson(value: string) {
  try { return JSON.parse(value); } catch { return {}; }
}

export async function getPlanById(planId: number) {
  const rows = await (await db()).select().from(strategicPlans).where(eq(strategicPlans.id, planId)).limit(1);
  return rows[0];
}

export async function getPlanByAssessment(assessmentId: number) {
  const rows = await (await db()).select().from(strategicPlans).where(eq(strategicPlans.assessmentId, assessmentId)).limit(1);
  return rows[0];
}

export async function listPlans() {
  return (await db()).select({ id: strategicPlans.id, assessmentId: strategicPlans.assessmentId, companyId: strategicPlans.companyId, status: strategicPlans.status, updatedAt: strategicPlans.updatedAt, publishedAt: strategicPlans.publishedAt }).from(strategicPlans).orderBy(desc(strategicPlans.updatedAt));
}

export async function listPublishedPlansForUser(userId: number) {
  return (await db()).select({ id: strategicPlans.id, assessmentId: strategicPlans.assessmentId, publishedAt: strategicPlans.publishedAt, updatedAt: strategicPlans.updatedAt }).from(strategicPlans).where(and(eq(strategicPlans.userId, userId), eq(strategicPlans.status, "published"))).orderBy(desc(strategicPlans.publishedAt));
}

/** Abre o plano do diagnóstico; se não existir, cria a partir do diagnóstico aprovado. */
export async function openOrCreatePlan(assessmentId: number) {
  const existing = await getPlanByAssessment(assessmentId);
  if (existing) return existing;
  const { assessment, result } = await loadDiagnostic(assessmentId);
  if (assessment.status !== "approved") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Aprove o Diagnóstico 360º antes de iniciar o planejamento." });
  const seeded = seedPlanFromDiagnostic(result, { challenge: assessment.contextChallenge, expectation: assessment.contextExpectation, moments: assessment.contextMoments });
  await (await db()).insert(strategicPlans).values({ assessmentId, companyId: assessment.companyId, userId: assessment.userId, data: JSON.stringify(seeded) });
  const created = await getPlanByAssessment(assessmentId);
  if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Não foi possível criar o planejamento." });
  return created;
}

export async function savePlanData(planId: number, data: PlanData, baseRevision: number, period?: PlanPeriod | null) {
  const validated = planDataSchema.parse(data);
  if (period) validated.context.horizonMonths = PLAN_TIERS[period].months;
  const database = await db();
  const [result] = await database.update(strategicPlans)
    .set({ data: JSON.stringify(validated), revision: sql`${strategicPlans.revision} + 1` })
    .where(and(eq(strategicPlans.id, planId), eq(strategicPlans.revision, baseRevision)));
  const affected = (result as { affectedRows?: number }).affectedRows ?? 0;
  if (!affected) throw new TRPCError({ code: "CONFLICT", message: "O planejamento foi alterado em outra aba. Recarregue a página para não sobrescrever as mudanças." });
  return { revision: baseRevision + 1 };
}

/** Hoje no horário de Brasília (AAAA-MM-DD). */
export const brasiliaToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/**
 * Marca a situação de uma etapa sem mexer no resto do plano (usado pelo cliente no painel
 * e pela consultora no cronograma). Relê o plano e grava com controle de revisão, tentando
 * de novo se outra gravação acontecer no meio.
 */
export async function updateActionStatus(planId: number, actionId: string, status: "nao_iniciada" | "em_andamento" | "concluida" | "bloqueada") {
  const database = await db();
  for (let attempt = 0; attempt < 3; attempt++) {
    const plan = await getPlanById(planId);
    if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
    const data = parsePlanData(safeJson(plan.data));
    const action = data.actions.find(a => a.id === actionId);
    const approved = action && data.initiatives.some(i => i.id === action.initiativeId && i.status === "aprovada");
    if (!action || !approved) throw new TRPCError({ code: "NOT_FOUND", message: "Etapa não encontrada." });
    const next = setActionStatus(data, actionId, status, brasiliaToday());
    const [result] = await database.update(strategicPlans)
      .set({ data: JSON.stringify(planDataSchema.parse(next)), revision: sql`${strategicPlans.revision} + 1` })
      .where(and(eq(strategicPlans.id, planId), eq(strategicPlans.revision, plan.revision)));
    if (((result as { affectedRows?: number }).affectedRows ?? 0) > 0) return { revision: plan.revision + 1, action: next.actions.find(a => a.id === actionId)! };
  }
  throw new TRPCError({ code: "CONFLICT", message: "O plano está sendo atualizado agora. Tente de novo em instantes." });
}

export async function setPlanStatus(planId: number, status: "draft" | "published") {
  await (await db()).update(strategicPlans).set({ status, publishedAt: status === "published" ? new Date() : null }).where(eq(strategicPlans.id, planId));
}

/* Materiais da sessão ---------------------------------------------- */

export async function listSources(planId: number) {
  return (await db()).select().from(planSources).where(eq(planSources.planId, planId)).orderBy(desc(planSources.createdAt));
}

export async function addSource(planId: number, input: { kind: PlanSource["kind"]; title: string; content: string }) {
  await (await db()).insert(planSources).values({ planId, kind: input.kind, title: input.title, content: input.content });
}

export async function deleteSource(planId: number, sourceId: number) {
  await (await db()).delete(planSources).where(and(eq(planSources.id, sourceId), eq(planSources.planId, planId)));
}

export async function aiUsage(planId: number) {
  const rows = await (await db()).select().from(planAiRuns).where(eq(planAiRuns.planId, planId)).orderBy(desc(planAiRuns.createdAt));
  return {
    runs: rows.length,
    promptTokens: rows.reduce((sum, row) => sum + row.promptTokens, 0),
    completionTokens: rows.reduce((sum, row) => sum + row.completionTokens, 0),
    failures: rows.filter(row => !row.ok).length,
    last: rows.slice(0, 10),
  };
}

/** Remove marcas de tempo e numeração de legendas (.vtt/.srt) para economizar tokens. */
export function cleanTranscript(text: string) {
  return text
    .replace(/^WEBVTT.*$/gm, "")
    .replace(/^\d+\s*$/gm, "")
    .replace(/^\d{1,2}:\d{2}(:\d{2})?([.,]\d{1,3})?\s*-->\s*\d{1,2}:\d{2}(:\d{2})?([.,]\d{1,3})?.*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/* IA ---------------------------------------------------------------- */

const MAX_SOURCE_CHARS = 90_000;

function diagnosticBrief(result: DiagnosticResult, company: { name: string; sector: string; size: string } | undefined) {
  const dims = result.dimensions.map(d => `- ${d.title}: ${d.score ?? "sem dados"}/100`).join("\n");
  const priorities = result.priorities.map(p => `- ${p.title} (${p.score})`).join("\n");
  return `Empresa: ${company?.name ?? "—"} · Setor: ${company?.sector ?? "—"} · Porte: ${company?.size ?? "—"}\nNota geral do diagnóstico: ${result.overallScore ?? "insuficiente"} · Confiança: ${result.confidenceLabel}\nNotas por dimensão:\n${dims}\nPrioridades do diagnóstico:\n${priorities}\nLacunas: ${result.gaps.join(" ") || "nenhuma"}`;
}

function planBrief(plan: PlanData) {
  const objectives = plan.objectives.map(o => `- ${o.title}`).join("\n") || "(ainda não definidos)";
  const answered = plan.questions.filter(q => q.answer).map(q => `P: ${q.text}\nR: ${q.answer}`).join("\n\n");
  const review = reviewForPrompt(plan);
  return `Objetivos estratégicos atuais:\n${objectives}\n\nRespostas já registradas na sessão:\n${answered || "(nenhuma)"}${review ? `\n\n${review}` : ""}`;
}

const SYSTEM_PROMPT = `Você apoia uma consultora de planejamento estratégico e marketing no Brasil (método ${PRODUCT2_NAME}).
Regras:
- Trabalhe apenas com o que está nos materiais e no diagnóstico. Não invente números, clientes, concorrentes ou fatos.
- Diferencie o que foi dito (fato declarado) do que é interpretação. Toda interpretação deve citar o trecho que a sustenta em "evidence".
- Procure o que está "escondido" na fala: necessidades reais por trás das dores, contradições com o diagnóstico, restrições não ditas, decisões já tomadas.
- Escreva em português do Brasil, frases curtas e objetivas, sem jargão.`;

async function runLLM(planId: number, task: string, userPrompt: string, schema: Record<string, unknown>, maxTokens = 6000) {
  try {
    const response = await invokeLLM({
      messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: userPrompt }],
      maxTokens,
      responseFormat: { type: "json_schema", json_schema: { name: task, schema, strict: true } },
    });
    const content = response.choices[0]?.message.content;
    const text = typeof content === "string" ? content : (content ?? []).map(part => (part.type === "text" ? part.text : "")).join("");
    await (await db()).insert(planAiRuns).values({ planId, task, model: response.model?.slice(0, 120) ?? null, promptTokens: response.usage?.prompt_tokens ?? 0, completionTokens: response.usage?.completion_tokens ?? 0, ok: true });
    return JSON.parse(text.replace(/^```(json)?|```$/g, "").trim()) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    try { await (await db()).insert(planAiRuns).values({ planId, task, ok: false, error: message.slice(0, 2000) }); } catch { /* registro opcional */ }
    if (/API_KEY|not configured/i.test(message)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "A IA não está configurada neste ambiente." });
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "A IA não conseguiu processar agora. Tente novamente em instantes." });
  }
}

const insightJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "insights", "questions"],
  properties: {
    summary: { type: "string", description: "Resumo em até 6 frases do que a sessão revelou, incluindo a necessidade real do negócio." },
    insights: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "text", "evidence"],
        properties: {
          type: { type: "string", enum: [...INSIGHT_TYPES] },
          text: { type: "string", description: "Insight em uma frase, pronto para entrar na matriz." },
          evidence: { type: "string", description: "Trecho literal curto do material que sustenta o insight." },
        },
      },
    },
    questions: {
      type: "array",
      description: "Próximas perguntas para extrair o que falta, alinhadas aos objetivos.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "purpose"],
        properties: { text: { type: "string" }, purpose: { type: "string", description: "Qual decisão do plano essa resposta destrava." } },
      },
    },
  },
} as const;

type InsightResponse = { summary: string; insights: Array<{ type: string; text: string; evidence: string }>; questions: Array<{ text: string; purpose: string }> };

/** Organiza materiais soltos da sessão de clareza em insights revisáveis e próximas perguntas. */
export async function organizeSources(planId: number, sourceIds: number[]) {
  const plan = await getPlanById(planId);
  if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
  const all = await listSources(planId);
  const selected = all.filter(source => sourceIds.includes(source.id));
  if (!selected.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione ao menos um material." });
  const { result, company } = await loadDiagnostic(plan.assessmentId);
  const data = parsePlanData(safeJson(plan.data));

  let budget = MAX_SOURCE_CHARS;
  let truncated = false;
  const materials = selected.map(source => {
    const body = source.kind === "transcript" ? cleanTranscript(source.content) : source.content;
    const slice = body.slice(0, Math.max(0, budget));
    if (slice.length < body.length) truncated = true;
    budget -= slice.length;
    return `### [${source.id}] ${source.title} (${source.kind === "transcript" ? "transcrição" : source.kind === "note" ? "anotação" : "documento"})\n${slice}`;
  }).join("\n\n");

  const prompt = `DIAGNÓSTICO 360º (já validado):\n${diagnosticBrief(result, company)}\n\n${planBrief(data)}\n\nMATERIAIS DA SESSÃO DE CLAREZA:\n${materials}\n\nTarefa:\n1. Extraia de 8 a 25 insights classificados por tipo. Use "contradicao" quando a fala contrariar o diagnóstico, "necessidade_oculta" para a necessidade real por trás de uma dor, "oferta" para produtos/serviços citados — nesse caso "text" deve ser só o nome curto do produto ou serviço (até 6 palavras, ex.: "Plano mensal de acompanhamento") e os números ditos (receita, crescimento, participação) vão em "evidence", "cliente" para segmentos de clientes, "problema" e "causa" para alimentar GUT e Ishikawa.\n2. Proponha de 3 a 8 perguntas para a próxima conversa, focadas no que ainda impede definir objetivos, metas, prioridades ou responsáveis.`;

  const response = await runLLM(planId, "organizar_sessao", prompt, insightJsonSchema) as InsightResponse;
  const sourceId = selected.length === 1 ? selected[0].id : undefined;
  // Tipos vindos com acento, maiúscula ou espaço ("Contradição", "necessidade oculta") são aceitos em vez de descartados.
  const normalizeType = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  const insights: Insight[] = (Array.isArray(response?.insights) ? response.insights : [])
    .map(item => ({ ...item, type: normalizeType(item?.type) }))
    .filter(item => (INSIGHT_TYPES as readonly string[]).includes(item.type) && typeof item.text === "string" && item.text.trim())
    .slice(0, 40)
    .map(item => ({ id: newId(), type: item.type as Insight["type"], text: item.text.slice(0, 4000), evidence: (item.evidence ?? "").slice(0, 4000), sourceId, status: "pendente" as const }));
  const questions: SessionQuestion[] = (Array.isArray(response?.questions) ? response.questions : []).filter(item => typeof item?.text === "string" && item.text.trim()).slice(0, 10).map(item => ({ id: newId(), text: item.text.slice(0, 4000), purpose: (item.purpose ?? "").slice(0, 300), linkedTo: "ia", status: "pendente" as const, answer: "", fromAI: true }));

  // Resposta vazia não pode passar como sucesso: os materiais continuam como não processados e a tela mostra o erro com a opção de tentar de novo.
  if (!insights.length && !questions.length) {
    console.warn(`[Planejamento] organizar_sessao do plano ${planId} voltou sem insights nem perguntas.`);
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "A IA não devolveu insights desta vez. Nada foi alterado no planejamento. Clique em “Organizar com IA” de novo; se repetir, selecione menos materiais por vez." });
  }

  const database = await db();
  for (const source of selected) await database.update(planSources).set({ processedAt: new Date() }).where(eq(planSources.id, source.id));
  return { summary: (response.summary ?? "").slice(0, 4000), insights, questions, truncated };
}

const questionsJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: { questions: insightJsonSchema.properties.questions },
} as const;

/** Roteiro da sessão de clareza com base no diagnóstico e no que já foi respondido. */
export async function suggestQuestions(planId: number) {
  const plan = await getPlanById(planId);
  if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
  const { assessment, result, company } = await loadDiagnostic(plan.assessmentId);
  const data = parsePlanData(safeJson(plan.data));
  const prompt = `DIAGNÓSTICO 360º:\n${diagnosticBrief(result, company)}\nDesafio declarado: ${assessment.contextChallenge ?? "—"}\nExpectativa: ${assessment.contextExpectation ?? "—"}\n\n${planBrief(data)}\n\nPerguntas já no roteiro:\n${data.questions.map(q => `- ${q.text}`).join("\n") || "(nenhuma)"}\n\nTarefa: proponha de 5 a 10 perguntas novas, abertas e práticas, para a sessão de clareza com o(a) gestor(a). Elas devem revelar a necessidade real do negócio e gerar dados específicos para objetivos, metas, matriz BCG (produtos, receita, crescimento), RFM (clientes) e causas dos problemas prioritários. Não repita perguntas existentes.`;
  const response = await runLLM(planId, "roteiro_sessao", prompt, questionsJsonSchema, 3000) as { questions: Array<{ text: string; purpose: string }> };
  return (response.questions ?? []).slice(0, 12).map(item => ({ id: newId(), text: item.text.slice(0, 4000), purpose: (item.purpose ?? "").slice(0, 300), linkedTo: "ia", status: "pendente" as const, answer: "", fromAI: true }));
}

/** Rascunho do resumo executivo do relatório, a partir apenas dos dados do plano. */
export async function draftExecutiveSummary(planId: number) {
  const plan = await getPlanById(planId);
  if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
  const { result, company } = await loadDiagnostic(plan.assessmentId);
  const data = parsePlanData(safeJson(plan.data));
  const approved = data.initiatives.filter(i => i.status === "aprovada");
  const brief = {
    contexto: data.context,
    objetivos: data.objectives.map(o => ({ titulo: o.title, indicadores: o.kpis.map(k => `${k.name}: de ${k.baseline || "?"} para ${k.target || "?"} até ${k.deadline || "?"}`) })),
    problemas: data.problems.map(p => ({ titulo: p.title, gut: p.g * p.u * p.t })),
    swot: data.swot.map(s => `${s.quadrant}: ${s.text}`),
    iniciativasAprovadas: approved.map(i => i.title),
    riscos: data.risks.map(r => r.text),
    validacaoDoDiagnostico: reviewForPrompt(data, 15),
  };
  const prompt = `DIAGNÓSTICO:\n${diagnosticBrief(result, company)}\n\nPLANO (JSON):\n${JSON.stringify(brief).slice(0, 40000)}\n\nEscreva o resumo executivo do relatório estratégico em 3 parágrafos curtos para o CEO: (1) onde a empresa está e o que a sessão revelou; (2) as escolhas estratégicas e por quê; (3) o que acontece nos próximos 90 dias e como o resultado será acompanhado. Não prometa resultado. Use somente os dados fornecidos.`;
  const response = await runLLM(planId, "resumo_executivo", prompt, { type: "object", additionalProperties: false, required: ["text"], properties: { text: { type: "string" } } }, 1800) as { text: string };
  return (response.text ?? "").slice(0, 8000);
}

/* Contratação: sessão de clareza → prazo → pagamento → liberação ----- */

/** Diagnóstico de teste ou feito por conta administradora: pode ser liberado sem pagamento. */
export async function isTestPlan(plan: StrategicPlan) {
  const assessment = await getAssessmentById(plan.assessmentId);
  if (assessment?.isTest) return true;
  const owner = await getUserById(plan.userId);
  return owner?.role === "admin";
}

/** Pagamento do prazo contratado (o teste da administradora conta como pago). */
export const isPaid = (plan: Pick<StrategicPlan, "paymentStatus">) => plan.paymentStatus === "paid";

/** Primeiro dia em que a sessão pode acontecer; planos de teste não esperam. */
export async function bookableFrom(plan: StrategicPlan) {
  if (!plan.paidAt) return null;
  if (await isTestPlan(plan)) return null;
  return sessionBookableFrom(plan.paidAt);
}

/**
 * Grava o ajuste só se ele não mudou desde a leitura (webhook e volta do cliente podem chegar juntos):
 * evita somar o mesmo pagamento duas vezes ou registrar duas respostas.
 */
async function setAdjustment(plan: StrategicPlan, adjustment: PlanAdjustment | null, extra: Partial<Pick<StrategicPlan, "stage" | "period" | "priceInCents">> = {}) {
  const [result] = await (await db()).update(strategicPlans).set({ adjustment: adjustment ? JSON.stringify(adjustment) : null, ...extra })
    .where(and(eq(strategicPlans.id, plan.id), plan.adjustment === null ? sql`${strategicPlans.adjustment} is null` : eq(strategicPlans.adjustment, plan.adjustment)));
  const changed = ((result as { affectedRows?: number }).affectedRows ?? 0) > 0;
  if (!changed) throw new TRPCError({ code: "CONFLICT", message: "Este ajuste de prazo acabou de ser atualizado. Recarregue a página." });
}

async function notifyAdjustment(plan: StrategicPlan, title: string, adjustment: PlanAdjustment) {
  const company = await getCompanyById(plan.companyId);
  await sendPlanAdjustmentOwnerEmail({ planId: plan.id, companyName: company?.name, title, summary: adjustmentSummary(adjustment), baseUrl: appUrl() }).catch(error => console.error("[Planejamento] Falha ao avisar ajuste", error));
}

export type SessionDecision = { kind: "manter" } | { kind: "ajustar"; to: PlanPeriod; note: string };

/**
 * Conclui a sessão de clareza (o plano já foi pago): diagnóstico validado, objetivos alinhados,
 * registro da conversa e a decisão sobre o prazo. Manter libera o plano; ajustar envia a
 * sugestão ao cliente e o plano fica aguardando a resposta dele.
 */
export async function concludeSession(planId: number, decision: SessionDecision) {
  const plan = await getPlanById(planId);
  if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
  if (plan.stage !== "sessao") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "A sessão de clareza já foi concluída." });
  if (!isPaid(plan) || !plan.period) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "A sessão de clareza acontece depois da contratação: o pagamento deste planejamento ainda não foi confirmado." });
  const data = parsePlanData(safeJson(plan.data));
  const sources = await listSources(planId);
  const missing: string[] = [];
  if (!data.context.diagnosticValidated) missing.push("marque o diagnóstico como validado com o cliente");
  if (!data.objectives.length) missing.push("alinhe ao menos um objetivo");
  if (!sources.length && !data.questions.some(q => q.answer.trim()) && !Object.keys(data.diagnosticReview.entries).length) missing.push("registre a conversa (transcrição, anotação, respostas do roteiro ou validação do diagnóstico)");
  if (missing.length) throw new TRPCError({ code: "PRECONDITION_FAILED", message: `Para concluir a sessão: ${missing.join("; ")}.` });
  const now = new Date();
  if (decision.kind === "manter" || decision.to === plan.period) {
    await (await db()).update(strategicPlans).set({ stage: "liberado", sessionValidatedAt: now, adjustment: null }).where(eq(strategicPlans.id, planId));
    return { adjustment: null };
  }
  const target = await planQuote(plan, decision.to, plan.paidAt ?? now);
  const paid = plan.priceInCents ?? 0;
  const kind = adjustmentKind(plan.period, decision.to);
  const adjustment: PlanAdjustment = {
    kind, from: plan.period, to: decision.to,
    amountInCents: adjustmentAmount(paid, target.priceInCents, kind), note: decision.note.trim(), status: "proposta",
    proposedAt: now.toISOString(), decidedAt: null, paymentId: null, creditExpiresAt: null, refundedAt: null, decidedBy: null,
  };
  if (adjustment.kind === "upgrade" && adjustment.amountInCents === 0) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "O valor pago já cobre este prazo: não há diferença a cobrar." });
  await (await db()).update(strategicPlans).set({ stage: "contratacao", sessionValidatedAt: now, adjustment: JSON.stringify(adjustment) }).where(eq(strategicPlans.id, planId));
  return { adjustment };
}

/** Volta para a sessão: plano antigo ainda sem pagamento, ou sugestão de ajuste que o cliente ainda não respondeu. */
export async function reopenSession(planId: number) {
  const plan = await getPlanById(planId);
  if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
  if (!isPaid(plan)) {
    await (await db()).update(strategicPlans).set({ stage: "sessao", period: null, priceInCents: null, sessionValidatedAt: null }).where(eq(strategicPlans.id, planId));
    return;
  }
  const adjustment = parseAdjustment(plan.adjustment);
  if (plan.stage !== "contratacao" || adjustment?.status !== "proposta") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "A sessão só pode ser reaberta enquanto a sugestão de prazo aguarda o cliente." });
  await (await db()).update(strategicPlans).set({ stage: "sessao", sessionValidatedAt: null, adjustment: null }).where(eq(strategicPlans.id, planId));
}

/** Registra o pagamento uma única vez. Fluxo atual: segue para a sessão; plano antigo (sessão já feita): libera. */
export async function markPlanPaid(planId: number, period: PlanPeriod, paymentId: string, amountInCents?: number) {
  const tier = PLAN_TIERS[period];
  const database = await db();
  const before = await getPlanById(planId);
  const stage = before?.stage === "contratacao" ? "liberado" : before?.stage ?? "sessao";
  const paidAt = new Date();
  const [result] = await database.update(strategicPlans)
    .set({ period, priceInCents: amountInCents ?? tier.priceInCents, paymentStatus: "paid", paymentId: paymentId.slice(0, 80), paidAt, stage })
    .where(and(eq(strategicPlans.id, planId), ne(strategicPlans.paymentStatus, "paid")));
  const first = ((result as { affectedRows?: number }).affectedRows ?? 0) > 0;
  if (first && before && !paymentId.startsWith("teste")) await recordJourneyEvent(before.userId, "planejamento_pago", { assessmentId: before.assessmentId, planId, source: period });
  if (first && !paymentId.startsWith("teste")) {
    const plan = await getPlanById(planId);
    const company = plan ? await getCompanyById(plan.companyId) : undefined;
    const next = stage === "sessao" ? `O cliente pode agendar a sessão de clareza a partir de ${fmtDate(sessionBookableFrom(paidAt))} (fim do prazo de 7 dias de arrependimento).` : "A sessão já tinha sido feita: o planejamento está liberado para você construir.";
    await sendPlanPaidOwnerEmail({ planId, companyName: company?.name, periodLabel: tier.label, priceLabel: formatBRL((amountInCents ?? tier.priceInCents) / 100), paymentId, baseUrl: appUrl(), next });
  }
  return first;
}

/** Upgrade pago: troca o prazo, soma o valor e libera o plano. Só vale para a sugestão em aberto e para o prazo sugerido. */
export async function markAdjustmentPaid(planId: number, period: PlanPeriod, paymentId: string, paidCents: number) {
  const plan = await getPlanById(planId);
  const adjustment = plan ? parseAdjustment(plan.adjustment) : null;
  if (!plan || !adjustment || adjustment.kind !== "upgrade" || adjustment.to !== period) return false;
  if (adjustment.status === "paga") return adjustment.paymentId === paymentId;
  if (adjustment.status !== "proposta") return false;
  const updated: PlanAdjustment = { ...adjustment, status: "paga", paymentId: paymentId.slice(0, 80), decidedAt: new Date().toISOString(), decidedBy: "cliente" };
  try {
    await setAdjustment(plan, updated, { stage: "liberado", period, priceInCents: (plan.priceInCents ?? 0) + paidCents });
  } catch {
    const current = await getPlanById(planId);
    return parseAdjustment(current?.adjustment)?.paymentId === updated.paymentId;
  }
  if (!paymentId.startsWith("teste")) await notifyAdjustment(plan, `Upgrade pago · ${PLAN_TIERS[period].label}`, updated);
  return true;
}

export type AdjustmentChoice = "manter" | "credito" | "devolucao";

/** Resposta do cliente à sugestão de prazo, registrada pela consultora (o ajuste é exclusivo do painel admin). */
export async function respondAdjustment(planId: number, choice: AdjustmentChoice, by: "cliente" | "consultora") {
  const plan = await getPlanById(planId);
  const adjustment = plan ? parseAdjustment(plan.adjustment) : null;
  if (!plan || !adjustment || plan.stage !== "contratacao" || adjustment.status !== "proposta") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Não há sugestão de prazo aguardando resposta." });
  if (choice !== "manter" && adjustment.kind !== "downgrade") throw new TRPCError({ code: "BAD_REQUEST", message: "O upgrade é confirmado pelo pagamento da diferença." });
  const now = new Date();
  const base = { ...adjustment, decidedAt: now.toISOString(), decidedBy: by };
  if (choice === "manter") {
    const updated: PlanAdjustment = { ...base, status: "recusada" };
    await setAdjustment(plan, updated, { stage: "liberado" });
    return updated;
  }
  const updated: PlanAdjustment = choice === "credito"
    ? { ...base, status: "credito", creditExpiresAt: creditExpiresAt(now).toISOString() }
    : { ...base, status: "devolucao_pendente" };
  await setAdjustment(plan, updated, { stage: "liberado", period: adjustment.to, priceInCents: Math.max(0, (plan.priceInCents ?? 0) - adjustment.amountInCents) });
  return updated;
}

/** Consultora: cancela a sugestão em aberto (o plano segue no prazo contratado) ou marca a devolução como feita. */
export async function settleAdjustment(planId: number, action: "cancelar" | "devolvido") {
  const plan = await getPlanById(planId);
  const adjustment = plan ? parseAdjustment(plan.adjustment) : null;
  if (!plan || !adjustment) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Não há ajuste de prazo neste planejamento." });
  if (action === "cancelar") {
    if (adjustment.status !== "proposta") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "A sugestão já foi respondida." });
    await setAdjustment(plan, { ...adjustment, status: "cancelada", decidedAt: new Date().toISOString(), decidedBy: "consultora" }, { stage: "liberado" });
    return;
  }
  if (adjustment.status !== "devolucao_pendente") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Não há devolução pendente." });
  await setAdjustment(plan, { ...adjustment, status: "devolvida", refundedAt: new Date().toISOString() });
}

/** Valor do upgrade em aberto, para o checkout da diferença. */
export function openUpgrade(plan: StrategicPlan) {
  const adjustment = parseAdjustment(plan.adjustment);
  if (plan.stage !== "contratacao" || !adjustment || adjustment.kind !== "upgrade" || adjustment.status !== "proposta") return null;
  return adjustment;
}

/* Preço ------------------------------------------------------------- */

/** Quando o diagnóstico foi liberado ao cliente: a primeira aprovação registrada. */
export async function diagnosticReleasedAt(assessmentId: number) {
  const [row] = await (await db()).select({ createdAt: assessmentReviews.createdAt }).from(assessmentReviews)
    .where(and(eq(assessmentReviews.assessmentId, assessmentId), eq(assessmentReviews.status, "approved")))
    .orderBy(asc(assessmentReviews.createdAt)).limit(1);
  return row?.createdAt ?? null;
}

/** Preço dos três prazos para este planejamento agora (lançamento ou desconto de quem fez o diagnóstico). */
export async function planQuotes(plan: Pick<StrategicPlan, "assessmentId">, now = new Date()) {
  return quoteAllPeriods({ now, diagnosticReleasedAt: await diagnosticReleasedAt(plan.assessmentId) });
}

export async function planQuote(plan: Pick<StrategicPlan, "assessmentId">, period: PlanPeriod, now = new Date()) {
  return quotePlanPrice(period, { now, diagnosticReleasedAt: await diagnosticReleasedAt(plan.assessmentId) });
}

/* Agendamento da sessão de clareza ---------------------------------- */

const BOOKING_HOSTS = new Set(["calendar.app.google", "calendar.google.com", "calendly.com", "www.calendly.com"]);

/** Link da página de agendamento do Google Agenda (secret CLARITY_BOOKING_URL). */
export function clarityBookingUrl() {
  const raw = process.env.CLARITY_BOOKING_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && BOOKING_HOSTS.has(url.hostname) ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Cliente informa a data escolhida na agenda (só depois de pagar e a partir do 8º dia). */
export async function recordBooking(plan: StrategicPlan, scheduledFor: Date) {
  if (plan.stage !== "sessao") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "A sessão de clareza deste planejamento já foi concluída." });
  if (!isPaid(plan)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "A sessão de clareza é agendada depois da contratação do planejamento." });
  const from = await bookableFrom(plan);
  if (from && scheduledFor.getTime() < from.getTime()) throw new TRPCError({ code: "BAD_REQUEST", message: `A sessão pode ser marcada a partir de ${fmtDate(from)}. Escolha uma data a partir desse dia.` });
  await (await db()).update(strategicPlans).set({ sessionScheduledFor: scheduledFor, sessionBookedAt: new Date() }).where(eq(strategicPlans.id, plan.id));
  return plan.id;
}

export async function recordTermsAccepted(planId: number) {
  await (await db()).update(strategicPlans).set({ termsAcceptedAt: new Date() }).where(eq(strategicPlans.id, planId));
}

/**
 * Onde o cliente está na jornada do planejamento (Minha área):
 * contratar → agendar a sessão → responder ao ajuste de prazo → plano em construção.
 * Plano publicado não aparece aqui (vai para o cartão "Seu plano estratégico está disponível").
 */
export async function clientJourney(userId: number, now = new Date()) {
  const assessment = (await getAssessmentsForUser(userId)).filter(item => item.status === "approved").sort((a, b) => b.id - a.id)[0];
  if (!assessment) return null;
  const plan = await getPlanByAssessment(assessment.id);
  const adjustment = plan ? parseAdjustment(plan.adjustment) : null;
  const credit = activeCredit(adjustment, now);
  if (!plan || !isPaid(plan)) {
    const objectives = plan ? parsePlanData(safeJson(plan.data)).objectives.map(o => o.title) : [];
    return { step: "contratar" as const, assessmentId: assessment.id, planId: plan?.id ?? null, quotes: await quoteAllPeriods({ now, diagnosticReleasedAt: await diagnosticReleasedAt(assessment.id) }), objectives: plan?.stage === "contratacao" ? objectives : [], credit };
  }
  const base = { assessmentId: assessment.id, planId: plan.id, period: plan.period, paidAt: plan.paidAt, credit };
  if (plan.stage === "sessao") {
    const from = await bookableFrom(plan);
    return { ...base, step: "agendar" as const, url: clarityBookingUrl(), bookableFrom: from, canBook: !from || now.getTime() >= from.getTime(), scheduledFor: plan.sessionScheduledFor };
  }
  // Ajuste de prazo é tratado só pela consultora: para o cliente, depois da sessão o plano está em construção.
  if (plan.status === "published") return credit ? { ...base, step: "publicado" as const } : null;
  return { ...base, step: "construcao" as const, sessionDoneAt: plan.sessionValidatedAt };
}
