/**
 * Jornada do lead, do cadastro do e-mail até a sessão de clareza.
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
  | "session_booked";

export const LEAD_STAGES: LeadStage[] = ["signed_up", "started", "answering", "initial_result", "to_review", "report_sent", "report_viewed", "session_booked"];

export const LEAD_STAGE_INFO: Record<LeadStage, { label: string; short: string; next: string }> = {
  signed_up: { label: "Só deixou o e-mail", short: "Cadastro", next: "Convidar para começar o diagnóstico." },
  started: { label: "Abriu o questionário", short: "Abriu", next: "Lembrar que leva uns 5 minutos." },
  answering: { label: "Parou no meio", short: "Respondendo", next: "Lembrar de terminar de onde parou." },
  initial_result: { label: "Ficou no resultado inicial", short: "Resultado inicial", next: "Tirar dúvidas, lembrar do relatório completo ou liberar cortesia." },
  to_review: { label: "Pagou · aguardando sua análise", short: "Para analisar", next: "Analisar, gravar o vídeo e liberar o relatório." },
  report_sent: { label: "Relatório enviado · ainda não abriu", short: "Relatório enviado", next: "Avisar que o relatório está pronto." },
  report_viewed: { label: "Abriu o relatório", short: "Abriu o relatório", next: "Convidar para a sessão de clareza." },
  session_booked: { label: "Agendou a sessão de clareza", short: "Sessão agendada", next: "Preparar a sessão." },
};

export type LeadAssessment = {
  status: string;
  paymentStatus: string;
  currentStep: number | null;
  reportEmailSentAt?: Date | string | null;
  reportViewedAt?: Date | string | null;
};

export function leadStageOf(input: { hasCompany: boolean; assessment: LeadAssessment | null; sessionBooked: boolean }): LeadStage {
  const { assessment } = input;
  if (input.sessionBooked) return "session_booked";
  if (!assessment) return input.hasCompany ? "started" : "signed_up";
  if (assessment.status === "approved") return assessment.reportViewedAt ? "report_viewed" : "report_sent";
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
    session: stage === "session_booked",
  } as Record<(typeof LEAD_MILESTONES)[number]["id"], boolean>;
}
