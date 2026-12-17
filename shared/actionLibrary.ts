/*
 * Cardápio de oportunidades: ações de marketing e relacionamento que o cliente executa
 * para mover cada tipo de meta. Base: planilha "Consultoria Estratégica de Marketing"
 * (aba Plano de Ação), revisada em 16/12/2026: indicadores completos, ações de produto
 * marcadas, alertas legais nos sorteios e concursos e "pedido de avaliações" sem incentivo.
 * As ações são do plano do cliente: quem executa é a equipe dele ou um parceiro indicado.
 */

export type LibraryChannel = "online" | "offline" | "ambos";

export type LibraryAction = {
  id: string;
  title: string;
  channel: LibraryChannel;
  /** Como medir: entra na etapa do plano. */
  kpis: string;
  /** Dica de execução ou ponto de atenção. */
  tip: string;
  /** Em uma frase, o que a ação traz para a meta (cartões de recomendação). */
  benefit: string;
  /** Só faz sentido para quem vende produtos (varejo ou loja virtual). */
  products?: boolean;
};

export type LibraryGoal = { id: string; label: string; question: string; keywords: string[]; /** As três ações mostradas primeiro, em destaque. */ recommended: [string, string, string]; actions: LibraryAction[] };

export const CHANNEL_LABELS: Record<LibraryChannel, string> = { online: "Online", offline: "Presencial", ambos: "Online e presencial" };

const PRIZE_RULE = "Sorteio ou concurso com prêmio para divulgar a marca depende de autorização prévia da Secretaria de Prêmios e Apostas (Lei 5.768/1971). A alternativa sem autorização é o concurso exclusivamente cultural, sem sorteio e sem exigir compra.";

