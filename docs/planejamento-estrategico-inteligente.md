# Planejamento Estratégico Inteligente — especificação do Produto 2

**Versão do método:** p1.8 · **Data:** 15/12/2026

Produto de maior profundidade da esteira. Transforma um Diagnóstico Estratégico 360º aprovado em um plano estruturado, com matrizes conectadas, plano de ação e relatório. É operado pela consultora (painel administrativo); o cliente recebe um painel simples e o relatório quando o plano é publicado.

O planejamento é contratado em três prazos (trimestral, semestral ou anual). O cliente contrata e paga primeiro; a sessão de clareza, incluída no plano, acontece a partir do 8º dia e confirma ou ajusta o prazo (seção 9).

Nenhuma etapa garante resultado. A eficácia depende da execução e da gestão das ações pela empresa.

## 1. Fluxo e conexões

```
Diagnóstico 360º (aprovado)
   │  forças/fraquezas → SWOT · prioridades → GUT · lacunas e desafio → roteiro
   ▼
Sessão de clareza (transcrição + anotações soltas)
   │  IA organiza em insights com evidência → a consultora aceita ou descarta
   │  cada tipo vai para um destino: SWOT, GUT, Ishikawa, objetivos, portfólio, riscos, perguntas
   ▼
Direção: missão, visão, horizonte, objetivos (até 5) e indicadores (linha de base, meta, prazo)
   ▼
Análise: SWOT · GUT → Ishikawa · BCG + GE-McKinsey (mesmo cadastro de produtos) · Ansoff · RFM · Conteúdo
   │  cada matriz gera sugestões para o mapa de oportunidades
   ▼
Mapa de oportunidades (impacto × esforço) → promover a iniciativa
   ▼
Iniciativas priorizadas → aprovar (exige objetivo) → cria a ação no 5W2H
   ▼
Plano 5W2H + riscos → Roadmap (por objetivo e trimestre) → Painel → Relatório → Publicar
```

Toda informação que entra no plano guarda sua **origem** (diagnóstico, sessão, matriz ou inclusão manual), mostrada como selo em cada item.

## 2. Ponte com o diagnóstico (determinística, sem IA)

Ao abrir o planejamento de um diagnóstico aprovado:

- dimensões com nota ≥ 62 viram **Forças** (peso 3 se ≥ 75); notas < 50 viram **Fraquezas** (peso 3 se < 25);
- as cinco prioridades viram **problemas na GUT**, com gravidade pela nota (< 25 → 5; < 50 → 4; < 75 → 3; demais → 2) e urgência/tendência neutras (3), marcadas como “a validar”;
- o **roteiro da sessão** recebe o desafio declarado, uma pergunta para cada uma das três dimensões mais frágeis e uma pergunta que transforma a expectativa em objetivo mensurável (lacunas e perguntas estratégicas ficam no questionário de validação);
- na prioridade dos problemas (GUT), empates seguem a ordem das prioridades do diagnóstico;
- o plano começa no primeiro dia do mês seguinte; o horizonte é definido pelo prazo contratado (3, 6 ou 12 meses).

## 3. Sessão de clareza e IA

- Materiais: transcrição (.txt, .vtt, .srt, .md ou texto colado), anotações soltas e documentos. Marcas de tempo de legendas são removidas antes da análise. Limite de 90 mil caracteres por análise.
- **Organizar com IA** devolve: leitura da sessão (resumo editável), 8 a 25 insights classificados em 14 tipos — incluindo *necessidade real não dita* e *contradição com o diagnóstico* — cada um com o trecho que o sustenta, e 3 a 8 próximas perguntas.
- **Sugerir perguntas com IA** amplia o roteiro com base no diagnóstico e no que já foi respondido.
- **Gerar rascunho com IA** escreve o resumo executivo a partir dos dados do plano.
- **Validação do diagnóstico (questionário da sessão):** cada relatório passa pela revisão da especialista antes de ser liberado, então cada cliente recebe recomendações individuais. A aba Sessão de clareza repete o relatório exatamente como aquele cliente o recebeu, com todas as edições da revisão, na ordem de leitura:
  - **Visão geral:** índice e perfil, contexto informado (momento, desafio, expectativa), padrão central e cada parágrafo das observações da especialista;
  - **cada dimensão** (prioridades primeiro, com impacto e urgência): leitura e nota, pontos de atenção, “Comece por”, o próximo passo do bloco de prioridades quando a revisão o escreveu diferente, ações recomendadas e o sinal de avanço;
  - **perguntas estratégicas** e **lacunas de informação**.
  Cada item tem um check — *Confere* (leituras e pontos), *Continua igual* (contexto), *Validado* (observações da especialista), *Efetivado* (passos e ações), *Já se vê* (sinal de avanço), *Discutida* (perguntas), *Esclarecida* (lacunas) — e uma observação opcional; há também uma observação geral e o check “Diagnóstico validado com o cliente” (o mesmo exigido para concluir a sessão). O resultado:
  - conta como conversa registrada para concluir a sessão;
  - entra nos prompts da IA (organizar materiais, sugerir perguntas, resumo executivo), incluindo respostas às perguntas e lacunas;
  - gera sugestões no mapa de oportunidades para os passos e ações das dimensões prioritárias que ainda não foram efetivados (origem “Diagnóstico 360º”, com a observação);
  - aparece no relatório do planejamento na seção “O que mudou desde o diagnóstico”.
  Os itens têm chave estável por texto: se a especialista reescrever um item no relatório depois da sessão, ele vira um item novo para validar. O padrão central e os rótulos de impacto e urgência vêm das mesmas funções usadas pelo relatório (`shared/profiles.ts`).
