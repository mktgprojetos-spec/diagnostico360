import { z } from "zod";
import { PLAN_PERIODS, PLAN_TIERS, formatBRL, type PlanPeriod } from "./planning";

/*
 * Jornada da contratação do planejamento:
 * 1. o cliente contrata o prazo e paga (aceitando as condições abaixo);
 * 2. a sessão de clareza pode ser agendada a partir do 8º dia depois do pagamento
 *    (o prazo de 7 dias de arrependimento termina antes de qualquer entrega);
 * 3. na sessão a consultora confirma o prazo ou sugere upgrade/downgrade;
 * 4. upgrade: o cliente paga só a diferença; downgrade: a diferença vira crédito em
 *    serviços por 6 meses ou, se o cliente preferir, é devolvida.
 */

/** Dias corridos de arrependimento (art. 49 do CDC). A sessão abre no dia seguinte ao fim do prazo. */
export const WITHDRAWAL_DAYS = 7;
/** Validade do crédito em serviços gerado por um downgrade. */
export const CREDIT_MONTHS = 6;

const ymd = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

/** Primeiro instante em que a sessão pode acontecer: 00:00 (Brasília) do 8º dia, contando o dia do pagamento como o 1º. */
export function sessionBookableFrom(paidAt: Date | string) {
  const [y, m, d] = ymd(new Date(paidAt)).split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d + WITHDRAWAL_DAYS));
  return new Date(`${day.toISOString().slice(0, 10)}T00:00:00-03:00`);
}

/** Data de validade do crédito: mesmo dia, 6 meses depois, às 23:59 de Brasília. */
export function creditExpiresAt(from: Date | string) {
  const [y, m, d] = ymd(new Date(from)).split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + CREDIT_MONTHS, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return new Date(`${target.toISOString().slice(0, 10)}T23:59:59-03:00`);
}

export const fmtDate = (value: Date | string) => new Date(value).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });

/** Condições exibidas antes do pagamento. O cliente precisa marcar que leu. */
export const PLAN_TERMS = [
  "Você tem 7 dias corridos, contados do pagamento, para desistir da contratação com reembolso integral (art. 49 do Código de Defesa do Consumidor). Basta responder pelo WhatsApp ou e-mail.",
  "A sessão de clareza está incluída no plano e pode ser agendada a partir do 8º dia após a confirmação do pagamento. Nesse período preparamos a análise do seu diagnóstico.",
  "Na sessão validamos o diagnóstico, alinhamos os objetivos e confirmamos se o prazo contratado é o mais adequado.",
  "Se a análise indicar um prazo maior (upgrade), você paga apenas a diferença. Se indicar um prazo menor (downgrade), a diferença vira crédito em serviços de marketing por 6 meses ou, se preferir, é devolvida.",
  "Ajustar o prazo é sempre uma sugestão: você pode manter o plano contratado.",
] as const;

export const ADJUSTMENT_STATUSES = ["proposta", "paga", "credito", "devolucao_pendente", "devolvida", "recusada", "cancelada"] as const;
export type AdjustmentStatus = (typeof ADJUSTMENT_STATUSES)[number];

export const planAdjustmentSchema = z.object({
  kind: z.enum(["upgrade", "downgrade"]),
  from: z.enum(PLAN_PERIODS),
  to: z.enum(PLAN_PERIODS),
  /** Upgrade: valor a pagar. Downgrade: valor do crédito ou da devolução. */
  amountInCents: z.number().int().min(0),
  note: z.string().max(2000).default(""),
  status: z.enum(ADJUSTMENT_STATUSES),
  proposedAt: z.string(),
  decidedAt: z.string().nullable().default(null),
  paymentId: z.string().nullable().default(null),
  creditExpiresAt: z.string().nullable().default(null),
  refundedAt: z.string().nullable().default(null),
  /** Quem registrou a decisão: o próprio cliente ou a consultora em nome dele. */
  decidedBy: z.enum(["cliente", "consultora"]).nullable().default(null),
});
export type PlanAdjustment = z.infer<typeof planAdjustmentSchema>;

export function parseAdjustment(raw: string | null | undefined): PlanAdjustment | null {
  if (!raw) return null;
  try {
    const parsed = planAdjustmentSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Valor do ajuste, sempre pelas condições da contratação (preço do novo prazo na data do pagamento):
 * upgrade = novo prazo − valor pago; downgrade = valor pago − novo prazo.
 */
export function adjustmentAmount(paidInCents: number, targetPriceInCents: number) {
  return Math.max(0, Math.abs(targetPriceInCents - paidInCents));
}

export function adjustmentKind(from: PlanPeriod, to: PlanPeriod) {
  return PLAN_TIERS[to].months > PLAN_TIERS[from].months ? "upgrade" as const : "downgrade" as const;
}

/** Crédito em serviços ainda válido (downgrade aceito como crédito). */
export function activeCredit(adjustment: PlanAdjustment | null, now = new Date()) {
  if (!adjustment || adjustment.status !== "credito" || !adjustment.creditExpiresAt || adjustment.amountInCents <= 0) return null;
  if (new Date(adjustment.creditExpiresAt).getTime() < now.getTime()) return null;
  return { amountInCents: adjustment.amountInCents, expiresAt: adjustment.creditExpiresAt };
}

export function adjustmentSummary(adjustment: PlanAdjustment) {
  const route = `${PLAN_TIERS[adjustment.from].label} → ${PLAN_TIERS[adjustment.to].label}`;
  const value = formatBRL(adjustment.amountInCents / 100);
  const map: Record<AdjustmentStatus, string> = {
    proposta: adjustment.kind === "upgrade" ? `Upgrade sugerido (${route}): diferença de ${value}, aguardando o cliente.` : `Downgrade sugerido (${route}): ${value} de diferença, aguardando o cliente.`,
    paga: `Upgrade feito (${route}): diferença de ${value} paga.`,
    credito: `Downgrade feito (${route}): ${value} em crédito de serviços${adjustment.creditExpiresAt ? ` até ${fmtDate(adjustment.creditExpiresAt)}` : ""}.`,
    devolucao_pendente: `Downgrade feito (${route}): o cliente pediu a devolução de ${value}. Devolva pelo Mercado Pago e marque como devolvido.`,
    devolvida: `Downgrade feito (${route}): ${value} devolvidos${adjustment.refundedAt ? ` em ${fmtDate(adjustment.refundedAt)}` : ""}.`,
    recusada: `O cliente preferiu manter o prazo ${PLAN_TIERS[adjustment.from].label}.`,
    cancelada: "Sugestão de ajuste cancelada.",
  };
  return map[adjustment.status];
}