export const ACTION_LIBRARY: LibraryGoal[] = [
  {
    id: "reconhecimento", label: "Reconhecimento de marca", question: "Mais pessoas certas conhecerem o negócio",
    keywords: ["marca", "reconhec", "visibil", "conhec", "autoridade", "alcance", "presença", "notoriedade"],
    recommended: ["rec-educativo", "rec-anuncios-instagram", "rec-cobranding"],
    actions: [
      { id: "rec-anuncios-instagram", benefit: "Leva a marca a quem ainda não a conhece, com público escolhido a dedo.", title: "Campanha de anúncios no Instagram", channel: "online", kpis: "Alcance, impressões, engajamento", tip: "Atenção à segmentação do público para melhorar o desempenho." },
      { id: "rec-influenciadores", benefit: "Empresta a confiança de quem o público local já acompanha.", title: "Parceria com influenciadores locais", channel: "ambos", kpis: "Menções, crescimento de seguidores, visitas ao perfil", tip: "Escolha influenciadores alinhados à identidade da marca." },
      { id: "rec-brindes", benefit: "Mantém a marca presente no dia a dia de quem recebe.", title: "Distribuição de brindes personalizados", channel: "offline", kpis: "Quantidade de interações, feedbacks, contatos gerados", tip: "Brindes úteis no dia a dia geram mais lembrança de marca." },
      { id: "rec-conheca", benefit: "Apresenta história e diferencial de forma clara e repetida.", title: "Campanha \"Conheça nossa marca\"", channel: "ambos", kpis: "Alcance, novos seguidores, visitas ao site", tip: "Conte a história, os valores e o diferencial em poucas mensagens repetidas com consistência." },
      { id: "rec-tiktok", benefit: "Alcança um público novo de forma rápida, quando combina com a marca.", title: "Desafio no TikTok", channel: "online", kpis: "Visualizações, participações, compartilhamentos", tip: "Funciona quando o público da marca está no TikTok e o desafio combina com o tom da marca." },
      { id: "rec-display", benefit: "Lembra a marca a quem já demonstrou interesse.", title: "Anúncios de display no Google", channel: "online", kpis: "Impressões, cliques (CTR), visitas ao site", tip: "Use para lembrar a marca a quem já demonstrou interesse; sozinho, raramente gera venda." },
      { id: "rec-patrocinio", benefit: "Associa a marca a um momento que o público valoriza.", title: "Patrocínio de eventos", channel: "ambos", kpis: "Público do evento, contatos gerados, menções", tip: "Prefira eventos frequentados pelo público prioritário e negocie espaço para captar contatos." },
      { id: "rec-cobranding", benefit: "Divide alcance com uma marca que já fala com o mesmo público.", title: "Parcerias de co-branding", channel: "ambos", kpis: "Alcance da parceria, novos clientes vindos do parceiro", tip: "Escolha marcas que falam com o mesmo público sem competir com a sua oferta." },
      { id: "rec-educativo", benefit: "Gera autoridade respondendo às dúvidas reais do cliente.", title: "Criação de conteúdo educativo", channel: "ambos", kpis: "Alcance, salvamentos, tempo de leitura ou visualização", tip: "Responda às dúvidas reais que os clientes trazem antes de comprar." },
      { id: "rec-outdoor", benefit: "Dá presença física e frequente na região de atuação.", title: "Campanha de outdoor", channel: "offline", kpis: "Pessoas impactadas estimadas, buscas pela marca, menções de \"vi no outdoor\"", tip: "Mensagem curta e um único chamado; pergunte aos novos clientes como conheceram a marca." },
      { id: "rec-amostras", benefit: "Deixa o cliente experimentar antes de comprar.", title: "Distribuição de amostras grátis", channel: "offline", kpis: "Amostras entregues, conversão em compra", tip: "Combine a amostra com um convite ou cupom para medir quem volta.", products: true },
      { id: "rec-rp", benefit: "Coloca a marca na imprensa com credibilidade de terceiros.", title: "Ações de relações públicas", channel: "ambos", kpis: "Matérias e menções na imprensa, alcance estimado", tip: "Tenha uma pauta de interesse público, não um anúncio disfarçado." },
    ],
  },
  {
    id: "leads", label: "Gerar mais leads", question: "Mais contatos interessados para a equipe comercial",
    keywords: ["lead", "contato", "prospec", "captar", "captação", "orçamento", "agenda"],
    recommended: ["lead-landing", "lead-webinar", "lead-evento"],
    actions: [
      { id: "lead-landing", benefit: "Transforma visitas em contatos que a equipe pode atender.", title: "Página de captação com oferta exclusiva", channel: "online", kpis: "Taxa de conversão, cliques (CTR), leads gerados", tip: "Teste diferentes chamados e formatos de captura." },
      { id: "lead-evento", benefit: "Reúne interessados e gera conversas qualificadas.", title: "Evento presencial com palestras", channel: "offline", kpis: "Presença, leads captados, interações pós-evento", tip: "Incentive o networking para gerar leads qualificados." },
      { id: "lead-webinar", benefit: "Mostra conhecimento e capta contatos em escala.", title: "Webinar gratuito com perguntas e respostas", channel: "online", kpis: "Inscrições, tempo de permanência, engajamento", tip: "Divulgue com antecedência para atrair público qualificado." },
    ],
  },
  {
    id: "vendas", label: "Conversões e vendas", question: "Transformar mais contatos em clientes",
    keywords: ["venda", "fatur", "receita", "conver", "ticket", "fechamento", "comercial"],
    recommended: ["ven-indicacao", "ven-email", "ven-cupom"],
    actions: [
      { id: "ven-remarketing", benefit: "Recupera quem chegou perto de comprar e desistiu.", title: "Remarketing para quem não concluiu a compra", channel: "online", kpis: "Recuperação de carrinho, retorno sobre investimento em anúncios (ROAS)", tip: "Personalize as mensagens e use prazos reais, sem pressão exagerada.", products: true },
      { id: "ven-indicacao", benefit: "Transforma clientes satisfeitos em canal de venda com custo baixo.", title: "Programa de indicação com benefícios", channel: "ambos", kpis: "Novos clientes por indicação, custo por aquisição", tip: "Ofereça um incentivo atrativo para estimular indicações." },
      { id: "ven-demonstracao", benefit: "Mostra o produto funcionando e tira objeções na hora.", title: "Demonstrações ao vivo de produtos", channel: "offline", kpis: "Taxa de conversão, feedback de clientes", tip: "Escolha locais estratégicos com alto fluxo de pessoas.", products: true },
      { id: "ven-cupom", benefit: "Gera vendas rápidas e mede a resposta do público.", title: "Campanha de cupom de desconto", channel: "ambos", kpis: "Cupons usados, vendas da campanha, ticket médio", tip: "Defina prazo e limite para o desconto não virar preço permanente." },
      { id: "ven-relampago", benefit: "Cria urgência pontual para girar o caixa.", title: "Oferta relâmpago", channel: "ambos", kpis: "Vendas no período, margem da oferta", tip: "Use com pouca frequência para não ensinar o cliente a esperar promoção." },
      { id: "ven-leve2", benefit: "Aumenta o volume por compra e gira o estoque.", title: "Promoção \"Compre 1, leve 2\"", channel: "ambos", kpis: "Unidades vendidas, ticket médio, margem", tip: "Calcule a margem antes: funciona melhor para girar estoque.", products: true },
      { id: "ven-fas", benefit: "Converte seguidores em clientes e mede o que a rede vende.", title: "Ofertas exclusivas para seguidores no Instagram", channel: "online", kpis: "Vendas com o código da oferta, novos seguidores", tip: "Use um código próprio para saber quanto a rede social vendeu." },
      { id: "ven-live", benefit: "Combina demonstração, prova social e oferta no mesmo momento.", title: "Vendas em transmissão ao vivo", channel: "online", kpis: "Audiência, vendas durante a live, ticket médio", tip: "Roteiro com demonstração, prova social e oferta com prazo." },
      { id: "ven-frete", benefit: "Remove uma das maiores barreiras da compra on-line.", title: "Frete grátis por tempo limitado", channel: "ambos", kpis: "Pedidos no período, ticket médio, custo do frete", tip: "Considere um valor mínimo de pedido para proteger a margem.", products: true },
      { id: "ven-email", benefit: "Fala com quem já conhece a marca, no momento certo.", title: "E-mails com ofertas personalizadas", channel: "online", kpis: "Taxa de abertura, cliques, vendas por e-mail", tip: "Separe a base por interesse ou histórico de compra." },
      { id: "ven-pacotes", benefit: "Aumenta o ticket resolvendo uma necessidade completa.", title: "Pacotes com desconto", channel: "ambos", kpis: "Pacotes vendidos, ticket médio", tip: "Monte pacotes que resolvem uma necessidade completa do cliente." },
    ],
  },
  {
    id: "indicacoes", label: "Gerar indicações e advocacia", question: "Clientes recomendando o negócio",
    keywords: ["indica", "recomend", "boca", "advoca", "embaixador", "afiliad", "avaliaç"],
    recommended: ["ind-indique", "ind-avaliacoes", "ind-historias"],
    actions: [
      { id: "ind-indique", benefit: "Faz o cliente satisfeito trazer o próximo cliente.", title: "Campanha \"Indique e ganhe\"", channel: "ambos", kpis: "Indicações recebidas, indicações que viraram clientes", tip: "Recompense quem indica e quem é indicado, com regra simples." },
      { id: "ind-embaixadores", benefit: "Cria um grupo de clientes que defendem a marca.", title: "Comunidade de embaixadores da marca", channel: "online", kpis: "Embaixadores ativos, conteúdos publicados, vendas atribuídas", tip: "Comece com poucos clientes muito satisfeitos e dê acesso antecipado a novidades." },
      { id: "ind-concurso", benefit: "Estimula o público a criar e espalhar conteúdo sobre a marca.", title: "Concurso cultural", channel: "ambos", kpis: "Participações, alcance, novos seguidores", tip: PRIZE_RULE },
      { id: "ind-afiliados", benefit: "Paga só pelas vendas que os parceiros trazem.", title: "Programa de afiliados", channel: "ambos", kpis: "Afiliados ativos, vendas por afiliado, comissão paga", tip: "Defina comissão, prazo de pagamento e regras de divulgação por escrito." },
      { id: "ind-hashtag", benefit: "Reúne e multiplica o que os clientes publicam.", title: "Hashtag exclusiva para compartilhamento", channel: "online", kpis: "Publicações com a hashtag, alcance", tip: "Mostre os melhores conteúdos no perfil da marca para estimular novos." },
      { id: "ind-avaliacoes", benefit: "Aumenta a prova social onde o cliente pesquisa antes de comprar.", title: "Pedido estruturado de avaliações", channel: "online", kpis: "Avaliações novas por mês, nota média", tip: "Peça a avaliação logo após uma boa entrega, com o link direto. Não ofereça nada em troca: as plataformas de avaliação costumam proibir avaliações com incentivo." },
      { id: "ind-kits", benefit: "Surpreende quem já recomenda e reforça o vínculo.", title: "Envio de kits exclusivos para clientes que recomendam", channel: "offline", kpis: "Publicações espontâneas, indicações geradas", tip: "Agradeça a recomendação; não condicione o kit a uma postagem." },
      { id: "ind-historias", benefit: "Mostra resultados reais com a voz do cliente.", title: "Publicações com histórias de clientes", channel: "online", kpis: "Engajamento, contatos gerados a partir das histórias", tip: "Peça autorização por escrito e mostre o antes e depois do problema resolvido." },
      { id: "ind-reconhecimento", benefit: "Valoriza clientes fiéis e inspira os demais.", title: "Reconhecimento público de clientes fiéis", channel: "ambos", kpis: "Engajamento, compras recorrentes", tip: "Peça autorização antes de citar o cliente." },
      { id: "ind-compartilhamento", benefit: "Faz o conteúdo da marca circular entre conhecidos.", title: "Ações de compartilhamento nas redes", channel: "online", kpis: "Compartilhamentos, alcance, novos seguidores", tip: "Facilite: conteúdo pronto para repostar e um motivo claro para compartilhar." },
    ],
  },
  {
    id: "lealdade", label: "Aumentar a lealdade à marca", question: "Clientes voltando a comprar",
    keywords: ["fideli", "lealdade", "reten", "recorr", "recompra", "churn", "permanên"],
    recommended: ["lea-pontos", "lea-feedback", "lea-aniversario"],
    actions: [
      { id: "lea-pontos", benefit: "Dá um motivo concreto para o cliente voltar.", title: "Programa de fidelidade com pontos", channel: "ambos", kpis: "Clientes no programa, taxa de recompra, frequência de compra", tip: "Regra simples de acumular e trocar; deixe o saldo visível para o cliente." },
      { id: "lea-antigos", benefit: "Reconhece quem está há mais tempo com a marca.", title: "Descontos exclusivos para clientes antigos", channel: "ambos", kpis: "Taxa de recompra, ticket médio desses clientes", tip: "Deixe claro que o benefício é um agradecimento pela relação." },
      { id: "lea-presente", benefit: "Fideliza e ainda leva a marca a novas pessoas.", title: "Cartão-presente para clientes fiéis", channel: "ambos", kpis: "Cartões usados, novos clientes vindos do presente", tip: "Funciona também como indicação: o presente pode ser dado a outra pessoa." },
      { id: "lea-mimos", benefit: "Cria um momento memorável e personalizado.", title: "Envio de mimos personalizados", channel: "offline", kpis: "Recompra, feedback, publicações espontâneas", tip: "Personalização vale mais que valor: use o que sabe sobre o cliente." },
      { id: "lea-aniversario", benefit: "Marca presença numa data importante para o cliente.", title: "Ações de aniversário do cliente", channel: "ambos", kpis: "Uso do benefício de aniversário, recompra no mês", tip: "Cadastre a data no primeiro atendimento." },
      { id: "lea-vip", benefit: "Aproxima os melhores clientes da marca.", title: "Convites VIP para eventos da marca", channel: "ambos", kpis: "Presença, compras no evento, NPS", tip: "Eventos pequenos e exclusivos fortalecem a relação." },
      { id: "lea-antecipadas", benefit: "Faz o cliente fiel se sentir prioridade.", title: "Acesso antecipado a lançamentos", channel: "ambos", kpis: "Vendas no pré-lançamento, taxa de adesão", tip: "Dê alguns dias de exclusividade antes do lançamento aberto." },
      { id: "lea-feedback", benefit: "Mostra que a opinião do cliente muda o negócio.", title: "Campanha \"Feedback do cliente\"", channel: "ambos", kpis: "Respostas recebidas, NPS, melhorias implementadas", tip: "Mostre ao cliente o que mudou por causa da opinião dele." },
      { id: "lea-comunidade", benefit: "Cria um espaço de troca que mantém o cliente por perto.", title: "Comunidade exclusiva para clientes", channel: "online", kpis: "Membros ativos, participação, retenção", tip: "Defina um responsável e um ritmo de conteúdo antes de abrir." },
      { id: "lea-prioritario", benefit: "Protege a relação com quem mais compra.", title: "Atendimento prioritário para clientes VIP", channel: "ambos", kpis: "Tempo de resposta, satisfação, retenção dos VIP", tip: "Critério claro de quem é VIP (valor ou frequência de compra)." },
    ],
  },
  {
    id: "comunidade", label: "Engajar a comunidade", question: "Relacionamento contínuo com o público",
    keywords: ["engaj", "comunidade", "relacion", "redes sociais", "seguidor", "interação"],
    recommended: ["com-grupo", "com-bastidores", "com-enquete"],
    actions: [
      { id: "com-grupo", benefit: "Mantém contato direto e frequente com o público.", title: "Grupo exclusivo no WhatsApp ou Telegram", channel: "online", kpis: "Participação, mensagens trocadas, permanência no grupo", tip: "Mantenha a interação ativa com conteúdo relevante." },
      { id: "com-encontros", benefit: "Cria laços fortes que a tela não cria.", title: "Encontros presenciais com clientes", channel: "offline", kpis: "NPS, fidelização, participação", tip: "Eventos criam laços fortes e aumentam a lealdade." },
      { id: "com-enquete", benefit: "Ouve o público e decide com base no que ele quer.", title: "Enquetes nos stories do Instagram", channel: "online", kpis: "Respostas, alcance dos stories", tip: "Use as respostas para decidir conteúdos e ofertas." },
      { id: "com-quiz", benefit: "Engaja e capta contatos entregando algo útil.", title: "Quiz interativo no site", channel: "online", kpis: "Participações, contatos captados, tempo no site", tip: "Entregue um resultado útil em troca do contato." },
      { id: "com-humor", benefit: "Aproxima a marca com leveza, se combinar com o tom.", title: "Conteúdos leves com humor ligados ao tema", channel: "online", kpis: "Compartilhamentos, alcance, novos seguidores", tip: "Só se combinar com o tom da marca; evite temas sensíveis." },
      { id: "com-desafio", benefit: "Estimula participação ativa do público.", title: "Desafios com hashtag no Instagram", channel: "online", kpis: "Participações, publicações com a hashtag, alcance", tip: "Regra simples e prazo curto. Com prêmio, vale a regra dos concursos culturais." },
      { id: "com-aovivo", benefit: "Responde dúvidas em tempo real e gera proximidade.", title: "Perguntas e respostas ao vivo", channel: "online", kpis: "Audiência, perguntas recebidas, contatos gerados", tip: "Recolha perguntas antes para garantir conteúdo." },
      { id: "com-comentarios", benefit: "Transforma publicações em conversa.", title: "Publicações que convidam a comentar", channel: "online", kpis: "Comentários, alcance", tip: "Faça perguntas que o público tenha vontade de responder." },
      { id: "com-bastidores", benefit: "Gera confiança mostrando como o trabalho acontece.", title: "Vídeos de bastidores", channel: "online", kpis: "Visualizações, engajamento", tip: "Mostre processo, equipe e cuidado; gera confiança." },
      { id: "com-votacao", benefit: "Envolve o público nas decisões e já cria demanda.", title: "Votação para novos produtos ou serviços", channel: "online", kpis: "Votos, intenção de compra, vendas do escolhido", tip: "Lance de fato o mais votado e conte isso ao público." },
      { id: "com-historia", benefit: "Dá voz ao cliente e cria identificação.", title: "Campanha \"Compartilhe sua história\"", channel: "ambos", kpis: "Histórias recebidas, engajamento, alcance", tip: "Peça autorização para publicar cada história." },
      { id: "com-sorteio", benefit: "Aumenta o alcance e atrai novos seguidores.", title: "Sorteio para engajamento", channel: "ambos", kpis: "Participações, novos seguidores, alcance", tip: PRIZE_RULE },
    ],
  },
];