- **Sem repetição:** o questionário não repete a ação que diz o mesmo que o “Comece por” (lista revisada à mão em `ACTIONS_COVERED_BY_FIRST_STEP` e comparação de texto para o que a especialista reescreveu) e abre no filtro **Prioridades** (visão geral e as três primeiras prioridades); o restante fica em “Todos”. O roteiro da sessão tem só uma pergunta por dimensão frágil, mais desafio e expectativa (lacunas e perguntas estratégicas ficam no questionário), e perguntas da IA parecidas com as existentes são descartadas (`newDistinctQuestions`).
- **Aceitar todos de um tipo:** na revisão dos insights, um botão por tipo (Objetivo, Fraqueza, Oportunidade…) aceita de uma vez todos os pendentes daquele tipo, cada um para o seu destino.
- A IA nunca grava direto nas matrizes: todo insight fica pendente até ser aceito. O uso (chamadas, tokens, falhas) é registrado por plano para estimar custo.

## 4. Regras de cálculo

| Ferramenta | Regra |
|---|---|
| GUT | G × U × T (1 a 5 cada; 1 a 125). O maior segue para o Ishikawa. |
| Ishikawa | 6M adaptados: método, pessoas, tecnologia, materiais/oferta, medição, meio/mercado. Causas-raiz marcadas viram sugestões de oportunidade. |
| BCG | Crescimento do mercado ≥ limite (padrão 10% a.a., ajustável) e participação relativa ≥ 1,0 → Estrela; alto/baixa → Interrogação; baixo/alta → Vaca leiteira; baixo/baixa → Abacaxi. Bolha = receita. |
| GE-McKinsey | Média de 4 fatores de atratividade e 4 de força (1 a 5). Faixas: < 2,34 baixa; < 3,67 média; senão alta. Soma das faixas (0–2 cada) ≥ 3 → Investir; = 2 → Seletividade; ≤ 1 → Colher. |
| Ansoff | Produto atual/novo × mercado atual/novo → penetração (risco baixo), desenvolvimento de produto ou de mercado (moderado), diversificação (alto). |
| RFM | Notas 1–5 por quintis da própria base (recência invertida). Nove segmentos com ação recomendada. Só códigos de cliente (LGPD); sem base, a matriz fica vazia — nunca é estimada. |
| Conteúdo | Entreter, Inspirar, Educar, Convencer × etapa do funil; aponta quadrantes e etapas sem cobertura e conteúdos sem objetivo. |
| Oportunidades | Impacto ≥ 3 e esforço < 3 → ganho rápido; impacto e esforço ≥ 3 → grande aposta; ambos < 3 → complementar; senão → evitar por agora. |
| Iniciativas | Prioridade = impacto × urgência × (6 − esforço), de 1 a 125. Aprovar exige objetivo ligado. |
| Riscos | Probabilidade × impacto (1 a 3). ≥ 6 alto; ≥ 3 médio. |
| Prontidão | 20 objetivos definidos + 20 todos com indicador + 20 iniciativa aprovada + 25 × % de ações com responsável e datas + 15 riscos mapeados (no Trimestral, sem gestão de riscos, a nota é proporcional aos outros 85 pontos). Mede completude do plano, não resultado. |

## 5. Linguagem para o cliente

O público é leigo em planejamento. Cada ferramenta aparece com três camadas, definidas num único glossário (`TOOL_GUIDE` em `shared/planning.ts`) que alimenta os cartões de prazo, o painel, o relatório e a área de trabalho:

