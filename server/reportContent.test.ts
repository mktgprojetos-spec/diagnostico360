import { describe, expect, it } from "vitest";
import { DIAGNOSTIC_DIMENSIONS } from "@shared/diagnostic";
import { REPORT_CONTENT, bandFor, parseReportEdits } from "@shared/reportContent";

describe("conteúdo do relatório", () => {
  it("tem leitura, primeiro passo e ações para todas as dimensões e faixas", () => {
    for (const dimension of DIAGNOSTIC_DIMENSIONS) {
      const content = REPORT_CONTENT[dimension.id];
      expect(content, dimension.id).toBeDefined();
      for (const band of ["initial", "developing", "structured"] as const) {
        expect(content.reading[band].length).toBeGreaterThan(80);
        expect(content.firstStep[band].length).toBeGreaterThan(30);
        expect(content.actions[band].length).toBeGreaterThanOrEqual(3);
      }
      for (const question of dimension.questions) expect(content.weakPoints[question.id], question.id).toBeTruthy();
    }
  });

  it("não usa o termo liderança", () => {
    const text = JSON.stringify(REPORT_CONTENT);
    expect(text.toLowerCase()).not.toContain("lideran");
  });

  it("classifica as faixas", () => {
    expect(bandFor(null)).toBe("initial");
    expect(bandFor(49)).toBe("initial");
    expect(bandFor(50)).toBe("developing");
    expect(bandFor(75)).toBe("structured");
  });

  it("lê edições salvas com segurança", () => {
    expect(parseReportEdits(null)).toEqual({});
    expect(parseReportEdits("{quebrado")).toEqual({});
    expect(parseReportEdits('{"centralPattern":"x"}')).toEqual({ centralPattern: "x" });
  });
});
