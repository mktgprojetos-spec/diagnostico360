/**
 * Questionário de validação do Diagnóstico 360º na sessão de clareza.
 *
 * Cada relatório passa pela revisão da especialista antes de ser liberado, então cada cliente
 * recebe recomendações individuais. O questionário repete o relatório exatamente como foi
 * entregue — com todas as edições da revisão — na ordem em que o cliente o lê:
 * visão geral (perfil, contexto, padrão central e observações da especialista), cada dimensão
 * (leitura e nota, pontos de atenção, primeiro passo, próximo passo da prioridade, ações e sinal
 * de avanço), perguntas estratégicas e lacunas. Na reunião, a consultora marca o que confere e
 * o que já foi feito e complementa com observações. As respostas ficam em PlanData.diagnosticReview.
 */
import { getDiagnosticDimensions, questionText, type WorkMode } from "./diagnostic";
import { getCentralPattern, getPriorityMeta, getProfile } from "./profiles";
import { DEFAULT_STRATEGIC_QUESTIONS, bandFor, contentFor, type ReportEdits } from "./reportContent";

export const REVIEW_KINDS = ["leitura", "contexto", "especialista", "ponto", "passo", "acao", "sinal", "pergunta", "lacuna"] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];

/** Itens que descrevem a realidade (o cliente confirma) e itens que recomendam (o cliente efetivou ou não). */
export const REVIEW_FINDING_KINDS: readonly ReviewKind[] = ["contexto", "leitura", "especialista", "ponto"];
export const REVIEW_SUGGESTION_KINDS: readonly ReviewKind[] = ["passo", "acao"];

export const REVIEW_KIND_INFO: Record<ReviewKind, { group: string; check: string; question: string; notePlaceholder: string }> = {
  contexto: { group: "Contexto informado", check: "Continua igual", question: "O momento, o desafio e a expectativa informados continuam os mesmos?", notePlaceholder: "O que mudou desde o diagnóstico" },
  leitura: { group: "Leitura do relatório", check: "Confere", question: "A leitura e a nota descrevem a realidade do negócio?", notePlaceholder: "O que complementa ou corrige esta leitura" },
  especialista: { group: "Observações da especialista", check: "Validado", question: "A leitura personalizada se confirma? O que ela recomendou foi colocado em prática?", notePlaceholder: "O que se confirmou, o que foi feito e o que mudou" },
  ponto: { group: "Pontos de atenção", check: "Confere", question: "O ponto apontado nas respostas se confirma?", notePlaceholder: "O que complementa ou corrige este ponto" },
  passo: { group: "Por onde começar", check: "Efetivado", question: "O passo recomendado já foi feito?", notePlaceholder: "O que foi feito, em parte ou de outro jeito, e o resultado" },
  acao: { group: "Ações recomendadas", check: "Efetivado", question: "A ação recomendada já foi feita?", notePlaceholder: "O que foi feito, em parte ou de outro jeito, e o resultado" },
  sinal: { group: "Como saber que avançou", check: "Já se vê", question: "O sinal de avanço já aparece no dia a dia?", notePlaceholder: "O que já se vê e em que número ou situação" },
  pergunta: { group: "Perguntas estratégicas", check: "Discutida", question: "A pergunta foi discutida na sessão?", notePlaceholder: "Resposta do cliente" },
  lacuna: { group: "Lacunas de informação", check: "Esclarecida", question: "A informação que faltou no questionário foi esclarecida?", notePlaceholder: "A informação levantada na sessão" },
};

export type ReviewItem = {
  key: string;
  /** Dimensão do diagnóstico ou um dos blocos gerais: "geral", "perguntas", "lacunas". */
  dimensionId: string;
  dimensionTitle: string;
  kind: ReviewKind;
  text: string;
  score: number | null;
  /** Posição da dimensão entre as prioridades do relatório (1, 2, 3), ou null. */
  priorityRank: number | null;
};

type DiagnosticLike = {
  overallScore: number | null;
  dimensions: Array<{ id: string; title: string; score: number | null; label: string }>;
  priorities: Array<{ dimensionId: string; score: number }>;
  gaps: string[];
};