1. nome simples, que diz o resultado (ex.: "Plano de ação");
2. a pergunta de negócio que a ferramenta responde (ex.: "Quem faz o quê, onde, como, até quando e com quanto?") e uma linha de "como ler";
3. o nome técnico como selo do método (ex.: "Método 5W2H").

| Nome simples | Método |
|---|---|
| Metas e como medir | Objetivos estratégicos e indicadores (KPIs) |
| Forças, fraquezas, oportunidades e ameaças | Matriz SWOT / FOFA |
| Prioridade dos problemas | Matriz GUT |
| Causas dos problemas | Diagrama de Ishikawa |
| Desempenho dos produtos e serviços | Matriz BCG |
| Onde investir | Matriz GE-McKinsey |
| Caminhos de crescimento | Matriz Ansoff |
| Clientes que mais valem | Matriz RFM |
| Plano de conteúdo | Matriz de marketing de conteúdo |
| Oportunidades priorizadas | Matriz impacto × esforço |
| Projetos prioritários | Priorização de iniciativas |
| Plano de ação | Método 5W2H |
| Cronograma | Roadmap |
| Riscos e como preveni-los | Matriz de probabilidade × impacto |

Nos cartões de prazo, cada entregável tem "o que é isso?" com a explicação. O relatório abre cada seção com a pergunta e o "como ler" e termina com o quadro "Métodos usados neste planejamento". Na área de trabalho, o menu mostra o nome simples com o nome técnico embaixo.

## 5.1 Painel de decisão, etapas e relatório

**Painel** (`client/src/components/planning/dashboard.tsx`, regras em `shared/planDecisions.ts`):
- **Uma decisão de cada vez** no topo (só para a consultora), na ordem em que travam o plano: projeto aprovado que passa do fim do prazo (adiar para o próximo plano ou encurtar até o fim), meta sem indicador (abre Metas), projeto proposto aguardando aprovação (aprovar ou agora não) e ações sem responsável ou data (abre o plano de ação). Cada opção mostra o impacto antes do clique: investimento, meses que passam a caber ou a estourar o limite de horas e número de projetos. “Decidir depois” passa para a próxima. Cada escolha entra no histórico de decisões (`decisionLog`).
- **Projetos**: ordem de ataque (prioridade = impacto × urgência × facilidade) com cronograma do período, ou visão por investimento (barra empilhada e participação de cada projeto); clicar num projeto abre o detalhe ao lado (meta, quem, quando, custo, prioridade, por que importa, primeiro passo, origem).
- **“Cabe na agenda?”**: horas por mês pedidas pelas ações aprovadas (campo “Horas por mês” em cada ação), empilhadas por projeto, contra as horas disponíveis por mês (`capacityHours`, editável no próprio gráfico). Meses acima do limite ficam destacados.
- **Trajetória das metas**: para cada meta com valor de hoje e alvo em número (“R$ 25 mil”, “25.000”, “40k”…), a linha mês a mês até o prazo, com o crescimento necessário por mês.
- **Metas do plano** (quadro escuro): quantas metas estão decididas (projetos aprovados, execução ainda não começou), em execução (alguma etapa começou) e concluídas (todas as etapas feitas), mais as que ainda estão sem projeto aprovado (`goalProgress` em `shared/planProgress.ts`).
- **Roadmap das metas**: uma faixa por meta com a situação, o progresso das etapas e os projetos no tempo (parte preenchida = etapas feitas, contorno vermelho = etapa atrasada, linha de hoje); clicar numa meta destaca só ela.
- Os demais pontos de atenção ficam numa lista recolhível.

**Execução gamificada** (`shared/planProgress.ts`, `client/src/components/planning/execution.tsx`):
- **Pontos**: 10 por etapa concluída, +5 se dentro do prazo, +20 por projeto entregue e +50 por meta alcançada. Seis níveis (Largada, Em movimento, Ritmo firme, Tração, Alta performance, Plano cumprido), sequência de semanas seguidas com etapa concluída e sete conquistas (Primeiro passo, Em dia, Constância, Projeto entregue, Meio do caminho, Meta alcançada, Plano cumprido). Cada etapa guarda o dia em que foi concluída (`doneAt`).
- **Quem marca**: o cliente, no painel dele, e a consultora, no cronograma e no plano de ação. O cliente usa `planning.setActionStatus` (só o dono do plano publicado ou a administradora), que muda apenas a situação da etapa, relendo o plano e gravando com controle de revisão. Se a consultora estiver com a área de trabalho aberta, recarrega a página para ver as marcações do cliente.
- **Cronograma**: placar (nível, pontos, semanas seguidas, etapas feitas e conquistas), próximas missões com “Concluir +15” e calendário mensal com cada etapa no dia do prazo. A linha do tempo das metas fica na segunda visão.
- **Agenda**: “Levar para minha agenda” baixa um arquivo .ics (Google, Outlook, iPhone) com um evento de dia inteiro no prazo de cada etapa aberta e lembrete na véspera; cada etapa também tem “Google Agenda”. Se as datas mudarem, o cliente baixa de novo.
- **Plano de ação**: tabela por projeto com filtro por situação e projeto, busca, situação editável na linha, responsável e datas editáveis direto na tabela e o restante (por quê, como, onde, quanto, horas, recursos) ao expandir a etapa. Campos faltando ficam em amarelo.
- **Riscos**: matriz 3×3 de chance × impacto colorida (verde, âmbar, vermelho) com os riscos numerados; clicar num risco abre a edição e clicar numa casa o move. Avisa quando há risco alto sem prevenção ou responsável.

