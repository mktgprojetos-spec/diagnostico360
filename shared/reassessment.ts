/** Regras para começar um novo diagnóstico. */
export const MATURATION_DAYS = 90;

type Row = { id: number; status: string; paymentStatus: string; submittedAt: Date | string | null };

export type NewAssessmentRule =
  | { allowed: true }
  /** Já fez o diagnóstico inicial gratuito e não contratou: o único passo é o relatório completo. */
  | { allowed: false; reason: "free_used"; assessmentId: number }
  /** Já contratou: um novo diagnóstico só depois de 90 dias do anterior. */
  | { allowed: false; reason: "maturation"; availableAt: Date };

export function newAssessmentRule(rows: Row[], now = new Date()): NewAssessmentRule {
  const freeOnly = rows.find(row => row.status !== "draft" && row.paymentStatus !== "paid");
  if (freeOnly) return { allowed: false, reason: "free_used", assessmentId: freeOnly.id };
  const latest = rows.filter(row => row.submittedAt).sort((a, b) => new Date(b.submittedAt!).getTime() - new Date(a.submittedAt!).getTime())[0];
  if (latest?.submittedAt) {
    const availableAt = new Date(new Date(latest.submittedAt).getTime() + MATURATION_DAYS * 24 * 60 * 60 * 1000);
    if (now < availableAt) return { allowed: false, reason: "maturation", availableAt };
  }
  return { allowed: true };
}

export const FREE_USED_MESSAGE = "Você já fez o seu diagnóstico inicial gratuito. O próximo passo é o relatório completo com a leitura especializada e, depois, o planejamento.";