const toLines = (text: string) => text.split("\n").map(line => line.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
const paragraphs = (text: string) => text.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
const isUnset = (text: string) => !text.trim() || text.trim() === "Não informado.";

/** Chave estável a partir do texto: se a especialista reescrever um item, ele vira um item novo. */
function textKey(text: string) {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

/** Itens do questionário, na ordem do relatório entregue ao cliente (com as edições da revisão). */
export function buildReviewItems(input: {
  result: DiagnosticLike;
  answers: Array<{ questionId: string; value: number | null }>;
  edits: ReportEdits;
  workMode: WorkMode;
  version?: string;
  context?: { moments?: string[]; challenge?: string | null; expectation?: string | null };
}): ReviewItem[] {
  const { result, answers, edits, workMode, version } = input;
  // Textos avulsos editados na revisão (perfil, contexto, prioridades, pontos de atenção).
  // Lido de forma tolerante: nem toda versão do tipo ReportEdits declara o campo.
  const texts: Record<string, string> = (edits as { texts?: Record<string, string> }).texts ?? {};
  const definition = getDiagnosticDimensions(version);
  // Mesma numeração do relatório: todas as prioridades recebem o selo "Prioridade N";
  // as três primeiras aparecem no bloco "Por onde começar", com impacto, urgência e próximo passo.
  const rank = new Map(result.priorities.map((priority, index) => [priority.dimensionId, index + 1]));
  const items: ReviewItem[] = [];
  const add = (group: { id: string; title: string; score?: number | null; rank?: number | null }, kind: ReviewKind, text: string, key: string) => {
    const clean = text.trim();
    if (clean) items.push({ dimensionId: group.id, dimensionTitle: group.title, score: group.score ?? null, priorityRank: group.rank ?? null, kind, text: clean, key: `${group.id}:${key}` });
  };

  /* Visão geral -------------------------------------------------- */
  const general = { id: "geral", title: "Visão geral do relatório" };
  const profile = getProfile(result.overallScore, result.dimensions);
  const index = result.overallScore === null ? "Índice geral sem nota." : `Índice geral ${result.overallScore}/100.`;
  add(general, "leitura", `${index} Perfil “${texts.profileName ?? profile.name}”: ${texts.profileSummary ?? profile.summary}`, "perfil");
  const moments = texts.contextMoments ?? (input.context?.moments?.length ? input.context.moments.join("\n") : "");
  if (!isUnset(moments)) add(general, "contexto", `Momento atual: ${toLines(moments).join("; ")}`, "momento");
  const challenge = texts.contextChallenge ?? input.context?.challenge ?? "";
  if (!isUnset(challenge)) add(general, "contexto", `Desafio declarado: ${challenge}`, "desafio");
  const expectation = texts.contextExpectation ?? input.context?.expectation ?? "";
  if (!isUnset(expectation)) add(general, "contexto", `Expectativa: ${expectation}`, "expectativa");
  add(general, "leitura", `Padrão central: ${edits.centralPattern || getCentralPattern(result.dimensions, result.priorities)}`, "padrao");
  for (const paragraph of paragraphs(edits.specialistNote ?? "")) add(general, "especialista", paragraph, `nota:${textKey(paragraph)}`);

  /* Dimensões: prioridades primeiro ------------------------------- */
  const ordered = [...result.dimensions].sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99));
  const lowest = result.priorities[0]?.score;
  for (const dimension of ordered) {
    const content = contentFor(dimension.id, bandFor(dimension.score), workMode);
    if (!content) continue;
    const dimEdits = edits.dimensions?.[dimension.id] ?? {};
    const position = rank.get(dimension.id) ?? null;
    const group = { id: dimension.id, title: dimension.title, score: dimension.score, rank: position };

    const scoreText = dimension.score === null ? "Sem nota (respostas insuficientes)." : `Nota ${dimension.score}/100 · ${dimension.label}.`;
    let priorityText = position !== null ? ` Prioridade ${position}.` : "";
    if (position !== null && position <= 3) {
      const priority = result.priorities[position - 1];
      const meta = getPriorityMeta(priority, lowest ?? priority.score);
      priorityText = ` Prioridade ${position} · ${texts[`priority.${dimension.id}.impact`] ?? `Impacto ${meta.impact.toLowerCase()}`} · ${texts[`priority.${dimension.id}.urgency`] ?? `Urgência ${meta.urgency.toLowerCase()}`}.`;
    }
    add(group, "leitura", `${scoreText}${priorityText} ${dimEdits.reading || content.reading}`, "leitura");

    const questions = definition.find(item => item.id === dimension.id)?.questions ?? [];
    const weak = questions
      .filter(question => { const value = answers.find(answer => answer.questionId === question.id)?.value; return typeof value === "number" && value <= 1; })
      .map(question => content.weakPoints[question.id] ?? questionText(question, workMode, version));
    for (const point of toLines(texts[`weak.${dimension.id}`] ?? weak.join("\n"))) add(group, "ponto", point, `ponto:${textKey(point)}`);

    const firstStep = (dimEdits.firstStep || content.firstStep).trim();
    add(group, "passo", firstStep, "passo");
    // No bloco de prioridades, a revisão pode ter escrito um próximo passo diferente do "Comece por".
    const priorityStep = position !== null && position <= 3 ? texts[`priority.${dimension.id}.step`]?.trim() : undefined;
    if (priorityStep && priorityStep !== firstStep) add(group, "passo", `Próximo passo da prioridade: ${priorityStep}`, "passo-prioridade");
    for (const action of toLines(dimEdits.actions ?? content.actions.join("\n"))) add(group, "acao", action, `acao:${textKey(action)}`);
    add(group, "sinal", dimEdits.signal || content.signal, "sinal");
  }

  /* Perguntas estratégicas e lacunas ------------------------------ */
  const questionsGroup = { id: "perguntas", title: "Perguntas estratégicas" };
  for (const question of toLines(edits.questions ?? DEFAULT_STRATEGIC_QUESTIONS.join("\n"))) add(questionsGroup, "pergunta", question, textKey(question));
  const gapsGroup = { id: "lacunas", title: "Lacunas de informação" };
  for (const gap of result.gaps) add(gapsGroup, "lacuna", gap, textKey(gap));

  return items;
}