**Painel do cliente** (`client/src/components/planning/clientDashboard.tsx`): enxuto, sem investimentos detalhados, carga de horas, alertas nem histórico de decisões (ficam com a consultora). Mostra, nesta ordem:
- **Para onde vamos**: a meta principal, o prazo e os meses do plano (“Mês 2 de 6”).
- **O que fazer agora**: as 3 próximas etapas (travadas e atrasadas primeiro, depois as em andamento e as que vencem antes), com quem faz, até quando, a situação e os botões “Concluir” (com os pontos que rende) e “Comecei”.
- **Placar**: nível, pontos, semanas seguidas, etapas feitas e conquistas.
- **Mapa das metas**: um caminho mês a mês até a chegada, com o trecho já percorrido e “Você está aqui”; cada projeto é uma parada no mês em que termina (concluído em verde, contorno vermelho se tem etapa atrasada). Escolher uma meta acende só os projetos dela e mostra o valor-alvo na chegada; tocar numa parada abre a meta, as etapas feitas, os meses, o responsável e o próximo passo. No celular o mapa rola para o lado.
- **Calendário** com “Levar para minha agenda” e o botão para o relatório completo.

**Área de trabalho**: com o plano liberado, uma faixa de etapas (Escuta, Direção, Análise, Decisão, Execução) mostra progresso e pendências de cada uma, e o cartão “Próxima ação” leva para onde ela se resolve. O menu lateral mostra só as ferramentas da etapa atual, além de Painel e Relatório.

**Etapa Decisão** (`client/src/components/planning/decision.tsx`):
- **Caixa de sugestões**: as ideias vindas do diagnóstico e das ferramentas aparecem como cartões curtos (origem, quadrante previsto, observação da sessão e “+N pendências do mesmo tema” recolhidas), com filtro por origem, “Levar ao mapa”, “Ignorar” (guardado em `dismissedSuggestions`; ignorar uma recomendação do diagnóstico ignora também as pendências do mesmo tema), “Levar todas” e “Rever ignoradas”.
- **Mapa de oportunidades**: contagem por quadrante (Fazer já, Planejar, Se sobrar tempo, Adiar) e a matriz resultado × esforço em 5×5 com bolinhas numeradas; clicar numa bolinha abre o detalhe ao lado (ajuste das notas, origem, contexto recolhido e “Transformar em projeto”), e clicar numa casa do mapa move a ideia selecionada.
- **Projetos prioritários**: vagas do plano preenchidas, investimento aprovado e quantos aguardam decisão; lista em “Para decidir”, “Aprovados” e “Deixados para depois”, cada linha com meta ligada, medidores de impacto, urgência e facilidade e a nota. Sem meta ligada, o botão vira “Escolher meta”; os campos de edição abrem só ao expandir a linha.

**Objetivos citados na sessão**: além dos que a IA encontrou, a consultora pode incluir outro objetivo pelo campo da própria caixa; cada um pode virar objetivo (“Usar”) ou sair da lista.

