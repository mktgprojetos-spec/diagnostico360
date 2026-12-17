/*
 * Rastreamento da jornada dentro da plataforma (decidido em 17/12/2026): cada passo relevante
 * do cliente vira um evento em `journey_events`. Os eventos de servidor são gravados nas próprias
 * rotas; os de tela (cliques) chegam por `journey.track`, só com os nomes desta lista.
 * Administradoras não geram eventos, para não poluir as métricas.
 */

export const JOURNEY_EVENTS = {
  // Diagnóstico
  questionario_iniciado: { label: "Começou o questionário", phase: "Diagnóstico", client: false },
  questionario_concluido: { label: "Concluiu o questionário", phase: "Diagnóstico", client: false },
  resultado_visto: { label: "Viu o resultado inicial", phase: "Diagnóstico", client: false },
  diagnostico_pago: { label: "Contratou o relatório completo", phase: "Diagnóstico", client: false },
  relatorio_liberado: { label: "Recebeu o relatório completo", phase: "Diagnóstico", client: false },
  relatorio_visto: { label: "Abriu o relatório completo", phase: "Diagnóstico", client: false },
  // Planejamento
  planejamento_interesse: { label: "Clicou para conhecer o planejamento", phase: "Planejamento", client: true },
  planejamento_prazo_escolhido: { label: "Escolheu um prazo", phase: "Planejamento", client: true },
  planejamento_pagamento_aberto: { label: "Abriu o pagamento do planejamento", phase: "Planejamento", client: false },
  planejamento_pago: { label: "Contratou o planejamento", phase: "Planejamento", client: false },
  sessao_agenda_aberta: { label: "Abriu a agenda da sessão", phase: "Planejamento", client: true },
  sessao_agendada: { label: "Agendou a sessão de clareza", phase: "Planejamento", client: false },
  sessao_concluida: { label: "Fez a sessão de clareza", phase: "Planejamento", client: false },
  plano_publicado: { label: "Recebeu o plano", phase: "Planejamento", client: false },
  // Execução do plano
  plano_visto: { label: "Abriu o plano", phase: "Execução", client: false },
  etapa_concluida: { label: "Concluiu uma etapa do plano", phase: "Execução", client: false },
  agenda_baixada: { label: "Levou as etapas para a agenda", phase: "Execução", client: true },
} as const;

export type JourneyEvent = keyof typeof JOURNEY_EVENTS;
export const JOURNEY_EVENT_NAMES = Object.keys(JOURNEY_EVENTS) as [JourneyEvent, ...JourneyEvent[]];
export const CLIENT_JOURNEY_EVENTS = JOURNEY_EVENT_NAMES.filter(name => JOURNEY_EVENTS[name].client) as [JourneyEvent, ...JourneyEvent[]];

/** De onde veio o clique para o planejamento (para saber qual botão funciona). */
export const INTEREST_SOURCES = {
  minha_area_topo: "Minha área · topo",
  relatorio_final: "Relatório · fim",
  relatorio_flutuante: "Relatório · barra flutuante",
} as const;
export type InterestSource = keyof typeof INTEREST_SOURCES;

/** Passos do funil do planejamento no painel, na ordem. */
export const PLANNING_FUNNEL: JourneyEvent[] = [
  "relatorio_visto", "planejamento_interesse", "planejamento_prazo_escolhido", "planejamento_pagamento_aberto",
  "planejamento_pago", "sessao_agendada", "sessao_concluida", "plano_publicado", "plano_visto", "etapa_concluida",
];
