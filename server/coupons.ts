import { PRICE_IN_CENTS } from "@shared/product";

/**
 * Cupons de desconto. Ficam só no servidor (o código do cupom não vai para o navegador).
 * percentOff = 100 libera o diagnóstico sem passar pelo Mercado Pago (valor zerado).
 * expiresAt é o último instante válido, no horário de Brasília.
 */
export type Coupon = { code: string; percentOff: number; expiresAt: Date; label: string };

export const COUPONS: Coupon[] = [
  // CMEC100 encerrado em 02/12/2026: quem digitar recebe "Este cupom expirou".
  { code: "CMEC100", percentOff: 100, expiresAt: new Date("2026-12-02T23:59:59-03:00"), label: "Cupom CMEC100 (100%)" },
  { code: "DEZ100", percentOff: 100, expiresAt: new Date("2026-12-31T23:59:59-03:00"), label: "Cupom DEZ100 (100%)" },
];

export type CouponCheck =
  | { ok: true; coupon: Coupon; priceInCents: number }
  | { ok: false; message: string };

export function normalizeCouponCode(code: string) {
  return code.trim().toUpperCase();
}

export function checkCoupon(rawCode: string, now: Date = new Date()): CouponCheck {
  const code = normalizeCouponCode(rawCode);
  const coupon = COUPONS.find(item => item.code === code);
  if (!coupon) return { ok: false, message: "Cupom inválido." };
  if (now.getTime() > coupon.expiresAt.getTime()) return { ok: false, message: "Este cupom expirou." };
  const priceInCents = Math.max(0, Math.round(PRICE_IN_CENTS * (1 - coupon.percentOff / 100)));
  return { ok: true, coupon, priceInCents };
}

/** Cupom pelo código, sem checar validade. Usado só pela administradora para liberar cortesias. */
export function findCoupon(rawCode: string) {
  const code = normalizeCouponCode(rawCode);
  return COUPONS.find(item => item.code === code) ?? null;
}

/** Identificador gravado no lugar do ID de pagamento quando o diagnóstico é liberado por cupom. */
export const couponPaymentId = (coupon: Coupon) => `cupom:${coupon.code}`;

/**
 * Código de cortesia escolhido pela administradora. Aceita qualquer código (ex.: PARCERIA2026);
 * se for um cupom cadastrado, ele precisa ser de 100%, porque a cortesia libera sem custo.
 */
export function courtesyCode(rawCode: string): { ok: true; code: string } | { ok: false; message: string } {
  const code = normalizeCouponCode(rawCode).replace(/\s+/g, "");
  if (!/^[A-Z0-9_-]{2,30}$/.test(code)) return { ok: false, message: "Use de 2 a 30 caracteres: letras, números, hífen ou sublinhado." };
  const registered = findCoupon(code);
  if (registered && registered.percentOff < 100) return { ok: false, message: `O cupom ${code} dá ${registered.percentOff}% de desconto. Para liberar sem custo, use um cupom de 100% ou um código de cortesia novo.` };
  return { ok: true, code };
}
