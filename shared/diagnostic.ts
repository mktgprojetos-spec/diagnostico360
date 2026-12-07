export type AnswerValue = number | null;

export type DiagnosticQuestion = {
  id: string;
  text: string;
};

export type DiagnosticDimension = {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  questions: DiagnosticQuestion[];
};

/** Faixas de classificação das notas (0–100). Usadas no cálculo e no painel de revisão. */
export const SCORE_BANDS = [
  { min: 0, max: 24, label: "Não estruturado" },
  { min: 25, max: 49, label: "Inicial" },
  { min: 50, max: 74, label: "Parcialmente estruturado" },
  { min: 75, max: 87, label: "Estruturado" },
  { min: 88, max: 100, label: "Acompanhado e revisado" },
] as const;

export function labelForScore(score: number | null) {
  if (score === null) return "Sem dados suficientes";
  return SCORE_BANDS.find(band => score <= band.max)?.label ?? SCORE_BANDS[SCORE_BANDS.length - 1].label;
}

export const DIAGNOSTIC_SCALE = [
  { value: 0, label: "Não existe", description: "Não existe prática ou informação disponível." },
  { value: 1, label: "Informal", description: "Existe de modo informal ou irregular." },
  { value: 2, label: "Parcial", description: "Existe em algumas áreas ou situações." },
  { value: 3, label: "Estruturado", description: "Existe, é conhecido e costuma ser aplicado." },
  { value: 4, label: "Acompanhado", description: "É aplicado e revisado com base em evidências." },
  { value: null, label: "N/I", description: "Ainda não há informação suficiente para pontuar." },
] as const;

