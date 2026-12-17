import { InvalidWebhookSignatureError, MercadoPagoConfig, Payment, Preference, WebhookSignatureValidator } from "mercadopago";
import type { Request, Response } from "express";
import { MAX_INSTALLMENTS, PRICE_IN_CENTS } from "@shared/product";
import { getAssessmentById, getCompanyById, markAssessmentPaid as markAssessmentPaidInDb } from "./db";
import { appUrl, sendPaymentHeldOwnerEmail, sendPaymentReceivedOwnerEmail } from "./email";
import { PLAN_PERIODS, PLAN_TIERS, PRODUCT2_NAME, type PlanPeriod, type PlanPriceQuote } from "@shared/planning";
import { recordJourneyEvent } from "./journey";
import { getPlanById, markAdjustmentPaid, markPlanPaid, openUpgrade, planQuote } from "./planning";
import { parseAdjustment, type PlanAdjustment } from "@shared/planAdjustment";

/**
 * Pagamento via Mercado Pago Checkout Pro.
 *
 * Variáveis de ambiente:
 *   MERCADOPAGO_ACCESS_TOKEN    Access Token da aplicação (TEST-… em testes, APP_USR-… em produção)
 *   MERCADOPAGO_WEBHOOK_SECRET  Assinatura secreta gerada em Suas integrações > Webhooks
 *
 * Parcelamento: a preferência libera até MAX_INSTALLMENTS parcelas. Quantas são sem juros
 * (por conta da vendedora) é definido na conta Mercado Pago, em "Parcelamento sem juros".
 * As colunas stripe* do banco foram mantidas para evitar migração e guardam os IDs do Mercado Pago.
 */

function config() {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!accessToken) throw new Error("Mercado Pago não está configurado.");
  return new MercadoPagoConfig({ accessToken, options: { timeout: 10000 } });
}

function browserOrigin(req: Request) {
  const origin = req.get("origin");
  if (origin) return origin;
  const referer = req.get("referer");
  if (referer) return new URL(referer).origin;
  const fallback = appUrl();
  if (fallback) return fallback;
  throw new Error("Não foi possível identificar o endereço público do site.");
}

/** Libera a avaliação como paga (uma única vez) e avisa a responsável. Usado pelo Mercado Pago e pelos cupons. */
export async function markAssessmentPaid(assessmentId: number, paymentId: string | null) {
  const firstConfirmation = await markAssessmentPaidInDb(assessmentId, paymentId);
  if (!firstConfirmation) return;
  const assessment = await getAssessmentById(assessmentId);
  if (assessment && !assessment.isTest) await recordJourneyEvent(assessment.userId, "diagnostico_pago", { assessmentId, source: paymentId?.startsWith("cupom:") ? "cupom" : "mercado_pago" });
  const company = assessment ? await getCompanyById(assessment.companyId) : null;
  await sendPaymentReceivedOwnerEmail({ assessmentId, companyName: company?.name, responsibleName: company?.responsibleName, sector: company?.sector, paymentId, baseUrl: appUrl() });
}

export async function createAssessmentCheckout(req: Request, user: { id: number; name?: string | null; email?: string | null }, assessmentId: number, priceInCents: number = PRICE_IN_CENTS) {
  const origin = browserOrigin(req);
  const back = `${origin}/resultado/${assessmentId}`;
  const preference = await new Preference(config()).create({
    body: {
      items: [{
        id: "diagnostico-estrategico-360",
        title: "Diagnóstico Estratégico 360º",
        description: "Diagnóstico estratégico com relatório personalizado",
        quantity: 1,
        unit_price: priceInCents / 100,
        currency_id: "BRL",
      }],
      payer: user.email ? { email: user.email, name: user.name ?? undefined } : undefined,
      external_reference: String(assessmentId),
      metadata: { assessment_id: String(assessmentId), user_id: String(user.id) },
      // Boleto e pagamento em lotérica desativados: apenas cartão e Pix.
      payment_methods: { installments: MAX_INSTALLMENTS, excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] },
      back_urls: { success: `${back}?payment=success`, pending: `${back}?payment=pending`, failure: `${back}?payment=failure` },
      auto_return: "approved",
      notification_url: `${origin}/api/mercadopago/webhook`,
      statement_descriptor: "DIAGNOSTICO360",
    },
  });
  if (!preference.id || !preference.init_point) throw new Error("Não foi possível iniciar o pagamento.");
  return { id: preference.id, url: preference.init_point };
}

