import { describe, expect, it } from "vitest";
import { getProfile, levelFor, pillarScore, PILLARS } from "@shared/profiles";
import { DIAGNOSTIC_DIMENSIONS } from "@shared/diagnostic";

const dims = (scores: Record<string, number>) => DIAGNOSTIC_DIMENSIONS.map(d => ({ id: d.id, score: scores[d.id] ?? 60 }));

describe("perfis", () => {
  it("usa a dimensão mais frágil", () => {
    expect(getProfile(50, dims({ sales: 20 })).name).toBe("Vende no improviso");
    expect(getProfile(50, dims({ strategy: 25 })).name).toBe("Ocupado, mas sem direção");
    expect(getProfile(50, dims({ metrics: 10 })).name).toBe("Decide no escuro");
    expect(getProfile(50, dims({ operations: 30 })).name).toBe("Tudo passa por mim");
  });
  it("reconhece notas altas e notas equilibradas", () => {
    expect(getProfile(82, dims({ strategy: 80, sales: 85, metrics: 78 })).name).toBe("Pronto para crescer");
    expect(getProfile(40, DIAGNOSTIC_DIMENSIONS.map(d => ({ id: d.id, score: 42 }))).name).toBe("Tudo ao mesmo tempo");
  });
  it("classifica níveis e pilares", () => {
    expect(levelFor(49)).toBe("fragil");
    expect(levelFor(50)).toBe("parcial");
    expect(levelFor(75)).toBe("solida");
    expect(PILLARS.flatMap(p => p.dimensions).sort()).toEqual(DIAGNOSTIC_DIMENSIONS.map(d => d.id).sort());
    expect(pillarScore(["strategy", "positioning"], [{ id: "strategy", score: 40 }, { id: "positioning", score: 61 }])).toBe(51);
  });
});