const DIMENSIONS_V0_1: DiagnosticDimension[] = [
  {
    id: "strategy",
    title: "Clareza estratégica",
    eyebrow: "01",
    description: "Objetivos, escolhas e prioridades que orientam decisões.",
    questions: [
      { id: "A1", text: "A empresa possui objetivos estratégicos definidos para os próximos 12 meses?" },
      { id: "A2", text: "As lideranças e pessoas responsáveis conhecem esses objetivos?" },
      { id: "A3", text: "Existe uma ordem clara de prioridade entre os objetivos?" },
      { id: "A4", text: "As decisões relevantes são avaliadas em relação aos objetivos definidos?" },
    ],
  },
  {
    id: "positioning",
    title: "Posicionamento e valor",
    eyebrow: "02",
    description: "Clareza sobre o problema resolvido e o valor percebido.",
    questions: [
      { id: "B1", text: "A empresa consegue explicar com clareza qual problema resolve?" },
      { id: "B2", text: "Está claro para quem a empresa cria mais valor?" },
      { id: "B3", text: "Existem razões objetivas para o cliente escolher a empresa?" },
      { id: "B4", text: "A comunicação da empresa é coerente com a proposta de valor?" },
    ],
  },
  {
    id: "market",
    title: "Clientes e mercado",
    eyebrow: "03",
    description: "Conhecimento de clientes, alternativas e mudanças do mercado.",
    questions: [
      { id: "C1", text: "A empresa possui uma definição compartilhada de seus principais públicos?" },
      { id: "C2", text: "Há conhecimento suficiente sobre necessidades e critérios de compra?" },
      { id: "C3", text: "A empresa acompanha mudanças relevantes no mercado e na concorrência?" },
      { id: "C4", text: "As decisões de oferta são baseadas em evidências de clientes?" },
    ],
  },
  {
    id: "marketing",
    title: "Marketing e comunicação",
    eyebrow: "04",
    description: "A conexão entre objetivos, canais, mensagens e resultados.",
    questions: [
      { id: "D1", text: "Existe um objetivo definido para as ações de marketing?" },
      { id: "D2", text: "Os canais são escolhidos de acordo com o público e o objetivo?" },
      { id: "D3", text: "A empresa acompanha quais ações geram atenção, oportunidade ou resultado?" },
      { id: "D4", text: "Há consistência entre mensagem, oferta, canais e experiência entregue?" },
    ],
  },
  {
    id: "sales",
    title: "Vendas e processo comercial",
    eyebrow: "05",
    description: "Previsibilidade e clareza no caminho entre oportunidade e decisão.",
    questions: [
      { id: "E1", text: "A empresa possui etapas comerciais conhecidas, do primeiro contato ao fechamento?" },
      { id: "E2", text: "Há critérios para qualificar oportunidades?" },
      { id: "E3", text: "A empresa acompanha conversão, ciclo de venda e motivos de perda?" },
      { id: "E4", text: "O processo comercial possui responsáveis e próximos passos definidos?" },
    ],
  },
  {
    id: "operations",
    title: "Processos e execução",
    eyebrow: "06",
    description: "Capacidade de transformar prioridades em iniciativas executáveis.",
    questions: [
      { id: "F1", text: "Os processos críticos estão descritos ou são conhecidos por mais de uma pessoa?" },
      { id: "F2", text: "A equipe possui capacidade e responsabilidades compatíveis com as prioridades?" },
      { id: "F3", text: "A empresa identifica retrabalho, gargalos e dependências relevantes?" },
      { id: "F4", text: "As iniciativas prioritárias têm responsáveis, prazo e recursos previstos?" },
    ],
  },
  {
    id: "metrics",
    title: "Indicadores e decisões",
    eyebrow: "07",
    description: "Dados que ajudam a acompanhar o planejado e decidir melhor.",
    questions: [
      { id: "G1", text: "A empresa acompanha indicadores ligados aos seus objetivos?" },
      { id: "G2", text: "Os dados são atualizados com frequência suficiente para apoiar decisões?" },
      { id: "G3", text: "Existe comparação entre o planejado e o realizado?" },
      { id: "G4", text: "Quando um resultado se desvia, a empresa registra decisão ou ação corretiva?" },
    ],
  },
  {
    id: "evolution",
    title: "Gestão e evolução",
    eyebrow: "08",
    description: "Ritmo de acompanhamento, aprendizagem e adaptação.",
    questions: [
      { id: "H1", text: "A empresa realiza reuniões de acompanhamento com pauta e decisões registradas?" },
      { id: "H2", text: "Os principais riscos e dependências das iniciativas são conhecidos?" },
      { id: "H3", text: "A empresa revisa prioridades quando surgem mudanças relevantes?" },
      { id: "H4", text: "Existe aprendizado documentado após projetos ou iniciativas importantes?" },
    ],
  },
];

