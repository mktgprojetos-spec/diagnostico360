/**
 * Diagnóstico de teste já respondido, para a administradora testar o fluxo completo
 * (relatório → sessão de clareza → planejamento) sem pagamento e sem trocar de conta.
 */
import { getDiagnosticDimensions } from "./diagnostic";

export type TestProfile = "fragil" | "intermediario" | "maduro";

export const TEST_PROFILES: Record<TestProfile, { label: string; hint: string }> = {
  fragil: { label: "Negócio frágil", hint: "notas baixas na maioria das áreas" },
  intermediario: { label: "Negócio intermediário", hint: "mistura de áreas fortes e frágeis" },
  maduro: { label: "Negócio estruturado", hint: "notas altas, poucas prioridades" },
};

/** Respostas de 0 a 4 por dimensão, na ordem do questionário, para cada perfil. */
const LEVELS: Record<TestProfile, number[]> = {
  fragil: [1, 2, 1, 2, 0, 1, 0, 1],
  intermediario: [1, 3, 2, 4, 1, 2, 0, 3],
  maduro: [3, 4, 3, 4, 3, 3, 2, 4],
};

export function testAnswers(profile: TestProfile, version?: string) {
  const answers: Record<string, number | null> = {};
  getDiagnosticDimensions(version).forEach((dimension, d) => {
    const base = LEVELS[profile][d % LEVELS[profile].length];
    dimension.questions.forEach((question, q) => {
      // Pequena variação entre as perguntas para o resultado não ficar artificial.
      const value = base + (q === 1 && base < 4 ? 1 : q === 2 && base > 0 ? -1 : 0);
      answers[question.id] = Math.max(0, Math.min(4, value));
    });
  });
  return answers;
}

export const TEST_CONTEXT = {
  contextMoments: ["Definindo direção e prioridades", "Aprimorando vendas e processo comercial"],
  contextChallenge: "TESTE — As vendas dependem de indicação, não há metas claras e os números não são acompanhados.",
  contextExpectation: "TESTE — Sair com prioridades claras para os próximos meses e um plano de ação simples.",
};