/** Checkout do Planejamento Estratégico Inteligente no prazo escolhido. */
/** O preço vem sempre de planQuote (servidor), nunca do navegador. */
export async function createPlanCheckout(req: Request, payer: { email?: string | null; name?: string | null }, planId: number, quote: PlanPriceQuote, backPath: string) {
  const origin = browserOrigin(req);
  const period = quote.period;
  const tier = PLAN_TIERS[period];
  const back = `${origin}${backPath}${backPath.includes("?") ? "&" : "?"}plano=${planId}`;
  const preference = await new Preference(config()).create({
    body: {
      items: [{ id: `planejamento-${period}`, title: `${PRODUCT2_NAME} · ${tier.label}`, description: `Planejamento estratégico de ${tier.months} meses${quote.label ? ` · ${quote.label}` : ""}`.slice(0, 250), quantity: 1, unit_price: quote.priceInCents / 100, currency_id: "BRL" }],
      payer: payer.email ? { email: payer.email, name: payer.name ?? undefined } : undefined,
      external_reference: `plano:${planId}:${period}`,
      metadata: { plan_id: String(planId), period },
      payment_methods: { installments: MAX_INSTALLMENTS, excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] },
      back_urls: { success: `${back}&payment=success`, pending: `${back}&payment=pending`, failure: `${back}&payment=failure` },
      auto_return: "approved",
      notification_url: `${origin}/api/mercadopago/webhook`,
      statement_descriptor: "PLANEJAMENTO360",
    },
  });
  if (!preference.id || !preference.init_point) throw new Error("Não foi possível iniciar o pagamento.");
  return { id: preference.id, url: preference.init_point };
}

/** Checkout da diferença de um upgrade sugerido na sessão de clareza. O valor vem do ajuste gravado no servidor. */
export async function createAdjustmentCheckout(req: Request, payer: { email?: string | null; name?: string | null }, planId: number, adjustment: PlanAdjustment, backPath: string) {
  const origin = browserOrigin(req);
  const from = PLAN_TIERS[adjustment.from];
  const to = PLAN_TIERS[adjustment.to];
  const back = `${origin}${backPath}${backPath.includes("?") ? "&" : "?"}plano=${planId}`;
  const preference = await new Preference(config()).create({
    body: {
      items: [{ id: `planejamento-upgrade-${adjustment.to}`, title: `${PRODUCT2_NAME} · upgrade para ${to.label}`, description: `Diferença do prazo ${from.label} (${from.months} meses) para ${to.label} (${to.months} meses)`.slice(0, 250), quantity: 1, unit_price: adjustment.amountInCents / 100, currency_id: "BRL" }],
      payer: payer.email ? { email: payer.email, name: payer.name ?? undefined } : undefined,
      external_reference: `plano-ajuste:${planId}:${adjustment.to}`,
      metadata: { plan_id: String(planId), period: adjustment.to, kind: "upgrade" },
      payment_methods: { installments: MAX_INSTALLMENTS, excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] },
      back_urls: { success: `${back}&payment=success`, pending: `${back}&payment=pending`, failure: `${back}&payment=failure` },
      auto_return: "approved",
      notification_url: `${origin}/api/mercadopago/webhook`,
      statement_descriptor: "PLANEJAMENTO360",
    },
  });
  if (!preference.id || !preference.init_point) throw new Error("Não foi possível iniciar o pagamento.");
  return { id: preference.id, url: preference.init_point };
}

/** Referência do pagamento da diferença de um upgrade: "plano-ajuste:<id>:<novo prazo>". */
export function parseAdjustmentReference(reference: string | null | undefined) {
  const match = /^plano-ajuste:(\d+):(trimestral|semestral|anual)$/.exec(reference ?? "");
  if (!match) return null;
  return { planId: Number(match[1]), period: match[2] as PlanPeriod };
}

/** Referência dos pagamentos do planejamento: "plano:<id>:<prazo>". */
export function parsePlanReference(reference: string | null | undefined) {
  const match = /^plano:(\d+):(trimestral|semestral|anual)$/.exec(reference ?? "");
  if (!match) return null;
  return { planId: Number(match[1]), period: match[2] as PlanPeriod };
}

type MpPayment = { id?: number | string; status?: string; transaction_amount?: number; coupon_amount?: number | null; campaign_id?: string | number | null; coupon_code?: string | null; additional_info?: { items?: Array<{ unit_price?: number | string; quantity?: number | string }> } | null };