/** Tipo de meta mais provável pelo título da meta (a consultora pode trocar na tela). */
export function guessLibraryGoal(objectiveTitle: string): string {
  const text = objectiveTitle.toLowerCase();
  const words = text.split(/[^\p{L}\p{N}]+/u);
  // Palavra que começa com a chave ("vendas" casa com "venda"; "previsibilidade" não casa com "visibil").
  const has = (key: string) => key.includes(" ") ? text.includes(key) : words.some(word => word.startsWith(key));
  let best = ACTION_LIBRARY[0].id;
  let hits = 0;
  for (const goal of ACTION_LIBRARY) {
    const count = goal.keywords.filter(has).length;
    if (count > hits) { best = goal.id; hits = count; }
  }
  return best;
}

export const libraryActionCount = ACTION_LIBRARY.reduce((sum, goal) => sum + goal.actions.length, 0);

/** Recomendadas primeiro (sem as de produto, se o negócio não vende produtos) e as demais. */
export function libraryView(goalId: string, includeProducts: boolean) {
  const goal = ACTION_LIBRARY.find(g => g.id === goalId) ?? ACTION_LIBRARY[0];
  const usable = goal.actions.filter(a => includeProducts || !a.products);
  const recommended = goal.recommended.map(id => usable.find(a => a.id === id)).filter((a): a is LibraryAction => Boolean(a));
  for (const action of usable) if (recommended.length < 3 && !recommended.includes(action)) recommended.push(action);
  const others = usable.filter(a => !recommended.includes(a));
  return { goal, recommended, others, hiddenProducts: goal.actions.length - usable.length };
}
