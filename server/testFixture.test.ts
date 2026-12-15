import { describe, expect, it } from "vitest";
import { TEST_CONTEXT, TEST_PROFILES, testAnswers } from "../shared/testFixture";
import { DIAGNOSTIC_VERSION, getDiagnosticDimensions } from "../shared/diagnostic";

describe("teste completo do admin", () => {
  const ids = getDiagnosticDimensions(DIAGNOSTIC_VERSION).flatMap((d: any) => d.questions.map((q: any) => q.id));
  for (const p of Object.keys(TEST_PROFILES) as (keyof typeof TEST_PROFILES)[]) {
    it(`perfil ${p} responde todas as perguntas com notas 0–4`, () => {
      const a = testAnswers(p, DIAGNOSTIC_VERSION) as Record<string, number>;
      for (const id of ids) {
        expect(a[id]).toBeGreaterThanOrEqual(0);
        expect(a[id]).toBeLessThanOrEqual(4);
      }
    });
  }
  it("marca o contexto como TESTE", () => {
    expect(JSON.stringify(TEST_CONTEXT)).toContain("TESTE");
  });
});