/**
 * Regras de preço da plataforma, aplicadas a todo pagamento aprovado:
 * - nenhum cupom do Mercado Pago é aceito (só os cupons criados na plataforma, que já
 *   chegam ao checkout como preço menor); num pagamento com cupom do Mercado Pago o valor
 *   da compra continua cheio e o desconto vem em coupon_amount / campaign_id;
 * - o valor da compra não pode ser menor que o esperado.
 * Devolve o motivo da recusa, ou null quando o pagamento pode liberar o acesso.
 */
export function paymentRuleViolation(payment: MpPayment, expectedCents: number) {
  const couponCents = Math.round(Number(payment.coupon_amount ?? 0) * 100);
  if (couponCents > 0 || payment.campaign_id || payment.coupon_code) {
    return `Cupom do Mercado Pago aplicado${payment.coupon_code ? ` (${payment.coupon_code})` : ""}${couponCents > 0 ? `: desconto de ${formatCents(couponCents)}` : ""}. A plataforma aceita apenas os cupons criados por você.`;
  }
  const paidCents = Math.round(Number(payment.transaction_amount ?? 0) * 100);
  if (paidCents < expectedCents) return `Valor pago (${formatCents(paidCents)}) menor que o preço esperado (${formatCents(expectedCents)}).`;
  return null;
}

const formatCents = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Preço que a própria plataforma colocou na preferência (o item é criado no servidor). */
function preferencePriceCents(payment: MpPayment) {
  const item = payment.additional_info?.items?.[0];
  return item ? Math.round(Number(item.unit_price ?? 0) * Number(item.quantity ?? 1) * 100) : 0;
}

// Evita repetir o aviso quando o webhook e a volta do cliente consultam o mesmo pagamento.
const heldNotified = new Set<string>();
async function notifyHeld(input: Omit<Parameters<typeof sendPaymentHeldOwnerEmail>[0], "baseUrl">) {
  if (heldNotified.has(input.paymentId)) return;
  heldNotified.add(input.paymentId);
  console.warn(`[MercadoPago] Pagamento ${input.paymentId} não liberado: ${input.reason}`);
  await sendPaymentHeldOwnerEmail({ ...input, baseUrl: appUrl() }).catch(error => console.error("[MercadoPago] Falha ao avisar pagamento retido", error));
}