**Etapa Análise** (`client/src/components/planning/analysis.tsx`): toda matriz abre com o cartão “Leitura rápida”, que diz em uma frase o que ela mostra, e traz o gráfico como peça principal; os campos de edição só aparecem ao clicar no item.
- **SWOT**: estratégia sugerida pelo cruzamento dos pesos (Ofensiva, Proteção, Reforço ou Sobrevivência), barras de forças × fraquezas e oportunidades × ameaças e a matriz com eixos Ajuda/Atrapalha × Interno/Externo; fraqueza vira problema na GUT pelo detalhe do item.
- **GUT**: o problema a atacar primeiro, quantos são críticos e quantos falta validar; gráfico gravidade × urgência com o tamanho da bolha pela tendência e as zonas Atacar já, Planejar, Resolver rápido e Acompanhar; ranking com medidores de G, U e T e barra da nota colorida por gravidade (crítico ≥ 64, alto ≥ 27, moderado).
- **Ishikawa**: problemas em abas, espinha de peixe com as seis áreas acima e abaixo da linha até o efeito, causas como etiquetas (clique marca causa-raiz) e a leitura com as causas-raiz a resolver.
- **BCG**: participação da receita por quadrante, alertas de portfólio (nada em crescimento, receita em produtos para rever, dependência de produtos maduros), quadrantes coloridos e detalhe do produto ao clicar na bolha, onde também se editam receita, crescimento e participação.
- **GE-McKinsey**: onde colocar recursos e onde tirar o pé, contagem por estratégia, matriz 3×3 com cada produto posicionado pela nota dentro da faixa e barras de mercado e força; as notas dos fatores abrem ao expandir o produto.
- **Ansoff**: termômetro do risco médio dos caminhos e quadrantes coloridos pelo risco.
- **RFM**: o grupo que concentra a receita, ticket por cliente e quanto da receita está em clientes que estão se afastando; cada grupo compara % de clientes × % de receita, com a ação.
- **Conteúdo**: funil com a quantidade por etapa, lacunas (frente sem conteúdo, etapa vazia, conteúdo sem meta) e a matriz Atrai/Converte × Emocional/Racional.

**Relatório**: capa, índice clicável, “O plano em 30 segundos” e quatro capítulos na ordem de uso, cada ferramenta com o passo, a pergunta, como ler, o desenho e uma frase do que ele diz:
1. **Ponto de partida**: notas do diagnóstico com as áreas que o plano ataca, o que a sessão confirmou e revelou, e as metas com “hoje → meta” e a trajetória.
2. **Análise**: SWOT, GUT (gráfico), Ishikawa (espinha de peixe), BCG com o selo da GE-McKinsey, Ansoff, RFM e conteúdo, todas desenhadas.
3. **Decisão**: matriz impacto × esforço e a tabela de projetos prioritários (ordenar por prioridade, início ou investimento; clicar abre as etapas), com a divisão do investimento.
4. **Execução**: roadmap das metas, tabela do plano de ação (filtro por situação e projeto; clicar mostra por quê, como e onde), calendário com o arquivo para a agenda e matriz de riscos.
Blocos repetidos foram unidos: notas do diagnóstico e “onde o plano atua” viraram um gráfico, “o que fazer primeiro”, “onde investir”, projetos e investimento viraram a tabela de projetos, e metas e trajetórias ficaram num só bloco.

## 6. Quem executa, serviços e cardápio de oportunidades

A jornada tem três fases: Diagnóstico 360º → Planejamento (trimestral, semestral ou anual, com a sessão de clareza) → Acompanhamento, que mantém o plano vivo. No acompanhamento o cliente escolhe: seguir sozinho com o plano, contratar a gestão/acompanhamento ou, eventualmente, mentorias de alinhamento. Nenhum serviço tem perfil de agência (execução de mídia, gestão de redes, identidade visual).

**Quem executa cada projeto** (`execution` da iniciativa, `executionLabel` em `shared/planning.ts`): **Equipe do cliente**; **Consultoria**, com um serviço da lista abaixo; ou **Parceiro indicado**, com o nome do parceiro (fornecedor especializado que executa o que não é da consultoria). O texto entra nas etapas do plano de ação e no relatório.

**Serviços da consultoria** (`SERVICE_MENU`, decidido em 16/12/2026):
- Acompanhamento: Gestão Estratégica e Acompanhamento; Mentoria de alinhamento.
- Consultoria Personalizada: posicionamento e proposta de valor; precificação; processo comercial; indicadores e painel de gestão; público e jornada do cliente; mercado e concorrência; análise da presença digital; linha editorial e calendário de comunicação.
- Projetos Pontuais: eventos; campanhas e lançamentos; estruturação de processos.
Serviços que saíram da lista (plano de marketing, mídia paga, marca, CRM) aparecem como “serviço a definir” em planos antigos.

**Fase 3 só no painel da consultora** (`PHASE3_VISIBLE_TO_CLIENT = false`, decidido em 16/12/2026, até terminar a estruturação do acompanhamento): a visão do cliente (painel e relatório, `planning.view`) recebe o plano sem “quem executa”, sem serviços da consultoria e sem parceiros (`clientSafePlan`), e o relatório do cliente não traz o convite para o acompanhamento. No relatório da área de trabalho esse convite aparece com o aviso de que só a consultora vê.

