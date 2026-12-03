/**
 * Conteúdo do relatório por dimensão e faixa de nota.
 * Faixas: "initial" (< 50), "developing" (50–74), "structured" (>= 75).
 * Linguagem pensada para quem conduz o negócio (proprietário, sócio ou especialista),
 * sem pressupor uma estrutura de liderança.
 */
export type Band = "initial" | "developing" | "structured";

export function bandFor(score: number | null): Band {
  if (score === null || score < 50) return "initial";
  if (score < 75) return "developing";
  return "structured";
}

export type DimensionContent = {
  reading: Record<Band, string>;
  firstStep: Record<Band, string>;
  actions: Record<Band, string[]>;
  signal: string;
  /** Frase curta para cada pergunta com resposta baixa (0 ou 1). */
  weakPoints: Record<string, string>;
  /** Ajustes para quem trabalha sozinho ou com ajuda eventual. */
  solo?: {
    reading?: Partial<Record<Band, string>>;
    firstStep?: Partial<Record<Band, string>>;
    actions?: Partial<Record<Band, string[]>>;
    signal?: string;
    weakPoints?: Record<string, string>;
  };
};

export const REPORT_CONTENT: Record<string, DimensionContent> = {
  strategy: {
    reading: {
      initial: "Os objetivos do negócio ainda não estão definidos de forma que orientem as escolhas do dia a dia. Sem essa referência, oportunidades, demandas e urgências competem pelo mesmo tempo e pelos mesmos recursos, e fica difícil dizer não ao que dispersa.",
      developing: "Existe uma direção, mas ela ainda não funciona como critério para decidir. Os objetivos são conhecidos de forma geral, porém nem sempre estão priorizados, escritos ou ligados às decisões de investimento de tempo e dinheiro.",
      structured: "A direção do negócio está clara e é usada nas decisões. O cuidado agora é revisar os objetivos quando o contexto mudar e garantir que novas oportunidades sejam avaliadas por esse mesmo critério.",
    },
    firstStep: {
      initial: "Escreva até três objetivos para os próximos 12 meses, em ordem de importância, cada um com um resultado que possa ser verificado.",
      developing: "Coloque os objetivos em ordem de prioridade e defina, para cada um, o que deixará de ser feito para que ele avance.",
      structured: "Marque uma revisão trimestral dos objetivos e registre o que mudou no contexto e o que foi decidido.",
    },
    actions: {
      initial: [
        "Definir até três objetivos para 12 meses, com resultado esperado e prazo.",
        "Listar as iniciativas em andamento e classificar cada uma como ligada ou não a esses objetivos.",
        "Pausar ou encerrar ao menos uma iniciativa que não contribui para nenhum objetivo.",
      ],
      developing: [
        "Transformar cada objetivo em uma meta mensurável, com prazo e responsável.",
        "Usar os objetivos como filtro antes de aceitar novos projetos, parcerias ou investimentos.",
        "Comunicar as prioridades a todas as pessoas envolvidas na operação, por escrito.",
      ],
      structured: [
        "Revisar os objetivos a cada trimestre com base em resultados e mudanças de mercado.",
        "Registrar as decisões de prioridade e os motivos, para consultar em decisões futuras.",
        "Avaliar se os recursos (tempo, equipe e verba) estão distribuídos na proporção das prioridades.",
      ],
    },
    signal: "As decisões de investimento e de agenda passam a ser justificadas por um dos objetivos definidos.",
    weakPoints: {
      A1: "Objetivos para os próximos 12 meses ainda não estão definidos com clareza.",
      A2: "As pessoas envolvidas não conhecem as prioridades nem como contribuir com elas.",
      A3: "As decisões importantes não são avaliadas com base nos objetivos.",
    },
  },
  positioning: {
    reading: {
      initial: "A proposta de valor ainda não está clara para o público. Quando não fica evidente qual problema o negócio resolve, para quem e por que ele é a melhor escolha, a decisão de compra tende a ser feita por preço ou por indicação, e a comunicação perde força.",
      developing: "O negócio já tem diferenciais, mas eles ainda não aparecem de forma consistente na mensagem, nos canais e na experiência do cliente. O público percebe parte do valor, não todo.",
      structured: "O posicionamento está claro e é reconhecido pelos clientes. O desafio é manter a coerência entre a promessa comunicada e a entrega real à medida que o negócio cresce.",
    },
    firstStep: {
      initial: "Escreva em uma frase: qual problema o negócio resolve, para quem e por que deve ser escolhido. Teste essa frase com cinco clientes.",
      developing: "Compare a frase de valor com o que está nos canais (site, redes, propostas) e ajuste o que não estiver coerente.",
      structured: "Colete depoimentos recentes de clientes e confira se o motivo de escolha que eles citam é o mesmo que o negócio comunica.",
    },
    actions: {
      initial: [
        "Definir o público prioritário e o principal problema que o negócio resolve para ele.",
        "Escrever a proposta de valor em uma frase e usá-la como base de toda a comunicação.",
        "Listar três motivos concretos pelos quais um cliente deve escolher este negócio e não outro.",
      ],
      developing: [
        "Alinhar perfil, site, propostas e atendimento à mesma proposta de valor.",
        "Transformar os diferenciais em provas: resultados, casos, depoimentos ou números.",
        "Revisar a experiência de entrega para confirmar que ela cumpre o que é prometido.",
      ],
      structured: [
        "Acompanhar como os clientes descrevem o negócio e ajustar a mensagem quando houver diferença.",
        "Avaliar se novos produtos ou serviços reforçam o posicionamento ou o diluem.",
        "Proteger a coerência entre preço, promessa e entrega.",
      ],
    },
    signal: "Clientes novos conseguem explicar, com as próprias palavras, por que escolheram o negócio.",
    weakPoints: {
      B1: "Não está claro qual problema o negócio resolve e para quem.",
      B2: "Os clientes não reconhecem com facilidade por que deveriam escolher o negócio.",
      B3: "A comunicação não corresponde ao valor que é entregue.",
    },
  },
  market: {
    reading: {
      initial: "As decisões sobre público e oferta partem mais da percepção de quem conduz o negócio do que de informações organizadas sobre os clientes. Isso aumenta o risco de investir em produtos, canais ou públicos que não geram retorno.",
      developing: "Existe conhecimento sobre os clientes, mas ele ainda não é registrado nem usado de forma regular para ajustar a oferta, o preço e a comunicação.",
      structured: "O negócio conhece bem seus clientes e usa essas informações para decidir. O próximo passo é antecipar mudanças de comportamento e identificar novas oportunidades antes da concorrência.",
    },
    firstStep: {
      initial: "Converse com cinco clientes atuais e registre: por que compraram, o que quase os fez desistir e o que mais valorizam.",
      developing: "Organize em um só lugar as necessidades, objeções e critérios de compra que aparecem nas conversas com clientes.",
      structured: "Defina uma rotina trimestral de escuta de clientes e de leitura do mercado, com registro das mudanças percebidas.",
    },
    actions: {
      initial: [
        "Definir qual é o público prioritário e descrever suas características.",
        "Registrar as principais necessidades, objeções e critérios de decisão desse público.",
        "Identificar quais clientes geram mais resultado e o que eles têm em comum.",
      ],
      developing: [
        "Criar um registro simples de feedbacks, objeções e pedidos dos clientes.",
        "Usar esse registro para ajustar oferta, preço ou comunicação pelo menos uma vez por trimestre.",
        "Mapear os principais concorrentes e como o público os compara ao negócio.",
      ],
      structured: [
        "Acompanhar sinais de mudança no comportamento dos clientes e no mercado.",
        "Testar novas ofertas com grupos pequenos de clientes antes de lançar.",
        "Revisar periodicamente se o público prioritário continua sendo o mais rentável.",
      ],
    },
    signal: "Mudanças de oferta, preço ou mensagem passam a ser justificadas por informações de clientes.",
    weakPoints: {
      C1: "Os clientes e públicos prioritários ainda não estão definidos.",
      C2: "As necessidades e os critérios de decisão dos clientes não são bem conhecidos.",
      C3: "As informações de clientes e mercado não são usadas para ajustar a oferta.",
    },
  },
  marketing: {
    reading: {
      initial: "As ações de marketing acontecem sem um objetivo definido e sem acompanhamento de resultado. Isso consome tempo e recursos sem que seja possível saber o que traz clientes e o que pode ser interrompido.",
      developing: "Há ações de marketing em andamento, mas nem todas estão ligadas a um objetivo e a um sinal de resultado. Ainda é difícil saber quais canais e mensagens realmente geram oportunidades.",
      structured: "O marketing tem objetivos e acompanhamento. O ganho agora está em melhorar a eficiência dos canais que funcionam e em reduzir os que não trazem retorno.",
    },
    firstStep: {
      initial: "Liste todos os canais e ações de marketing atuais e anote, para cada um, qual objetivo ele deveria cumprir.",
      developing: "Escolha um indicador para cada canal ativo (contatos, agendamentos, vendas) e acompanhe por 30 dias.",
      structured: "Compare custo e resultado de cada canal e redistribua tempo e verba para os que trazem mais retorno.",
    },
    actions: {
      initial: [
        "Definir um objetivo principal para o marketing (gerar contatos, vender, fortalecer a marca).",
        "Concentrar esforço em um ou dois canais onde o público prioritário está.",
        "Criar uma forma simples de registrar de onde vem cada novo contato ou cliente.",
      ],
      developing: [
        "Ligar cada canal ativo a um objetivo e a um indicador de resultado.",
        "Ajustar a mensagem de cada canal ao público e ao momento de compra.",
        "Revisar mensalmente quais ações trouxeram oportunidades e quais podem ser pausadas.",
      ],
      structured: [
        "Calcular o custo por oportunidade ou por cliente em cada canal.",
        "Testar variações de mensagem e oferta nos canais de melhor desempenho.",
        "Integrar os dados de marketing com os de vendas para entender o caminho completo do cliente.",
      ],
    },
    signal: "É possível dizer, todo mês, quais canais trouxeram clientes e quanto cada um custou.",
    weakPoints: {
      D1: "As ações de marketing não possuem objetivos claros.",
      D2: "Canais e mensagens não são escolhidos conforme o público e o objetivo.",
      D3: "Não se acompanha quais ações geram oportunidades ou resultados.",
    },
  },
  sales: {
    reading: {
      initial: "O processo de venda depende do esforço e da memória de quem atende. Sem etapas definidas e sem acompanhamento, oportunidades se perdem sem que se saiba por quê, e o faturamento fica imprevisível.",
      developing: "Existe um caminho de venda conhecido, mas ele ainda não é acompanhado com números. Falta clareza sobre conversão, tempo de fechamento e motivos de perda para corrigir o processo.",
      structured: "O processo comercial está organizado e é acompanhado. O próximo passo é usar os dados de conversão e de perda para melhorar abordagem, oferta e previsibilidade.",
    },
    firstStep: {
      initial: "Desenhe as etapas entre o primeiro contato e o fechamento e registre em que etapa está cada oportunidade aberta.",
      developing: "Comece a registrar, em toda venda perdida, o motivo da perda. Em 30 dias, analise os motivos mais frequentes.",
      structured: "Analise a conversão por etapa e escolha uma etapa para melhorar no próximo trimestre.",
    },
    actions: {
      initial: [
        "Definir as etapas da venda e o que precisa acontecer para avançar de uma para a outra.",
        "Registrar todas as oportunidades em uma lista ou planilha com o próximo passo e a data.",
        "Fazer acompanhamento (follow-up) de todo contato que não fechou na primeira conversa.",
      ],
      developing: [
        "Definir critérios para identificar quais oportunidades têm mais chance de fechar.",
        "Acompanhar mensalmente a taxa de conversão e o tempo médio de fechamento.",
        "Registrar os motivos de perda e usar essas informações para ajustar a oferta ou a abordagem.",
      ],
      structured: [
        "Criar uma previsão de vendas com base nas oportunidades abertas e na conversão histórica.",
        "Padronizar a abordagem que mais converte e treinar quem atende.",
        "Revisar o processo quando a conversão de alguma etapa cair.",
      ],
    },
    signal: "Toda oportunidade aberta tem etapa e próximo passo definidos, e os motivos de perda são conhecidos.",
    weakPoints: {
      E1: "O caminho entre o primeiro contato e o fechamento não tem etapas claras.",
      E2: "Não há critérios para priorizar e qualificar oportunidades.",
      E3: "Conversão, tempo de venda e motivos de perda não são acompanhados.",
    },
  },
  operations: {
    reading: {
      initial: "A execução depende de poucas pessoas, muitas vezes de quem conduz o negócio, e as prioridades não têm responsável, prazo e recursos definidos. Isso gera retrabalho, atrasos e limita o crescimento.",
      developing: "A operação funciona, mas parte dos processos ainda depende de pessoas específicas, e nem todas as iniciativas prioritárias têm responsável e prazo claros.",
      structured: "Os processos críticos estão organizados e as iniciativas têm responsáveis. O cuidado é proteger a capacidade de execução quando o volume de trabalho aumentar.",
    },
    firstStep: {
      initial: "Identifique o principal gargalo da operação e defina responsável, prazo e recursos para resolvê-lo.",
      developing: "Documente, em um passo a passo simples, o processo que hoje depende de uma única pessoa.",
      structured: "Avalie se a capacidade da equipe comporta as prioridades dos próximos seis meses e planeje ajustes.",
    },
    actions: {
      initial: [
        "Listar os processos que, se pararem, impedem a entrega ao cliente.",
        "Definir responsável, prazo e recursos para cada iniciativa prioritária.",
        "Separar o que só quem conduz o negócio pode fazer do que pode ser delegado ou automatizado.",
      ],
      developing: [
        "Documentar os processos críticos para reduzir a dependência de uma única pessoa.",
        "Distribuir responsabilidades de acordo com a capacidade real de cada pessoa.",
        "Acompanhar semanalmente o andamento das iniciativas prioritárias.",
      ],
      structured: [
        "Revisar processos para eliminar etapas que não geram valor ao cliente.",
        "Planejar a capacidade da equipe de acordo com as metas de crescimento.",
        "Criar indicadores de qualidade e prazo de entrega.",
      ],
    },
    signal: "As iniciativas prioritárias avançam no prazo, sem depender da presença de uma única pessoa.",
    weakPoints: {
      F1: "Os processos críticos dependem de uma única pessoa.",
      F2: "A capacidade e as responsabilidades da equipe não acompanham as prioridades.",
      F3: "As iniciativas prioritárias não têm responsáveis, prazos e recursos definidos.",
    },
  },
  metrics: {
    reading: {
      initial: "O negócio não acompanha indicadores ligados aos seus objetivos. As decisões são tomadas com base em percepção e experiência, e os desvios só ficam visíveis quando já afetaram o resultado.",
      developing: "Alguns números são acompanhados, mas não com a frequência nem com a ligação aos objetivos necessárias para apoiar decisões. Quando algo sai do esperado, as correções nem sempre são registradas.",
      structured: "Os indicadores apoiam as decisões. O próximo ganho está em reduzir o excesso de informação e concentrar o acompanhamento nos números que realmente mudam escolhas.",
    },
    firstStep: {
      initial: "Escolha de três a cinco indicadores ligados aos objetivos (por exemplo: faturamento, número de clientes, ticket médio) e anote os valores atuais.",
      developing: "Defina a frequência de atualização de cada indicador e reserve um momento fixo para analisá-los.",
      structured: "Revise o painel de indicadores e retire os que não levaram a nenhuma decisão nos últimos três meses.",
    },
    actions: {
      initial: [
        "Definir poucos indicadores, cada um ligado a um objetivo do negócio.",
        "Registrar os valores atuais como ponto de partida para comparação.",
        "Atualizar os números em uma planilha simples, sempre na mesma data.",
      ],
      developing: [
        "Estabelecer metas para cada indicador e comparar o realizado com a meta.",
        "Registrar as ações corretivas quando um indicador sair do esperado.",
        "Usar os indicadores como pauta fixa nas reuniões de acompanhamento.",
      ],
      structured: [
        "Separar indicadores de resultado (o que aconteceu) e de esforço (o que leva ao resultado).",
        "Analisar tendências, e não apenas o número do mês.",
        "Automatizar a coleta dos dados sempre que possível.",
      ],
    },
    signal: "Os desvios são percebidos em até um mês e geram uma ação corretiva registrada.",
    weakPoints: {
      G1: "Não há indicadores ligados aos objetivos do negócio.",
      G2: "Os dados não são atualizados com frequência suficiente para apoiar decisões.",
      G3: "Os desvios não geram ações corretivas registradas e acompanhadas.",
    },
  },
  evolution: {
    reading: {
      initial: "Não existe um ritmo de acompanhamento do que foi decidido. Reuniões, quando acontecem, não registram decisões e responsáveis, e as prioridades não são revistas quando o contexto muda.",
      developing: "Há momentos de acompanhamento, mas eles ainda não têm pauta, registro e regularidade suficientes para transformar conversas em decisões e aprendizados.",
      structured: "O negócio acompanha e ajusta sua estratégia com regularidade. O cuidado é manter o registro de decisões e aprendizados para que o conhecimento não se perca.",
    },
    firstStep: {
      initial: "Marque uma reunião mensal fixa de acompanhamento, com pauta curta e registro das decisões e dos responsáveis.",
      developing: "Padronize a pauta das reuniões: indicadores, andamento das prioridades, riscos e decisões.",
      structured: "Faça uma revisão semestral dos aprendizados registrados e use-os para atualizar as prioridades.",
    },
    actions: {
      initial: [
        "Criar um encontro regular (semanal ou mensal) para acompanhar as prioridades.",
        "Registrar em cada encontro: o que foi decidido, quem é responsável e até quando.",
        "Listar os principais riscos e dependências das iniciativas em andamento.",
      ],
      developing: [
        "Definir uma pauta fixa para os encontros de acompanhamento.",
        "Revisar as prioridades sempre que houver mudança relevante de contexto.",
        "Retomar, no início de cada encontro, as decisões do encontro anterior.",
      ],
      structured: [
        "Registrar aprendizados de cada iniciativa concluída ou interrompida.",
        "Antecipar riscos com base no histórico de decisões e resultados.",
        "Revisar o próprio ritual de acompanhamento para mantê-lo útil e objetivo.",
      ],
    },
    signal: "Cada encontro de acompanhamento termina com decisões, responsáveis e prazos registrados.",
    weakPoints: {
      H1: "As reuniões não têm pauta, decisões e responsáveis registrados.",
      H2: "Os riscos e as dependências das iniciativas não são conhecidos.",
      H3: "As prioridades não são revistas quando o contexto muda.",
    },
  },
};

