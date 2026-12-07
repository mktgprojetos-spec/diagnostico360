import { describe, expect, it } from "vitest";
import { checkCoupon, couponPaymentId, courtesyCode, findCoupon } from "./coupons";

describe("cupons", () => {
  it("CMEC100 zera o valor até 02/12/2026 (horário de Brasília)", () => {
    const result = checkCoupon(" cmec100 ", new Date("2026-11-30T23:59:00-03:00"));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.priceInCents).toBe(0);
      expect(couponPaymentId(result.coupon)).toBe("cupom:CMEC100");
    }
  });

  it("CMEC100 expira depois de 02/12/2026", () => {
    expect(checkCoupon("CMEC100", new Date("2026-12-03T00:00:01-03:00"))).toEqual({ ok: false, message: "Este cupom expirou." });
  });

  it("rejeita cupom desconhecido", () => {
    expect(checkCoupon("QUALQUER")).toEqual({ ok: false, message: "Cupom inválido." });
  });

  it("findCoupon encontra o cupom mesmo vencido (uso da administradora)", () => {
    expect(findCoupon(" cmec100 ")?.percentOff).toBe(100);
    expect(findCoupon("NADA")).toBeNull();
  });

  it("courtesyCode aceita qualquer voucher válido e recusa cupom de desconto parcial", () => {
    expect(courtesyCode(" cmec100 ")).toEqual({ ok: true, code: "CMEC100" });
    expect(courtesyCode("parceria-2026")).toEqual({ ok: true, code: "PARCERIA-2026" });
    expect(courtesyCode("x").ok).toBe(false);
    expect(courtesyCode("com espaço!").ok).toBe(false);
  });

  it("DEZ100 vale 100% até 31/12/2026 23:59 e CMEC100 está encerrado", () => {
    expect(checkCoupon("dez100", new Date("2026-12-07T15:00:00-03:00"))).toMatchObject({ ok: true, priceInCents: 0 });
    expect(checkCoupon("DEZ100", new Date("2027-01-01T00:00:01-03:00")).ok).toBe(false);
    expect(checkCoupon("CMEC100", new Date("2026-12-07T15:00:00-03:00")).ok).toBe(false);
  });
});
