/**
 * Jornada do lead, do cadastro do e-mail até a sessão de clareza
 * (que acontece depois da contratação do planejamento).
 * A etapa é calculada a partir do diagnóstico mais recente de cada pessoa.
 */
export type LeadStage =
  | "signed_up"
  | "started"
  | "answering"
  | "initial_result"
  | "to_review"
  | "report_sent"
  | "report_viewed"
  | "plan_interest"
  | "plan_checkout"
  | "plan_paid"
  | "session_booked";

export const LEAD_STAGES: LeadStage[] = ["signed_up", "started", "answering", "initial_result", "to_review", "report_sent", "report_viewed", "plan_interest", "plan_checkout", "plan_paid", "session_booked"];

export const LEAD_STAGE_INFO: Record<LeadStage, { label: string; short: string; next: string }> = {
  signed_up: { label: "Cadastrou e não abriu o questionário", short: "Não abriu o questionário", next: "Convidar a começar." },
  started: { label: "Entrou e não respondeu nenhuma etapa", short: "Não respondeu nada", next: "Lembrar que leva uns 5 minutos." },
  answering: { label: "Começou e parou no meio", short: "Parou no meio", next: "Lembrar de terminar de onde parou." },
  initial_result: { label: "Viu o resultado grátis e não comprou", short: "Não comprou", next: "Fazer follow-up ou liberar sem custo." },
  to_review: { label: "Pagou ou ganhou cortesia · falta sua análise", short: "Para analisar", next: "Analisar, gravar o vídeo e aprovar." },
  report_sent: { label: "Relatório liberado · ainda não abriu", short: "Liberado, não abriu", next: "Avisar que está pronto." },
  report_viewed: { label: "Leu o relatório completo", short: "Leu o relatório", next: "Convidar para contratar o planejamento." },
  plan_interest: { label: "Clicou no planejamento e não pagou", short: "Interesse no planejamento", next: "Perguntar se ficou alguma dúvida sobre os prazos." },
  plan_checkout: { label: "Abriu o pagamento do planejamento e não concluiu", short: "Abriu o pagamento", next: "Ajudar a concluir: dúvida no prazo, no valor ou no pagamento?" },
  plan_paid: { label: "Contratou o planejamento · falta agendar a sessão", short: "Contratou", next: "Lembrar de agendar a sessão (horários a partir do 8º dia)." },
  session_booked: { label: "Marcou a sessão de clareza", short: "Sessão marcada", next: "Abrir o planejamento e preparar a sessão." },
};

export type LeadAssessment = {
  status: string;
  paymentStatus: string;
  currentStep: number | null;
  reportEmailSentAt?: Date | string | null;
  reportViewedAt?: Date | string | null;
};

export function leadStageOf(input: { hasCompany: boolean; assessment: LeadAssessment | null; sessionBooked: boolean; planPaid?: boolean; planInterest?: boolean; planCheckout?: boolean }): LeadStage {
  const { assessment } = input;
  if (input.sessionBooked) return "session_booked";
  if (input.planPaid) return "plan_paid";
  if (!assessment) return input.hasCompany ? "started" : "signed_up";
  if (assessment.status === "approved") {
    if (input.planCheckout) return "plan_checkout";
    if (input.planInterest) return "plan_interest";
    return assessment.reportViewedAt ? "report_viewed" : "report_sent";
  }
  if (assessment.status === "draft") return (assessment.currentStep ?? 0) >= 1 ? "answering" : "started";
  if (assessment.paymentStatus === "paid") return "to_review";
  return "initial_result";
}

/** Marcos da linha do tempo, na ordem em que acontecem. */
export const LEAD_MILESTONES = [
  { id: "signup", label: "Cadastro" },
  { id: "answered", label: "Respondeu" },
  { id: "paid", label: "Pagamento" },
  { id: "sent", label: "Relatório enviado" },
  { id: "viewed", label: "Abriu o relatório" },
  { id: "interest", label: "Clicou no planejamento" },
  { id: "plan", label: "Contratou o planejamento" },
  { id: "session", label: "Sessão agendada" },
] as const;

export function reachedMilestones(stage: LeadStage, extra: { paid: boolean; emailSent: boolean }) {
  const order = LEAD_STAGES.indexOf(stage);
  return {
    signup: true,
    answered: order >= LEAD_STAGES.indexOf("initial_result"),
    paid: extra.paid,
    sent: order >= LEAD_STAGES.indexOf("report_sent") || extra.emailSent,
    viewed: order >= LEAD_STAGES.indexOf("report_viewed"),
    interest: order >= LEAD_STAGES.indexOf("plan_interest"),
    plan: order >= LEAD_STAGES.indexOf("plan_paid"),
    session: stage === "session_booked",
  } as Record<(typeof LEAD_MILESTONES)[number]["id"], boolean>;
}