export const DIAGNOSTIC_DIMENSIONS: DiagnosticDimension[] = [
  {
    id: "strategy",
    title: "Clareza estratégica",
    eyebrow: "01",
    description: "Objetivos, prioridades e critérios para decidir.",
    questions: [
      { id: "A1", text: "A empresa possui objetivos claros para os próximos 12 meses?" },
      { id: "A2", text: "As pessoas responsáveis conhecem as prioridades e sabem como contribuir?" },
      { id: "A3", text: "Na hora de aceitar projetos, investimentos ou novas ideias, a empresa usa esses objetivos para decidir o que fazer e o que recusar?" },
    ],
  },
  {
    id: "positioning",
    title: "Posicionamento e valor",
    eyebrow: "02",
    description: "Clareza sobre o problema resolvido e o valor percebido.",
    questions: [
      { id: "B1", text: "A empresa deixa claro qual problema resolve e para quem?" },
      { id: "B2", text: "Os clientes reconhecem por que deveriam escolher a empresa?" },
      { id: "B3", text: "O que a empresa divulga (site, redes, apresentações) mostra com clareza o resultado que o cliente recebe?" },
    ],
  },
  {
    id: "market",
    title: "Clientes e mercado",
    eyebrow: "03",
    description: "Conhecimento de clientes, oportunidades e mudanças do mercado.",
    questions: [
      { id: "C1", text: "A empresa sabe quais clientes e públicos são prioritários?" },
      { id: "C2", text: "Conhece as principais necessidades e critérios de decisão desses clientes?" },
      { id: "C3", text: "A empresa ajusta produtos, serviços ou preços a partir do que ouve dos clientes e observa no mercado?" },
    ],
  },
  {
    id: "marketing",
    title: "Marketing e comunicação",
    eyebrow: "04",
    description: "A conexão entre objetivos, canais, mensagens e resultados.",
    questions: [
      { id: "D1", text: "As ações de marketing possuem objetivos claros?" },
      { id: "D2", text: "Os canais e mensagens são escolhidos de acordo com o público e o objetivo?" },
      { id: "D3", text: "A empresa sabe de onde vêm os contatos (indicação, redes, anúncios…) e quais canais trazem mais oportunidades?" },
    ],
  },
  {
    id: "sales",
    title: "Vendas e processo comercial",
    eyebrow: "05",
    description: "Previsibilidade e clareza entre oportunidade e decisão.",
    questions: [
      { id: "E1", text: "O caminho entre o primeiro contato e o fechamento possui etapas claras?" },
      { id: "E2", text: "Existem critérios para priorizar e qualificar oportunidades?" },
      { id: "E3", text: "Depois do primeiro contato, a empresa acompanha quantos fecham, quanto tempo leva e por que alguns não compram?" },
    ],
  },
  {
    id: "operations",
    title: "Processos e execução",
    eyebrow: "06",
    description: "Capacidade de transformar prioridades em execução.",
    questions: [
      { id: "F1", text: "Os processos críticos são conhecidos e não dependem de uma única pessoa?" },
      { id: "F2", text: "A equipe possui capacidade e responsabilidades compatíveis com as prioridades?" },
      { id: "F3", text: "As iniciativas prioritárias têm responsáveis, prazos e recursos definidos?" },
    ],
  },
  {
    id: "metrics",
    title: "Indicadores e decisões",
    eyebrow: "07",
    description: "Dados que ajudam a acompanhar o planejado e decidir melhor.",
    questions: [
      { id: "G1", text: "A empresa acompanha indicadores ligados aos seus objetivos?" },
      { id: "G2", text: "Esses números são atualizados com frequência (semanal ou mensal) para permitir corrigir a rota a tempo?" },
      { id: "G3", text: "Quando há desvios, a empresa registra e acompanha ações corretivas?" },
    ],
  },
  {
    id: "evolution",
    title: "Gestão e evolução",
    eyebrow: "08",
    description: "Ritmo de acompanhamento, aprendizagem e adaptação.",
    questions: [
      { id: "H1", text: "A empresa realiza reuniões com pauta, decisões e responsáveis registrados?" },
      { id: "H2", text: "Os principais riscos e dependências das iniciativas são conhecidos?" },
      { id: "H3", text: "As prioridades são revisadas quando o contexto muda?" },
    ],
  },
];

export const DIAGNOSTIC_VERSION = "v0.2";
export const LEGACY_DIAGNOSTIC_VERSION = "v0.1";

export function getDiagnosticDimensions(version?: string) {
  return version === LEGACY_DIAGNOSTIC_VERSION ? DIMENSIONS_V0_1 : DIAGNOSTIC_DIMENSIONS;
}

export function getQuestionIds(version?: string) {
  return getDiagnosticDimensions(version).flatMap(dimension => dimension.questions.map(question => question.id));
}

export const allQuestionIds = getQuestionIds(DIAGNOSTIC_VERSION);

export function getQuestion(questionId: string, version?: string) {
  for (const dimension of getDiagnosticDimensions(version)) {
    const question = dimension.questions.find(item => item.id === questionId);
    if (question) return { question, dimension };
  }
  return undefined;
}

/* Modo de trabalho -------------------------------------------------------
 * O público principal são empreendedores, profissionais liberais e autônomos,
 * em geral sem equipe. O texto das perguntas e das recomendações se adapta a
 * quem trabalha sozinho; a pontuação é a mesma nos dois modos.
 */