/** Consulta o pagamento na API (fonte da verdade) e libera a avaliação ou o planejamento se estiver aprovado. */
async function syncPayment(paymentId: string, expectedAssessmentId?: number, expectedPlanId?: number) {
  const payment = await new Payment(config()).get({ id: paymentId });
  const adjustmentRef = parseAdjustmentReference(payment.external_reference);
  if (adjustmentRef) {
    if (expectedPlanId !== undefined && adjustmentRef.planId !== expectedPlanId) return false;
    if (expectedAssessmentId !== undefined) return false;
    if (payment.status !== "approved") return false;
    const plan = await getPlanById(adjustmentRef.planId);
    const adjustment = plan ? parseAdjustment(plan.adjustment) : null;
    if (!plan || !adjustment) return false;
    // Pagamento já registrado (webhook e volta do cliente consultam o mesmo pagamento).
    if (adjustment.status === "paga") return adjustment.paymentId === String(payment.id);
    const open = openUpgrade(plan);
    if (!open || open.to !== adjustmentRef.period) return false;
    const paidCents = Math.round(Number(payment.transaction_amount ?? 0) * 100);
    const violation = paymentRuleViolation(payment as MpPayment, open.amountInCents);
    if (violation) {
      await notifyHeld({ product: `Upgrade do planejamento para ${PLAN_TIERS[open.to].label}`, reference: `Plano nº ${plan.id}`, paymentId: String(payment.id), reason: violation, amountLabel: `compra ${formatCents(paidCents)} · diferença ${formatCents(open.amountInCents)}`, adminPath: `/admin/planejamento/${plan.id}` });
      return false;
    }
    return markAdjustmentPaid(plan.id, open.to, String(payment.id), paidCents);
  }
  const planRef = parsePlanReference(payment.external_reference);
  if (planRef) {
    if (expectedPlanId !== undefined && planRef.planId !== expectedPlanId) return false;
    if (expectedAssessmentId !== undefined) return false;
    if (payment.status !== "approved" || !PLAN_PERIODS.includes(planRef.period)) return false;
    const paidCents = Math.round(Number(payment.transaction_amount ?? 0) * 100);
    // Preço do prazo na data do pagamento (lançamento ou desconto do diagnóstico inclusos); sem cupom do Mercado Pago.
    const plan = await getPlanById(planRef.planId);
    if (!plan) return false;
    const paidOn = payment.date_created ? new Date(payment.date_created) : new Date();
    const quote = await planQuote(plan, planRef.period, paidOn);
    const violation = paymentRuleViolation(payment as MpPayment, quote.priceInCents);
    if (violation) {
      await notifyHeld({ product: `Planejamento ${PLAN_TIERS[planRef.period].label}`, reference: `Plano nº ${planRef.planId}`, paymentId: String(payment.id), reason: violation, amountLabel: `compra ${formatCents(paidCents)} · cupom ${formatCents(Math.round(Number((payment as MpPayment).coupon_amount ?? 0) * 100))} · preço ${formatCents(quote.priceInCents)}`, adminPath: `/admin/planejamento/${planRef.planId}` });
      return false;
    }
    await markPlanPaid(planRef.planId, planRef.period, String(payment.id), paidCents);
    return true;
  }
  if (expectedPlanId !== undefined) return false;
  const assessmentId = Number(payment.external_reference);
  if (!Number.isInteger(assessmentId)) return false;
  if (expectedAssessmentId !== undefined && assessmentId !== expectedAssessmentId) return false;
  if (payment.status !== "approved") return false;
  // Diagnóstico: o preço esperado é o que a plataforma pôs na preferência (já com cupom da plataforma, se houver).
  const expected = preferencePriceCents(payment as MpPayment);
  const violation = paymentRuleViolation(payment as MpPayment, expected);
  if (violation) {
    await notifyHeld({ product: "Diagnóstico Estratégico 360º", reference: `Diagnóstico nº ${assessmentId}`, paymentId: String(payment.id), reason: violation, amountLabel: `compra ${formatCents(Math.round(Number(payment.transaction_amount ?? 0) * 100))} · cupom ${formatCents(Math.round(Number((payment as MpPayment).coupon_amount ?? 0) * 100))} · preço ${formatCents(expected)}`, adminPath: "/admin" });
    return false;
  }
  await markAssessmentPaid(assessmentId, String(payment.id));
  return true;
}

export async function handleMercadoPagoWebhook(req: Request, res: Response) {
  const query = req.query as Record<string, string | undefined>;
  const body = (req.body ?? {}) as { type?: string; topic?: string; data?: { id?: string | number } };
  const type = query.type ?? query.topic ?? body.type ?? body.topic;
  const dataId = query["data.id"] ?? query.id ?? (body.data?.id !== undefined ? String(body.data.id) : undefined);

  // Notificações assinadas (Webhooks) são validadas; o pagamento é sempre reconsultado na API,
  // então uma notificação falsa nunca libera um diagnóstico.
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (secret && req.get("x-signature")) {
    try {
      WebhookSignatureValidator.validate({ xSignature: req.get("x-signature"), xRequestId: req.get("x-request-id"), dataId: query["data.id"] ?? dataId, secret });
    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) {
        console.warn("[MercadoPago] Assinatura inválida", error.reason, error.requestId);
        return res.status(401).send("Assinatura inválida.");
      }
      throw error;
    }
  }

  if (type !== "payment" || !dataId) return res.status(200).json({ received: true, ignored: true });

  try {
    await syncPayment(dataId);
  } catch (error) {
    // Pagamento inexistente (ex.: "Simular notificação" do painel): responde OK para o Mercado Pago não reenviar.
    if ((error as { status?: number })?.status === 404) return res.status(200).json({ received: true, ignored: true });
    console.error("[MercadoPago] Falha ao processar notificação", error);
    return res.status(500).send("Falha ao processar notificação.");
  }
  return res.status(200).json({ received: true });
}

/** Chamado quando o cliente volta do checkout com ?payment_id=… */
export async function confirmAssessmentCheckout(paymentId: string, assessmentId: number) {
  return syncPayment(paymentId, assessmentId);
}

/** Chamado quando o cliente volta do checkout do planejamento com ?payment_id=… */
export async function confirmPlanCheckout(paymentId: string, planId: number) {
  return syncPayment(paymentId, undefined, planId);
}