**Cardápio de oportunidades** (`shared/actionLibrary.ts`): 58 ações que o cliente executa, em seis tipos de meta (reconhecimento de marca, leads, conversões e vendas, indicações e advocacia, lealdade, comunidade), cada uma com canal (online, presencial ou os dois), indicadores e dica. Origem: planilha “Consultoria Estratégica de Marketing”, aba Plano de Ação, revisada: indicadores completos, ações de produto (varejo ou loja virtual) escondidas por padrão, alerta da Lei 5.768/1971 em sorteios e concursos (autorização da Secretaria de Prêmios e Apostas; alternativa: concurso exclusivamente cultural) e “pedido estruturado de avaliações” sem incentivo. No plano de ação, o botão **Cardápio** de cada projeto abre uma janela (opção B, escolhida em 17/12/2026): no topo, o tipo de meta sugerido pelo título da meta (trocável no seletor) e **três ações recomendadas** em cartões, com canal, o que a ação traz para a meta (`benefit`) e o que medir; abaixo, “Outras ações” numa lista curta, que abre benefício e indicadores ao clicar. “Adicionar ao plano” (ou “+”) cria a etapa com o quê, onde, por quê (indicadores) e como (dica); a ação já incluída aparece como “No plano”. As recomendadas de cada meta ficam em `recommended` (`libraryView` completa com as próximas se alguma for de produto e estiver escondida). Os marcos sazonais do setor da saúde da mesma planilha não foram usados.

## 7. Relatório

Montado a partir dos dados, nos quatro capítulos da seção 5.1 (blocos vazios não aparecem), terminando com os métodos usados e as limitações (o convite para o acompanhamento só aparece para a consultora enquanto a fase 3 não é liberada). Impressão/PDF pelo navegador.

## 8. Dados, acesso e segurança

- Tabelas novas (migração aditiva `0007`): `strategic_plans` (um por diagnóstico, JSON validado, controle de revisão contra gravação concorrente), `plan_sources` (materiais da sessão) e `plan_ai_runs` (uso da IA).
- Edição e IA apenas para administradoras. O cliente vê só o plano da própria conta e só depois de publicado; outros casos respondem “não encontrado”.
- Salvamento automático a cada alteração (≈1,2 s), com aviso ao sair com alterações pendentes e bloqueio se o plano foi alterado em outra aba.

## 9. Prazos, contratação e liberação

**Sequência obrigatória (desde 15/12/2026):** diagnóstico aprovado → o cliente escolhe o prazo, aceita as condições e paga → sessão de clareza a partir do 8º dia após o pagamento (validar o diagnóstico, alinhar objetivos, registrar a conversa) → decisão sobre o prazo (manter, upgrade ou downgrade) → planejamento liberado para construir → publicação. Até a sessão ser concluída ficam abertos apenas o diagnóstico, a aba Contratação, a sessão de clareza e o alinhamento de objetivos. A sessão de clareza está incluída no valor do plano.

**Condições aceitas no pagamento** (`PLAN_TERMS` em `shared/planAdjustment.ts`; o cliente marca “Li e concordo”, e a data fica gravada em `termsAcceptedAt`):
- 7 dias corridos de arrependimento, contados do pagamento, com reembolso integral (art. 49 do CDC).
- A sessão acontece a partir do 8º dia (00h de Brasília; o dia do pagamento é o 1º). O cliente agenda logo depois de pagar, mas só com horários a partir dessa data: a plataforma recusa um horário anterior informado na Minha área. No Google Agenda, configure a antecedência mínima de 7 dias na página de agendamento para que ela também não ofereça horários antes disso. Planos de teste não esperam. Objetivo: quem desiste dentro do prazo legal recebe o dinheiro de volta antes de qualquer entrega.
- **Ajuste de prazo (exclusivo do painel admin, o cliente não vê na plataforma):** na sessão a consultora confirma o prazo ou registra outro como sugestão, combina com o cliente e registra a resposta. **Upgrade:** o cliente paga só a diferença (preço do novo prazo nas condições da data do pagamento − valor pago), por um link próprio do Mercado Pago (`plano-ajuste:<id>:<prazo>`). **Downgrade:** a diferença vira crédito em serviços de marketing por 6 meses (padrão) ou, se o cliente preferir, é devolvida (a consultora devolve pelo Mercado Pago e marca “devolvido”).
- O ajuste é sempre uma sugestão: o cliente pode manter o prazo contratado. A consultora registra a resposta (manter, crédito, devolução) ou envia o link da diferença; também pode cancelar a sugestão. As condições mostradas ao cliente na contratação falam só do arrependimento e da sessão no 8º dia.
- Enquanto a sugestão aguarda a resposta, as ferramentas já abrem no prazo atual; publicar só depois da resposta. Para o cliente, o cartão mostra “Seu planejamento está em construção”.

