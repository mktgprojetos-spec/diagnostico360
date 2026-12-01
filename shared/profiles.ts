/**
 * Perfil do resultado: um nome curto que resume o momento do negócio,
 * definido pela dimensão mais frágil (ou pelo equilíbrio das notas).
 */
export type Level = "fragil" | "parcial" | "solida";

export const LEVELS: Record<Level, { label: string; color: string; soft: string; text: string }> = {
  fragil: { label: "Frágil", color: "#b4532a", soft: "#f6e1d6", text: "#8a3d1d" },
  parcial: { label: "Parcial", color: "#d39a2c", soft: "#f8ecd2", text: "#8a6214" },
  solida: { label: "Sólida", color: "#7f9c7a", soft: "#e4ede2", text: "#4c6a48" },
};

export function levelFor(score: number | null): Level {
  if (score === null || score < 50) return "fragil";
  if (score < 75) return "parcial";
  return "solida";
}

export const PILLARS = [
  { id: "direcao", title: "Direção", description: "O quanto o negócio sabe para onde vai e por que é escolhido.", dimensions: ["strategy", "positioning"] },
  { id: "clientes", title: "Clientes e mercado", description: "O quanto você conhece quem compra e consegue ser encontrado por essas pessoas.", dimensions: ["market", "marketing"] },
  { id: "vendas", title: "Vendas e entrega", description: "O quanto o interesse vira venda e a venda vira entrega sem depender de improviso.", dimensions: ["sales", "operations"] },
  { id: "gestao", title: "Gestão", description: "O quanto você acompanha números e decisões para corrigir a rota a tempo.", dimensions: ["metrics", "evolution"] },
] as const;

export type Profile = { id: string; name: string; summary: string };

export const PROFILES: Record<string, Profile> = {
  strategy: { id: "strategy", name: "Ocupado, mas sem direção", summary: "Você trabalha muito, mas sem objetivos claros guiando as escolhas, a agenda é tomada pelo urgente e o que faria o negócio crescer fica para depois. O primeiro movimento é definir para onde ir e o que deixar de fazer." },
  positioning: { id: "positioning", name: "Bom no que faz, pouco lembrado", summary: "A entrega pode ser boa, mas o público ainda não entende com clareza por que escolher você. Sem uma proposta de valor nítida, a decisão vira comparação de preço. O primeiro movimento é deixar claro o problema que você resolve e para quem." },
  market: { id: "market", name: "Fala com todos, convence poucos", summary: "As decisões partem mais da sua percepção do que de informações sobre quem compra. Isso espalha esforço por públicos e ofertas que não trazem retorno. O primeiro movimento é conhecer de verdade o cliente que mais vale a pena." },
  marketing: { id: "marketing", name: "Aparece, mas não converte", summary: "Você se esforça para divulgar, mas sem objetivo e sem saber o que funciona. O tempo investido em conteúdo e canais não se transforma em contatos e vendas. O primeiro movimento é ligar cada ação a um resultado que possa ser medido." },
  sales: { id: "sales", name: "Vende no improviso", summary: "As vendas dependem do momento e da memória de quem atende. Oportunidades se perdem sem que se saiba por quê, e o faturamento fica imprevisível. O primeiro movimento é organizar o caminho do primeiro contato ao fechamento." },
  operations: { id: "operations", name: "Tudo passa por mim", summary: "A operação depende de você para quase tudo, e o dia a dia consome a energia que iria para melhorar o negócio. O primeiro movimento é organizar as rotinas principais e proteger tempo na agenda para as prioridades." },
  metrics: { id: "metrics", name: "Decide no escuro", summary: "As decisões são tomadas com experiência e intuição, mas sem números que mostrem se o negócio está avançando. Os desvios só aparecem quando já custaram caro. O primeiro movimento é acompanhar poucos números ligados aos seus objetivos." },
  evolution: { id: "evolution", name: "Sempre apagando incêndio", summary: "Não existe um momento para olhar o negócio de fora, então as decisões são tomadas no meio da correria e os aprendizados se perdem. O primeiro movimento é criar um ritmo curto e fixo de revisão." },
  balanced: { id: "balanced", name: "Tudo ao mesmo tempo", summary: "As áreas do negócio estão em níveis parecidos e nenhuma sozinha explica o que trava o crescimento. O desafio é conectar direção, vendas e acompanhamento ao mesmo tempo, começando pelo que trouxer resultado mais rápido." },
  ready: { id: "ready", name: "Pronto para crescer", summary: "O negócio tem bases organizadas na maior parte das áreas. O desafio agora é escolher bem onde investir energia para crescer sem perder o que já funciona." },
};

type Dim = { id: string; score: number | null };

export function getProfile(overallScore: number | null, dimensions: Dim[]): Profile {
  const scored = dimensions.filter(item => item.score !== null) as { id: string; score: number }[];
  if (scored.length === 0) return PROFILES.balanced;
  const min = Math.min(...scored.map(item => item.score));
  const max = Math.max(...scored.map(item => item.score));
  if ((overallScore ?? 0) >= 75 && min >= 50) return PROFILES.ready;
  if (max - min < 10) return PROFILES.balanced;
  const lowest = scored.reduce((a, b) => (b.score < a.score ? b : a));
  return PROFILES[lowest.id] ?? PROFILES.balanced;
}

export function pillarScore(pillarDimensions: readonly string[], dimensions: Dim[]) {
  const values = dimensions.filter(item => pillarDimensions.includes(item.id) && item.score !== null).map(item => item.score as number);
  return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
}