export type WorkMode = "solo" | "team";

export const SECTORS = ["Serviços", "Comércio e varejo", "Indústria", "Tecnologia", "Educação", "Construção e imobiliário", "Alimentação e hospitalidade", "Saúde e bem-estar", "Agronegócio", "Finanças e contabilidade", "Comunicação e marketing", "Outro"] as const;

export const COMPANY_SIZES = [
  "Só eu (autônomo ou profissional liberal)",
  "Eu e ajuda eventual (freelancers ou parceiros)",
  "2–5 pessoas",
  "6–20 pessoas",
  "21–50 pessoas",
  "Mais de 50 pessoas",
] as const;

/** Tamanhos que indicam trabalho individual. "1–5 pessoas" é o valor antigo do cadastro. */
const SOLO_SIZES = new Set<string>([COMPANY_SIZES[0], COMPANY_SIZES[1], "1–5 pessoas"]);

export function workModeFromSize(size?: string | null): WorkMode {
  return size && SOLO_SIZES.has(size) ? "solo" : "team";
}

/** Texto das perguntas (v0.2) para quem trabalha sozinho ou com ajuda eventual. */
export const SOLO_QUESTION_TEXT: Record<string, string> = {
  A1: "Você tem objetivos claros para o seu negócio nos próximos 12 meses?",
  A2: "Suas prioridades estão anotadas e você sabe o que precisa fazer a cada semana para avançar?",
  A3: "Na hora de aceitar um cliente, projeto ou nova ideia, você usa esses objetivos para decidir o que fazer e o que recusar?",
  B1: "Fica claro qual problema você resolve e para quem?",
  B2: "Seus clientes reconhecem por que deveriam escolher você?",
  B3: "O que você divulga (perfil, site, apresentação) mostra com clareza o resultado que o cliente recebe?",
  C1: "Você sabe quais clientes e públicos são prioritários para o seu negócio?",
  C2: "Você conhece as principais necessidades e critérios de decisão desses clientes?",
  C3: "Você ajusta seus serviços, produtos ou preços a partir do que ouve dos clientes e vê no mercado?",
  D1: "Suas ações de divulgação têm objetivos claros?",
  D2: "Você escolhe canais e mensagens de acordo com o público e o objetivo?",
  D3: "Você sabe de onde vêm seus contatos (indicação, Instagram, anúncios…) e qual canal traz mais clientes?",
  E1: "O caminho entre o primeiro contato e o fechamento tem etapas claras para você?",
  E2: "Você tem critérios para decidir quais oportunidades merecem mais atenção?",
  E3: "Depois do primeiro contato, você acompanha quantos fecham, quanto tempo leva e por que alguns não compram?",
  F1: "Suas rotinas principais (atender, entregar, cobrar) estão organizadas, a ponto de não dependerem só da sua memória?",
  F2: "O seu tempo disponível é compatível com as prioridades que você assumiu?",
  F3: "Suas prioridades têm prazo e um espaço reservado na sua agenda?",
  G1: "Você acompanha alguns números ligados aos seus objetivos (faturamento, clientes, ticket)?",
  G2: "Você atualiza esses números com frequência (semanal ou mensal) para corrigir a rota a tempo?",
  G3: "Quando algo sai do esperado, você registra e acompanha o que vai fazer para corrigir?",
  H1: "Você reserva um momento fixo para revisar o negócio e anotar suas decisões?",
  H2: "Você conhece os principais riscos e dependências do seu negócio (saúde, um único cliente, um único canal)?",
  H3: "Você revê suas prioridades quando o contexto muda?",
};

export function questionText(question: DiagnosticQuestion, mode: WorkMode, version?: string) {
  if (mode !== "solo" || version === LEGACY_DIAGNOSTIC_VERSION) return question.text;
  return SOLO_QUESTION_TEXT[question.id] ?? question.text;
}
