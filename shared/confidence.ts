/**
 * Explicação, em linguagem simples, de como "Não informado" afeta a nota e a confiança.
 * Regras (server/diagnostic.ts): a nota de cada dimensão usa só as respostas de 0 a 4;
 * a confiança é alta com 90% ou mais respondidas e as 3 perguntas de todas as dimensões respondidas,
 * moderada com 70% ou mais e pelo menos 6 dimensões completas, e baixa abaixo disso.
 */
export const NOT_INFORMED_HELP = "Use “Não informado” quando não souber ou a pergunta não se aplicar. Ela não entra no cálculo da nota da dimensão (que usa só as respostas dadas), mas diminui a confiança da análise.";

export function confidenceExplanation(level: string | null | undefined, notInformed: number) {
  const missing = notInformed > 0 ? ` Você marcou ${notInformed} ${notInformed === 1 ? "pergunta" : "perguntas"} como “Não informado”: ${notInformed === 1 ? "ela não entra" : "elas não entram"} na nota.` : "";
  const value = (level ?? "").toLowerCase();
  if (value === "alta") return `Confiança alta: quase todas as perguntas foram respondidas, em todas as dimensões.${missing}`;
  if (value === "moderada") return `Confiança moderada: alguma dimensão ficou com pergunta sem resposta, então a nota dela se apoia em menos informação.${missing} Respondendo todas, a confiança sobe para alta.`;
  return `Confiança baixa: muitas perguntas ficaram sem resposta, então as notas se apoiam em pouca informação.${missing} Respondendo mais perguntas, a leitura fica mais precisa.`;
}