/** Textos editáveis pela administradora, salvos por diagnóstico. Campos vazios usam o texto automático. */
export type ReportEdits = {
  centralPattern?: string;
  dimensions?: Record<string, { reading?: string; firstStep?: string; actions?: string; signal?: string }>;
  questions?: string;
  specialistNote?: string;
  /** Link do vídeo de devolutiva gravado pela especialista (incluído no diagnóstico). */
  videoUrl?: string;
  /** Demais textos do relatório ajustados pela especialista (títulos, perfil, contexto, prioridades, CTA, metodologia…), por chave. */
  texts?: Record<string, string>;
};

export const DEFAULT_STRATEGIC_QUESTIONS = [
  "Qual decisão, se tomada agora, reduziria mais a dispersão de energia no negócio?",
  "Quais objetivos precisam ser protegidos nos próximos 12 meses, mesmo diante de novas oportunidades?",
  "O que precisa deixar de ser feito para que a prioridade escolhida realmente avance?",
  "Como será possível saber, em 30 ou 90 dias, que o negócio está caminhando na direção certa?",
];

export function parseReportEdits(raw: string | null | undefined): ReportEdits {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" ? value as ReportEdits : {};
  } catch {
    return {};
  }
}

/* Versão para quem trabalha sozinho ------------------------------------- */
const SOLO: Record<string, NonNullable<DimensionContent["solo"]>> = {
  strategy: {
    reading: {
      initial: "Os objetivos do negócio ainda não estão definidos de forma que orientem o seu dia a dia. Quem trabalha sozinho divide a atenção entre atender, entregar, divulgar e administrar; sem uma referência clara, a agenda é tomada pelo que é urgente, e o que faria o negócio crescer fica para depois.",
      developing: "Você tem uma direção, mas ela ainda não funciona como filtro para a sua agenda. Os objetivos existem de forma geral, porém nem sempre estão escritos, em ordem de prioridade e ligados ao que você faz em cada semana.",
      structured: "A direção do negócio está clara e orienta suas escolhas. O cuidado agora é revisar os objetivos quando o contexto mudar e avaliar novas oportunidades por esse mesmo critério, para não assumir mais do que o seu tempo comporta.",
    },
    actions: {
      initial: [
        "Definir até três objetivos para 12 meses, com resultado esperado e prazo.",
        "Listar tudo o que ocupa o seu tempo hoje e marcar o que contribui para esses objetivos.",
        "Escolher uma atividade que não contribui e reduzir ou parar por 30 dias.",
      ],
      developing: [
        "Transformar cada objetivo em uma meta com número e prazo.",
        "Usar os objetivos como filtro antes de aceitar novos projetos, parcerias ou convites.",
        "Deixar as prioridades visíveis (agenda, quadro ou celular) e revisá-las toda segunda-feira, em 15 minutos.",
      ],
      structured: [
        "Revisar os objetivos a cada trimestre com base nos resultados.",
        "Anotar as decisões de prioridade e os motivos, para consultar em decisões futuras.",
        "Conferir se o seu tempo, energia e dinheiro estão indo para as prioridades na mesma proporção.",
      ],
    },
    signal: "A sua agenda da semana reflete os objetivos definidos, e você consegue dizer não ao que não contribui para eles.",
    weakPoints: { A2: "As prioridades não estão anotadas nem traduzidas no que fazer a cada semana." },
  },
  sales: {
    actions: {
      structured: [
        "Criar uma previsão de vendas simples com base nas oportunidades abertas e na conversão dos últimos meses.",
        "Transformar a abordagem que mais converte em um roteiro seu, para repetir sem depender de improviso.",
        "Revisar o processo quando a conversão de alguma etapa cair.",
      ],
    },
  },
  operations: {
    reading: {
      initial: "Tudo passa por você, e as rotinas de atender, entregar e cobrar dependem da sua memória e da disponibilidade do momento. Sem prazos e espaço reservado na agenda para as prioridades, o trabalho do dia consome a energia que seria usada para melhorar o negócio.",
      developing: "As rotinas funcionam, mas parte delas ainda depende de lembrar e improvisar. Nem todas as prioridades têm prazo e um horário garantido na sua agenda, o que faz o que é importante disputar espaço com o que é urgente.",
      structured: "Suas rotinas principais estão organizadas e as prioridades têm espaço na agenda. O cuidado é proteger esse tempo quando a demanda aumentar e decidir o que pode ser simplificado, automatizado ou terceirizado.",
    },
    firstStep: {
      initial: "Reserve na agenda dois blocos fixos por semana, de uma hora cada, só para a sua principal prioridade.",
      developing: "Escreva um passo a passo simples para a rotina que mais consome sua atenção (atendimento, entrega ou cobrança).",
      structured: "Liste as tarefas repetitivas da semana e escolha uma para automatizar, simplificar ou terceirizar.",
    },
    actions: {
      initial: [
        "Listar as rotinas que, se pararem, impedem a entrega ao cliente (atender, entregar, cobrar).",
        "Dar prazo e um horário na agenda para cada prioridade, em vez de encaixar quando sobra tempo.",
        "Separar o que só você pode fazer do que pode ser simplificado, automatizado ou feito por outra pessoa.",
      ],
      developing: [
        "Criar modelos prontos para o que se repete (mensagens, propostas, orçamentos, contratos).",
        "Usar ferramentas gratuitas de agenda, lembretes ou cobrança automática para reduzir o esforço manual.",
        "Revisar a agenda toda semana para proteger os blocos das prioridades.",
      ],
      structured: [
        "Rever as rotinas para eliminar etapas que não geram valor ao cliente.",
        "Avaliar quando faz sentido contratar ajuda pontual para crescer sem sobrecarga.",
        "Acompanhar prazos de entrega e satisfação dos clientes.",
      ],
    },
    signal: "As prioridades avançam toda semana em horários reservados, e as rotinas funcionam mesmo em dias corridos.",
    weakPoints: {
      F1: "As rotinas principais dependem da sua memória e não estão organizadas.",
      F2: "O tempo disponível não comporta as prioridades assumidas.",
      F3: "As prioridades não têm prazo nem espaço reservado na agenda.",
    },
  },
  metrics: {
    actions: {
      developing: [
        "Estabelecer metas para cada número e comparar o realizado com a meta.",
        "Anotar o que você vai fazer quando um número sair do esperado.",
        "Reservar 30 minutos por mês, sempre na mesma data, para olhar os números e decidir um ajuste.",
      ],
    },
  },
  evolution: {
    reading: {
      initial: "Não existe um momento reservado para olhar o negócio de fora. As decisões são tomadas no meio da rotina, sem registro, e as prioridades raramente são revistas quando o contexto muda.",
      developing: "Você revisa o negócio de vez em quando, mas sem um momento fixo nem registro das decisões. Com isso, aprendizados se perdem e ajustes importantes demoram a acontecer.",
      structured: "Você acompanha e ajusta o negócio com regularidade. O cuidado é manter o registro de decisões e aprendizados, para que eles orientem os próximos passos.",
    },
    firstStep: {
      initial: "Marque na agenda um encontro fixo com você mesma(o), de 30 minutos por semana, para revisar prioridades e anotar decisões.",
      developing: "Use sempre o mesmo roteiro na sua revisão semanal: números, andamento das prioridades, riscos e decisões.",
      structured: "Faça uma revisão semestral dos aprendizados anotados e use-os para atualizar as prioridades.",
    },
    actions: {
      initial: [
        "Reservar um momento semanal fixo para revisar o negócio, protegido como um compromisso com cliente.",
        "Anotar em cada revisão: o que foi decidido e até quando.",
        "Listar os principais riscos do negócio (depender de um único cliente, canal ou da sua saúde) e uma forma de reduzir cada um.",
      ],
      developing: [
        "Seguir um roteiro fixo na revisão semanal.",
        "Rever as prioridades sempre que houver mudança relevante (novo cliente grande, queda de vendas, mudança pessoal).",
        "Começar cada revisão retomando as decisões da anterior.",
      ],
      structured: [
        "Registrar os aprendizados de cada iniciativa concluída ou interrompida.",
        "Antecipar riscos com base no histórico de decisões e resultados.",
        "Manter a revisão curta e útil, ajustando o roteiro quando necessário.",
      ],
    },
    signal: "Toda semana termina com decisões anotadas e prazos definidos, mesmo nas semanas mais corridas.",
    weakPoints: {
      H1: "Não há um momento fixo para revisar o negócio e anotar decisões.",
      H2: "Os riscos e as dependências do negócio não são conhecidos.",
    },
  },
};

export type ResolvedContent = { reading: string; firstStep: string; actions: string[]; signal: string; weakPoints: Record<string, string> };

/** Conteúdo final de uma dimensão para a faixa e o modo de trabalho. */
export function contentFor(dimensionId: string, band: Band, mode: "solo" | "team"): ResolvedContent | null {
  const base = REPORT_CONTENT[dimensionId];
  if (!base) return null;
  const solo = mode === "solo" ? SOLO[dimensionId] : undefined;
  return {
    reading: solo?.reading?.[band] ?? base.reading[band],
    firstStep: solo?.firstStep?.[band] ?? base.firstStep[band],
    actions: solo?.actions?.[band] ?? base.actions[band],
    signal: solo?.signal ?? base.signal,
    weakPoints: { ...base.weakPoints, ...(solo?.weakPoints ?? {}) },
  };
}
