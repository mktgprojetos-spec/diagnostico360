import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { assessments, coupons } from "../drizzle/schema";
import { adminProcedure, router } from "./_core/trpc";
import { evaluateCoupon, findCoupon, mergeCoupons, normalizeCouponCode, type CouponCheck } from "./coupons";
import { getDb } from "./db";

/** Cupons valendo agora: os de origem mais os salvos na tela de Configurações. Sem banco, só os de origem. */
export async function listCoupons() {
  const db = await getDb();
  if (!db) return mergeCoupons([]);
  try {
    return mergeCoupons(await db.select().from(coupons));
  } catch (error) {
    // Antes da migração 0020 a tabela não existe: segue com os cupons de origem.
    console.warn("[Cupons] Tabela de cupons indisponível; usando os cupons de origem.", error instanceof Error ? error.message : error);
    return mergeCoupons([]);
  }
}

/** Quantas vezes o cupom liberou um diagnóstico (liberações sem custo e cortesias com esse código). */
export async function couponUses(code: string) {
  const db = await getDb();
  if (!db) return 0;
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(assessments).where(eq(assessments.stripePaymentIntentId, `cupom:${code}`));
  return Number(row?.count ?? 0);
}

/** Validação completa para a cliente: ativo, no prazo e dentro do limite de usos. */
export async function checkCouponNow(rawCode: string, now = new Date()): Promise<CouponCheck> {
  const coupon = findCoupon(rawCode, await listCoupons());
  if (!coupon) return { ok: false, message: "Cupom inválido." };
  const uses = coupon.maxUses != null ? await couponUses(coupon.code) : 0;
  return evaluateCoupon(coupon, now, uses);
}

/** Fim do dia escolhido, no horário de Brasília. */
function endOfDayBrasilia(isoDate: string) {
  return new Date(`${isoDate}T23:59:59-03:00`);
}

export const settingsRouter = router({
  coupons: adminProcedure.query(async () => {
    const list = await listCoupons();
    return Promise.all(list.map(async coupon => ({ code: coupon.code, percentOff: coupon.percentOff, expiresAt: coupon.expiresAt, maxUses: coupon.maxUses ?? null, active: coupon.active !== false, uses: await couponUses(coupon.code) })));
  }),
  saveCoupon: adminProcedure.input(z.object({
    code: z.string().trim().min(2).max(30).regex(/^[A-Za-z0-9_-]+$/, "Use letras, números, hífen ou sublinhado."),
    percentOff: z.number().int().min(1).max(100),
    expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    maxUses: z.number().int().min(1).max(100000).nullable(),
    active: z.boolean(),
  })).mutation(async ({ input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco de dados indisponível." });
    const code = normalizeCouponCode(input.code);
    const values = { code, percentOff: input.percentOff, expiresAt: input.expiresOn ? endOfDayBrasilia(input.expiresOn) : null, maxUses: input.maxUses, active: input.active };
    const [existing] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
    if (existing) await db.update(coupons).set(values).where(eq(coupons.id, existing.id));
    else await db.insert(coupons).values(values);
    return { code };
  }),
});