Observação: o direito de arrependimento não pode ser afastado por contrato; a sessão no 8º dia apenas evita entregar antes do fim do prazo. Confirmar a redação das condições com um advogado.

Planos antigos (sessão feita antes de pagar, etapa `contratacao` sem pagamento) continuam funcionando: ao pagar, são liberados direto.

| Prazo | Preço (lançamento até 31/12/2026) | Ferramentas | Objetivos | Indicadores por objetivo | Iniciativas aprovadas | Roadmap |
|---|---|---|---|---|---|---|
| Trimestral (3 meses) | R$ 1.997 (R$ 1.597) | SWOT, GUT, Ishikawa, mapa de oportunidades, 5W2H | até 2 | 1 | até 5 | mensal |
| Semestral (6 meses) | R$ 3.297 (R$ 2.697) | + BCG, Ansoff, marketing de conteúdo e gestão de riscos | até 3 | 2 | até 8 | mensal |
| Anual (12 meses) | R$ 4.997 (R$ 3.997) | + GE-McKinsey e RFM | até 5 | 3 | até 12 | por trimestre |

Pagamento pelo Mercado Pago (até 3x sem juros e Pix). O horizonte do plano passa a ser o prazo contratado. Ferramentas fora do prazo aparecem com cadeado e indicam o plano que as inclui. Os limites são aplicados na tela, na aprovação de iniciativas e na publicação (o servidor recusa publicar um plano que excede o prazo ou que não foi pago). A sessão de clareza está incluída no valor do plano.

**Regras de preço** (`quotePlanPrice` em `shared/planning.ts`, sempre calculadas no servidor):
- Até 31/12/2026 23h59 (Brasília) vale o preço de lançamento: R$ 1.597 / R$ 2.697 / R$ 3.997.
- A partir de 01/01/2027, quem contrata até 30 dias depois da liberação do diagnóstico (primeira aprovação registrada) tem desconto de R$ 197 em qualquer prazo: R$ 1.800 / R$ 3.100 / R$ 4.800.
- Os benefícios não se somam: vale o lançamento enquanto ele durar.
- Os cartões mostram o preço cheio riscado quando há benefício, com o selo de % OFF (arredondado para baixo: 20% / 18% / 20% no lançamento; 9% / 5% / 3% com o desconto do diagnóstico) e o valor economizado, o valor equivalente por mês, o motivo e a data-limite, e destacam o Semestral como “Mais escolhido”.
- O pagamento é aceito se o valor pago for igual ou maior que o preço calculado na data de criação do pagamento.
- O plano premium com acompanhamento mensal fica para o Produto 3.

**Agendamento da sessão de clareza:** depois do pagamento, o cliente vê na Minha área o cartão da sessão. O cartão “Agende sua sessão de clareza” aparece logo após o pagamento; o botão “Escolher meu horário” abre a página de agendamento do Google Agenda da consultora (secret `CLARITY_BOOKING_URL`, aceita links `calendar.app.google`, `calendar.google.com` ou Calendly), e o cliente informa na plataforma a data escolhida, que aparece na aba Contratação. O fim do relatório do diagnóstico convida para contratar (“Montar meu planejamento” → `/app#planejamento`).

**Fim do prazo:** o plano termina no último dia do horizonte (início + 3, 6 ou 12 meses). Ações aprovadas que passam dessa data geram alerta no painel e aviso no 5W2H. A aba se chama “Plano de ação” (ou “Plano de ação e riscos” quando o prazo inclui riscos).

**Quem escolhe:** o cliente escolhe o prazo e paga na Minha área, depois do relatório do diagnóstico; a consultora também pode gerar o link na aba Contratação. Diagnósticos de teste podem ser registrados sem cobrança (contratação e upgrade). A referência do pagamento é `plano:<id>:<prazo>` (contratação) ou `plano-ajuste:<id>:<prazo>` (diferença do upgrade); o pagamento é reconsultado na API do Mercado Pago e o valor pago precisa ser igual ou maior que o esperado. **Cupons do Mercado Pago não são aceitos** (vale também para o diagnóstico): um pagamento com `coupon_amount`, `campaign_id` ou `coupon_code` não libera o acesso, e a responsável recebe um e-mail para liberar manualmente ou devolver o valor. Só os cupons criados na plataforma valem.

## 10. Modo teste (somente admin)

**Situação:** liberado para os clientes em 15/12/2026 (`PLANNING_CLIENT_ENABLED=true` cadastrado e publicado). O texto abaixo descreve como o modo teste funciona caso o segredo seja retirado.

