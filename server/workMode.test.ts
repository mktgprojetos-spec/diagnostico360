import { describe, expect, it } from "vitest";
import { COMPANY_SIZES, DIAGNOSTIC_DIMENSIONS, LEGACY_DIAGNOSTIC_VERSION, SOLO_QUESTION_TEXT, questionText, workModeFromSize } from "@shared/diagnostic";
import { bandFor, contentFor } from "@shared/reportContent";

describe("modo de trabalho", () => {
  it("identifica quem trabalha sozinho", () => {
    expect(workModeFromSize(COMPANY_SIZES[0])).toBe("solo");
    expect(workModeFromSize(COMPANY_SIZES[1])).toBe("solo");
    expect(workModeFromSize("1–5 pessoas")).toBe("solo");
    expect(workModeFromSize("2–5 pessoas")).toBe("team");
    expect(workModeFromSize(null)).toBe("team");
  });

  it("tem texto individual para todas as perguntas da v0.2, sem falar em equipe ou reuniões", () => {
    for (const dimension of DIAGNOSTIC_DIMENSIONS) for (const question of dimension.questions) {
      const text = SOLO_QUESTION_TEXT[question.id];
      expect(text, question.id).toBeTruthy();
      expect(text.toLowerCase()).not.toMatch(/equipe|reuni|a empresa/);
    }
  });

  it("mantém o texto original na versão antiga e no modo equipe", () => {
    const question = DIAGNOSTIC_DIMENSIONS[5].questions[1];
    expect(questionText(question, "team")).toBe(question.text);
    expect(questionText(question, "solo", LEGACY_DIAGNOSTIC_VERSION)).toBe(question.text);
    expect(questionText(question, "solo")).not.toBe(question.text);
  });

  it("recomendações para quem trabalha sozinho não pressupõem equipe ou reuniões", () => {
    for (const dimension of DIAGNOSTIC_DIMENSIONS) for (const score of [10, 60, 90]) {
      const content = contentFor(dimension.id, bandFor(score), "solo")!;
      const text = [content.reading, content.firstStep, content.signal, ...content.actions].join(" ").toLowerCase();
      expect(text, `${dimension.id} ${score}`).not.toMatch(/equipe|reuni|encontro regular|treinar quem atende|pessoas envolvidas/);
    }
  });
});
