import { describe, expect, it } from "vitest";
import { evaluateCoupon, mergeCoupons } from "./coupons";
import { companyDisplayName } from "@shared/planning";
import { profileStage } from "@shared/profiles";
import { nextBestAction } from "@shared/planDecisions";
import { planDataSchema } from "@shared/planning";

describe("cupons salvos na tela de Configurações", () => {
  const now = new Date("2026-12-22T12:00:00-03:00");
  it("cupom salvo substitui o de origem e respeita ativo, prazo e limite", () => {
    const list = mergeCoupons([{ code: "DEZ100", percentOff: 100, expiresAt: null, maxUses: 2, active: true }, { code: "JAN50", percentOff: 50, expiresAt: new Date("2027-01-31T23:59:59-03:00"), maxUses: null, active: true }]);
    const dez = list.find(c => c.code === "DEZ100")!;
    expect(evaluateCoupon(dez, now, 1).ok).toBe(true);
    expect(evaluateCoupon(dez, now, 2)).toEqual({ ok: false, message: "Este cupom atingiu o limite de usos." });
    const jan = list.find(c => c.code === "JAN50")!;
    const check = evaluateCoupon(jan, now);
    expect(check.ok && check.priceInCents).toBe(24850);
    expect(evaluateCoupon({ ...jan, active: false }, now).ok).toBe(false);
    expect(evaluateCoupon(list.find(c => c.code === "CMEC100"), now)).toEqual({ ok: false, message: "Este cupom expirou." });
  });
});

describe("nome de exibição, momento do perfil e próxima ação", () => {
  it("usa o nome escolhido ou limpa o nome do cadastro", () => {
    expect(companyDisplayName("ESTUDIO BELEZA DA ANA LTDA")).toBe("Estudio Beleza da Ana");
    expect(companyDisplayName("Padaria Pão Bom ME")).toBe("Padaria Pão Bom");
    expect(companyDisplayName("ESTUDIO LTDA", "Studio Ana")).toBe("Studio Ana");
    expect(companyDisplayName(null)).toBeNull();
  });
  it("separa notas distantes com o mesmo perfil", () => {
    expect(profileStage(33)).toBe("Base em construção");
    expect(profileStage(50)).toBe("Em organização");
    expect(profileStage(70)).toBe("Quase estruturado");
    expect(profileStage(null)).toBeNull();
  });
  it("plano publicado não pede para publicar de novo", () => {
    const data = planDataSchema.parse({});
    expect(nextBestAction(data, "trimestral", [], true).title).not.toMatch(/publicar/i);
  });
});