Enquanto o secret `PLANNING_CLIENT_ENABLED` não existir ou for diferente de `true`, o produto fica restrito às administradoras (que também veem os cartões de agendamento e de escolha do prazo nos próprios diagnósticos de teste): o cliente não vê o cartão na Minha área, o endereço `/planejamento/:id` responde “não encontrado” para ele e o botão de publicar fica desativado (o servidor também recusa). A administradora continua podendo pré-visualizar a visão do cliente. Para liberar: cadastrar `PLANNING_CLIENT_ENABLED=true` no Manus e republicar.

## 11. Rotas

- `/admin` → botão “Iniciar/Abrir planejamento” nos diagnósticos aprovados.
- `/admin/planejamento/:id` → área de trabalho da consultora.
- `/planejamento/:id` → painel e relatório do cliente (ou pré-visualização para administradoras).
- `/app` → cartão da jornada do planejamento: contratar (prazos + condições) → sessão (agendar com horários a partir do 8º dia / agendada) → “Seu planejamento está em construção” → “Seu plano estratégico está disponível” quando publicado. O crédito em serviços ativo aparece no mesmo cartão.
- Funil de leads: nova etapa “Contratou · falta agendar a sessão”, com mensagem que convida a agendar e informa a partir de quando há horários.

## 12. Jornada rastreável e convite para o planejamento

Decidido em 17/12/2026: toda a jornada do cliente dentro da plataforma é registrada em `journey_events` (migração `0015`), um registro por passo, com pessoa, diagnóstico, plano, origem e data (`shared/journey.ts`, `server/journey.ts`). Administradoras não geram eventos; diagnósticos de teste não geram os eventos de servidor ligados a eles.
- **Gravados no servidor:** começou e concluiu o questionário, viu o resultado inicial, contratou o relatório (Mercado Pago ou cupom), recebeu e abriu o relatório, abriu o pagamento do planejamento, contratou o planejamento, agendou e fez a sessão de clareza, recebeu e abriu o plano, concluiu etapas. Aberturas de página contam de novo só depois de 30 minutos.
- **Vindos da tela** (`journey.track`, só estes nomes): clique para conhecer o planejamento (com a origem: topo da Minha área, fim do relatório ou barra flutuante do relatório), prazo escolhido, agenda da sessão aberta e etapas levadas para a agenda.
- **Painel (Visão geral), reorganizado em 17/12/2026 para tirar repetições:** cinco números no topo (Cadastros, Relatórios contratados com barrinhas dos últimos 6 meses, Receita, Para analisar e Contatos para hoje; os dois últimos são clicáveis e filtram a lista). Um único “Funil da jornada” com abas Diagnóstico e Planejamento: cada passo mostra quantas pessoas chegaram, a taxa sobre o passo anterior, o destaque “maior perda” e, à direita, quantas pararam ali, com clique que filtra o acompanhamento de leads. Na aba Planejamento entram também os passos depois da sessão (sessão feita, plano recebido, etapa concluída). Ao lado, “Viram o resultado e não compraram” ou “Clicaram e não compraram” com os nomes, e “De onde vêm os cliques”. O acompanhamento de leads trocou os 12 cartões por um seletor de etapa e deixou de repetir a linha de marcos.
- **Funil de leads:** novas etapas “Interesse no planejamento” (clicou e não abriu o pagamento) e “Abriu o pagamento” (não concluiu), com mensagem pronta para tirar dúvidas.
- **Convite mais visível:** para quem tem o diagnóstico liberado e ainda não contratou, a Minha área fica focada no próximo passo: um único bloco em destaque (“Seu diagnóstico está pronto. Vamos montar o seu plano?”, os três passos e o botão “Montar meu planejamento”), com avaliações e dados da empresa recolhidos em “Minhas avaliações e dados da empresa”; o cartão de escolha do prazo só aparece depois desse clique (ou quando a pessoa chega pelo botão do relatório, com `#planejamento`), e a página rola até ele; no relatório, além do convite no fim, aparece uma barra flutuante “Próximo passo” depois do início da leitura, que some quando o convite do fim está na tela e pode ser fechada.

## 13. Fora desta versão

Ajuste de prazo fora da sessão de clareza (depois do plano liberado), uso do crédito em serviços direto na plataforma (hoje é controlado pela consultora), cupons para o planejamento, importação de .docx/.pdf (exportar como .txt), gravação de áudio com transcrição automática dentro da plataforma, edição colaborativa pelo cliente e acompanhamento planejado × realizado (Produto 3).
