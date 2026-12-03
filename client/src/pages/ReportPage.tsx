import { Button } from "@/components/ui/button";
import { ArrowLeft, CircleAlert, Printer, Target } from "lucide-react";
import { Redirect, useLocation, useSearch } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { ReviewPending } from "@/components/ReviewPending";
import { AdminScoringPanel } from "@/components/AdminScoringPanel";
import { ClientDataCard } from "@/components/ClientDataCard";
import { SpecialistVideo } from "@/components/SpecialistVideo";
import { ShareResult } from "@/components/ShareResult";
import { GaugeChart, LevelChip, PillarBar, RadarChart } from "@/components/ScoreCharts";
import { LEVELS, PILLARS, getProfile, levelFor, pillarScore } from "@shared/profiles";
import { EditableText, toLines } from "@/components/EditableText";
import { DEFAULT_STRATEGIC_QUESTIONS, bandFor, contentFor, parseReportEdits, type ReportEdits } from "@shared/reportContent";
import { getDiagnosticDimensions, questionText } from "@shared/diagnostic";

type Dimension = {
  id: string;
  title: string;
  description: string;
  score: number | null;
  label: string;
  answered: number;
  total: number;
};

type Priority = {
  dimensionId: string;
  title: string;
  score: number;
  reason: string;
  nextStep: string;
};

const CENTRAL_PATTERNS: Record<string, string> = {
  strategy: "O negócio pode estar executando muitas iniciativas sem uma ordem clara de objetivos para orientar escolhas e renúncias.",
  positioning: "O negócio pode estar tentando falar com todos ao mesmo tempo, o que dilui a proposta de valor e dificulta ser escolhido pelo público certo.",
  market: "As decisões parecem partir mais da percepção interna do que de uma leitura organizada de clientes, necessidades e oportunidades.",
  marketing: "A comunicação pode estar consumindo tempo e recursos sem uma ligação clara entre público, mensagem, canal e resultado esperado.",
  sales: "O crescimento pode estar dependendo do esforço individual na venda, sem um processo comercial que gere previsibilidade.",
  operations: "O negócio tem prioridades relevantes, mas encontra dificuldade para transformá-las em iniciativas com responsáveis, prazos e capacidade de execução.",
  metrics: "As decisões estão sendo tomadas com esforço e experiência, mas ainda sem um conjunto simples de indicadores para acompanhar se o negócio está avançando.",
  evolution: "As decisões podem estar sendo tomadas sem um ritmo de acompanhamento, o que dificulta registrar aprendizados, corrigir rotas e manter a estratégia em prática.",
};

function getCentralPattern(dimensions: Dimension[], priorities: Priority[]) {
  const scored = dimensions.filter(item => item.score !== null).map(item => item.score as number);
  if (scored.length > 0 && Math.max(...scored) - Math.min(...scored) < 10) {
    return "As dimensões estão em níveis muito próximos. O desafio é transversal: conectar direção, execução e acompanhamento ao mesmo tempo, em vez de corrigir uma área isolada.";
  }
  const lowest = priorities[0]?.dimensionId;
  return (lowest && CENTRAL_PATTERNS[lowest]) ?? "O principal desafio está em conectar as prioridades do negócio às decisões, aos processos e ao acompanhamento do dia a dia.";
}

function getPriorityMeta(priority: Priority, lowestScore: number) {
  const impact = priority.score < 25 ? "Muito alto" : priority.score < 50 ? "Alto" : priority.score < 75 ? "Médio" : "Baixo";
  const urgency = priority.score <= lowestScore + 5 ? "Alta" : priority.score < 50 ? "Média" : "Baixa";
  return { impact, urgency };
}

export default function ReportPage({ params }: { params: { id: string } }) {
  const [, setLocation] = useLocation();
  const id = Number(params.id);
  const preview = new URLSearchParams(useSearch()).get("revisao") === "1";
  const statusQuery = trpc.assessment.paymentStatus.useQuery({ id }, { retry: false, enabled: !preview });
  const approved = statusQuery.data?.paymentStatus === "paid" && statusQuery.data?.status === "approved";
  const bookingUrl = trpc.planning.bookingUrl.useQuery(undefined, { retry: false, staleTime: 3600000 });
  const query = trpc.assessment.result.useQuery({ id }, { retry: false, enabled: !preview && approved });
  const previewQuery = trpc.admin.detail.useQuery({ assessmentId: id }, { retry: false, enabled: preview });
  const approve = trpc.admin.approve.useMutation({ onSuccess: result => { previewQuery.refetch(); if (!result.approved) return; if (result.emailSent) toast.success(`Relatório liberado. E-mail enviado para ${result.emailTo}.`); else toast.warning(result.emailTo ? `Relatório liberado, mas o e-mail para ${result.emailTo} não foi enviado. Avise pelo WhatsApp no painel.${result.emailError ? ` Motivo: ${result.emailError}` : ""}` : "Relatório liberado. Cliente sem e-mail cadastrado: avise pelo WhatsApp no painel.", { duration: 15000 }); }, onError: error => toast.error(error.message) });
  const saveEdits = trpc.admin.saveReportEdits.useMutation({ onSuccess: () => { previewQuery.refetch(); toast.success("Texto salvo no relatório."); }, onError: error => toast.error(error.message) });
  const loading = <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] text-sm text-[#776e68]">Preparando relatório…</div>;
  let data: NonNullable<typeof query.data> | null = null;
  if (preview) {
    if (previewQuery.isLoading) return loading;
    if (previewQuery.isError || !previewQuery.data) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6 text-center">Pré-visualização indisponível. Entre com a conta administradora e tente de novo.</div>;
    data = { result: previewQuery.data.result, assessment: previewQuery.data.assessment, answers: previewQuery.data.answers, companyName: previewQuery.data.company?.name ?? null, workMode: previewQuery.data.workMode };
  } else {
    if (statusQuery.isLoading) return loading;
    if (statusQuery.data?.paymentStatus !== "paid") return <Redirect to={`/resultado/${id}`} />;
    if (!approved) return <ReviewPending assessmentId={id} paidAt={statusQuery.data?.paidAt} />;
    if (query.isLoading) return loading;
    if (query.isError || !query.data) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6">Relatório indisponível.</div>;
    data = query.data;
  }

  const { result, assessment, workMode } = data;
  const dimensions = result.dimensions as Dimension[];
  const priorities = result.priorities as Priority[];
  const edits: ReportEdits = parseReportEdits((assessment as { reportEdits?: string | null }).reportEdits);
  const save = (next: ReportEdits) => saveEdits.mutate({ assessmentId: id, edits: next });
  const saveDimension = (dimensionId: string, field: "reading" | "firstStep" | "actions" | "signal", value: string | undefined) =>
    save({ ...edits, dimensions: { ...(edits.dimensions ?? {}), [dimensionId]: { ...(edits.dimensions?.[dimensionId] ?? {}), [field]: value } } });
  const centralPattern = getCentralPattern(dimensions, priorities);
  const contextMoments = assessment.contextMoments ? JSON.parse(assessment.contextMoments) as string[] : [];
  const answers = data.answers as Array<{ questionId: string; value: number | null }>;
  const definition = getDiagnosticDimensions(assessment.version);
  const priorityRank = new Map(priorities.map((priority, index) => [priority.dimensionId, index + 1]));
  const strengthTitles = new Set((result.strengths as Array<{ title: string }>).map(strength => strength.title));
  const weakPointsFor = (dimensionId: string) => {
    const questions = definition.find(item => item.id === dimensionId)?.questions ?? [];
    return questions.filter(question => { const value = answers.find(answer => answer.questionId === question.id)?.value; return typeof value === "number" && value <= 1; })
      .map(question => contentFor(dimensionId, "initial", workMode)?.weakPoints[question.id] ?? questionText(question, workMode, assessment.version));
  };
  const whatsappUrl = "https://wa.me/5514996755751?text=Ol%C3%A1%2C%20Taynara!%20Quero%20agendar%20meu%20planejamento%20estrat%C3%A9gico%20a%20partir%20do%20meu%20Diagnóstico%20360.";
  const editing = { editable: preview, saving: saveEdits.isPending };
  const saveText = (key: string, value: string | undefined) => {
    const texts = { ...(edits.texts ?? {}) };
    if (value === undefined) delete texts[key]; else texts[key] = value;
    save({ ...edits, texts });
  };
  /** Qualquer texto do relatório pode ser ajustado pela especialista na pré-visualização. */
  const T = (key: string, fallback: string, render: (text: string) => React.ReactNode, opts: { rows?: number; hint?: string } = {}) =>
    <EditableText {...editing} value={edits.texts?.[key]} fallback={fallback} onSave={value => saveText(key, value)} render={render} rows={opts.rows} hint={opts.hint} />;
  const profile = getProfile(result.overallScore, dimensions);
  // Agenda configurada no secret CLARITY_BOOKING_URL; o link fixo é só a reserva para quando não houver configuração.
  const planningUrl = bookingUrl.data ?? "https://calendar.app.google/wssMYSfNUkYopJpRA";

  const dimensionCard = (dimension: Dimension) => {
    const band = bandFor(dimension.score);
    const content = contentFor(dimension.id, band, workMode);
    if (!content) return null;
    const dimEdits = edits.dimensions?.[dimension.id] ?? {};
    const rank = priorityRank.get(dimension.id);
    const tag = rank ? `Prioridade ${rank}` : strengthTitles.has(dimension.title) ? "Ponto forte" : null;
    const weak = weakPointsFor(dimension.id);
    return <div key={dimension.id} className="break-inside-avoid rounded-2xl border border-[#2a2622]/10 p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3"><h3 className="font-serif text-2xl">{dimension.title}</h3><div className="flex flex-wrap items-center gap-3 text-sm">{tag && <span className={`rounded-full px-3 py-0.5 text-xs font-semibold ${rank ? "bg-[#2a2622] text-white" : "bg-[#e4ede2] text-[#4c6a48]"}`}>{tag}</span>}<LevelChip score={dimension.score} /></div></div>
      <div className="mt-4"><EditableText {...editing} value={dimEdits.reading} fallback={content.reading} onSave={value => saveDimension(dimension.id, "reading", value)} render={text => <p className="leading-7 text-[#514943]">{text}</p>} /></div>
      {(weak.length > 0 || edits.texts?.[`weak.${dimension.id}`]) && <div className="mt-4"><p className="text-xs font-bold uppercase tracking-wide text-[#a65e3f]">Pontos que pediram atenção nas respostas</p>{T(`weak.${dimension.id}`, weak.join("\n"), text => <ul className="mt-2 space-y-1 text-sm leading-6 text-[#625851]">{toLines(text).map(point => <li key={point}>• {point}</li>)}</ul>, { hint: "Um ponto por linha." })}</div>}
      <div className="mt-5 rounded-xl bg-[#f1e8e1] p-4"><p className="text-xs font-bold uppercase tracking-wide text-[#a65e3f]">Comece por</p><EditableText {...editing} value={dimEdits.firstStep} fallback={content.firstStep} onSave={value => saveDimension(dimension.id, "firstStep", value)} rows={3} render={text => <p className="mt-1 text-sm font-semibold leading-6 text-[#2a2622]">{text}</p>} /></div>
      <div className="mt-5"><p className="text-xs font-bold uppercase tracking-wide text-[#a65e3f]">Ações recomendadas</p><EditableText {...editing} value={dimEdits.actions} fallback={content.actions.join("\n")} onSave={value => saveDimension(dimension.id, "actions", value)} rows={5} hint="Uma ação por linha." render={text => <ol className="mt-2 space-y-2 text-sm leading-6 text-[#514943]">{toLines(text).map((action, index) => <li key={index} className="flex gap-3"><span className="font-mono text-[#a65e3f]">{index + 1}.</span><span className="flex-1 text-justify">{action}</span></li>)}</ol>} /></div>
      <div className="mt-5 border-t border-[#2a2622]/10 pt-4"><p className="text-xs font-bold uppercase tracking-wide text-[#a65e3f]">Como saber que avançou</p><EditableText {...editing} value={dimEdits.signal} fallback={content.signal} onSave={value => saveDimension(dimension.id, "signal", value)} rows={2} render={text => <p className="mt-1 text-sm leading-6 text-[#514943]">{text}</p>} /></div>
    </div>;
  };

  return <div className="min-h-screen bg-[#eeeae5] text-[#2a2622]">
    {preview && <div className="print:hidden sticky top-0 z-20 border-b border-[#a65e3f]/20 bg-[#2a2622] px-5 py-3 text-white"><div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#e8b79f]">Pré-visualização para aprovação</p><p className="text-sm text-white/80">{assessment.status === "approved" ? "Este relatório já está liberado. Edições salvas aparecem para o cliente na hora." : "O cliente ainda não vê este relatório. Revise, edite o que precisar e aprove para liberar."}</p></div>{assessment.status !== "approved" && assessment.status !== "draft" && <Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate({ assessmentId: id, status: "approved", note: "Aprovado na pré-visualização." })} className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">{approve.isPending ? "Liberando…" : "Aprovar e liberar"}</Button>}</div></div>}
    {preview && previewQuery.data && <div className="pt-6"><ClientDataCard company={previewQuery.data.company} owner={previewQuery.data.owner} assessment={assessment} /><AdminScoringPanel result={result} answers={answers} version={assessment.version} workMode={workMode} /></div>}
    <div className="print:hidden mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-5 py-5">
      <div className="flex flex-wrap gap-2">
        {!preview && <a href={`mailto:taynaracampos@hotmail.com?subject=${encodeURIComponent("Solicitação de correção | Diagnóstico Estratégico 360º")}&body=${encodeURIComponent(`Olá, Taynara.\n\nGostaria de solicitar uma correção no meu relatório.\n\nMotivo:\n`)}`} className="rounded-full border border-[#a65e3f] px-4 py-2 text-sm font-semibold text-[#a65e3f]">Solicitar correção</a>}
        {!preview && <Button variant="outline" onClick={() => setLocation(`/resultado/${id}`)} className="rounded-full"><ArrowLeft className="mr-2 h-4 w-4" /> Resultado</Button>}
        {!preview && <a href={whatsappUrl} target="_blank" rel="noreferrer" className="rounded-full border border-[#a65e3f] px-4 py-2 text-sm font-semibold text-[#a65e3f]">Agendar planejamento</a>}
        <Button onClick={() => window.print()} className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]"><Printer className="mr-2 h-4 w-4" /> Salvar em PDF</Button>
        {!preview && <ShareResult assessmentId={id} compact />}
      </div>
      {preview && <p className="text-xs text-[#776e68]">Passe o mouse sobre um texto e clique em <strong>Editar</strong> para ajustar.</p>}
    </div>

    <article lang="pt-BR" className="mx-auto max-w-4xl bg-white px-8 py-12 shadow-sm [hyphens:auto] sm:px-14 sm:py-16 print:max-w-none print:shadow-none [&_li]:text-justify [&_p]:text-justify">
      <header className="border-b-2 border-[#a65e3f] pb-10">
        <div className="flex items-start justify-between gap-6">
          <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Diagnóstico Estratégico 360º</p><h1 className="mt-4 font-serif text-4xl tracking-[-0.03em] sm:text-5xl">Relatório de diagnóstico</h1></div>
          <div className="text-right text-sm text-[#776e68]"><p className="!text-right">Concluído em</p><p className="!text-right font-semibold text-[#2a2622]">{new Date(assessment.submittedAt ?? assessment.updatedAt).toLocaleDateString("pt-BR")}</p></div>
        </div>
        <div className="mt-10 text-center"><span className="rounded-full border border-[#2a2622]/10 bg-[#faf8f5] px-4 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#776e68]">Seu perfil</span>{T("profileName", profile.name, text => <h2 className="mt-4 font-serif text-4xl tracking-[-0.02em] sm:text-5xl" style={{ color: LEVELS[levelFor(result.overallScore)].text }}>{text}</h2>, { rows: 1 })}</div>
        <div className="mt-8 grid gap-5 md:grid-cols-[.9fr_1.1fr]">
          <div className="break-inside-avoid rounded-[1.5rem] border border-[#2a2622]/10 p-6"><p className="font-semibold">Índice geral</p><div className="mt-3 flex justify-center"><GaugeChart score={result.overallScore} /></div>{T("profileSummary", profile.summary, text => <p className="mt-3 leading-7 text-[#514943]">{text}</p>)}<div className="mt-4 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-[#faf8f5] px-3 py-1 text-[#776e68]">Confiança {String(result.confidenceLabel).toLowerCase()}</span><span className="rounded-full bg-[#faf8f5] px-3 py-1 text-[#776e68]">{result.completionPercent}% respondido</span></div></div>
          <div className="break-inside-avoid rounded-[1.5rem] border border-[#2a2622]/10 p-6"><p className="font-semibold">Seu negócio em 8 dimensões</p><div className="mt-2"><RadarChart dimensions={dimensions} /></div></div>
        </div>
      </header>

      {(edits.specialistNote || preview) && <section className="border-b border-[#2a2622]/10 py-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Observações da especialista</p>
        {T("titleNote", "Leitura complementar", text => <h2 className="mt-3 font-serif text-3xl">{text}</h2>, { rows: 1 })}
        <div className="mt-4"><EditableText {...editing} value={edits.specialistNote} fallback={preview && !edits.specialistNote ? "" : ""} onSave={value => save({ ...edits, specialistNote: value })} rows={6} hint="Opcional. Esta seção só aparece para o cliente se tiver texto." render={text => text ? <div className="space-y-3">{text.split(/\n{2,}/).map((paragraph, index) => <p key={index} className="leading-7 text-[#514943]">{paragraph}</p>)}</div> : <p className="print:hidden text-sm italic text-[#776e68]">Sem observações. Clique em Editar para incluir uma leitura personalizada.</p>} /></div>
      </section>}

      <SpecialistVideo url={edits.videoUrl} editable={preview} saving={saveEdits.isPending} onSave={value => save({ ...edits, videoUrl: value })}
        title={T("titleVideo", "A leitura especializada do seu diagnóstico", text => <h2 className="mt-3 font-serif text-3xl">{text}</h2>, { rows: 1 })}
        intro={T("videoIntro", "Gravei este vídeo depois de revisar o seu relatório. Assista quando puder; ele fica salvo aqui para você rever sempre que quiser.", text => <p className="mt-3 leading-7 text-[#776e68]">{text}</p>)} />

      <section className="border-b border-[#2a2622]/10 py-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Contexto informado</p>
        {T("titleScenario", "O cenário desta avaliação", text => <h2 className="mt-3 font-serif text-3xl">{text}</h2>, { rows: 1 })}
        <div className="mt-6 grid gap-5 sm:grid-cols-3"><div className="rounded-2xl bg-[#f1e8e1] p-5"><p className="text-xs font-semibold uppercase tracking-wide text-[#a65e3f]">Momento atual</p><div className="mt-3 text-sm leading-6 text-[#625851]">{T("contextMoments", contextMoments.length > 0 ? contextMoments.join("\n") : "Não informado.", text => <div className="space-y-2">{toLines(text).map(moment => <p key={moment} className="!text-left">• {moment}</p>)}</div>, { hint: "Um item por linha." })}</div></div><div className="rounded-2xl border border-[#2a2622]/10 p-5 sm:col-span-2"><p className="text-xs font-semibold uppercase tracking-wide text-[#a65e3f]">Desafio declarado</p>{T("contextChallenge", assessment.contextChallenge || "Não informado.", text => <p className="mt-3 text-sm leading-6 text-[#625851]">{text}</p>)}<p className="mt-5 text-xs font-semibold uppercase tracking-wide text-[#a65e3f]">O que espera compreender</p>{T("contextExpectation", assessment.contextExpectation || "Não informado.", text => <p className="mt-3 text-sm leading-6 text-[#625851]">{text}</p>)}</div></div>
      </section>


      <section className="border-b border-[#2a2622]/10 py-10">
        <div className="rounded-[1.5rem] bg-[#2a2622] p-7 text-[#faf8f5]">
          <div className="flex items-start gap-4"><Target className="mt-1 h-6 w-6 shrink-0 text-[#eadfd6]" /><div className="flex-1"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#eadfd6]">Padrão central identificado</p>{T("titleCentral", "O que merece atenção primeiro", text => <h2 className="mt-3 font-serif text-3xl">{text}</h2>, { rows: 1 })}
            <EditableText {...editing} value={edits.centralPattern} fallback={centralPattern} onSave={value => save({ ...edits, centralPattern: value })} rows={4} render={text => <p className="mt-4 max-w-2xl leading-7 text-[#dfd5ce]">{text}</p>} />
          </div></div>
        </div>
      </section>


      <section className="border-b border-[#2a2622]/10 py-10">
        {T("titlePriorities", "Por onde começar, em ordem de impacto", text => <h2 className="font-serif text-3xl">{text}</h2>, { rows: 1 })}
        {T("prioritiesIntro", "O contexto amplia a interpretação da análise, e as prioridades identificadas representam hipóteses estratégicas fundamentadas nas respostas e informações levantadas. Essas hipóteses orientam a definição dos próximos passos, direcionando a construção das estratégias e a priorização das ações. Os critérios de impacto e urgência contribuem para organizar as prioridades, que deverão ser aprofundadas e validadas durante o processo de planejamento estratégico, com o apoio de um especialista.", text => <p className="mt-3 leading-7 text-[#776e68]">{text}</p>, { rows: 6 })}
        <div className="mt-8 grid gap-4 md:grid-cols-3">{priorities.slice(0, 3).map((priority, index) => {
          const dimension = dimensions.find(item => item.id === priority.dimensionId);
          const content = contentFor(priority.dimensionId, bandFor(priority.score), workMode);
          const meta = getPriorityMeta(priority, priorities[0]?.score ?? priority.score);
          const pillar = PILLARS.find(item => (item.dimensions as readonly string[]).includes(priority.dimensionId));
          const firstStep = edits.dimensions?.[priority.dimensionId]?.firstStep || content?.firstStep;
          return <div key={priority.dimensionId} className="relative break-inside-avoid rounded-2xl border border-[#2a2622]/10 p-5">
            <span className="absolute right-4 top-2 font-serif text-6xl text-[#eee7e0]">{index + 1}</span>
            <p className="relative text-[11px] font-bold uppercase tracking-[0.18em] text-[#776e68]">{pillar?.title}</p>
            <span className="relative mt-3 inline-block rounded-lg bg-[#2a2622] px-3 py-1.5 text-sm font-semibold text-white">{dimension?.title ?? priority.title}</span>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">{T(`priority.${priority.dimensionId}.impact`, `Impacto ${meta.impact.toLowerCase()}`, text => <span className="rounded-full bg-[#f6e1d6] px-2.5 py-0.5 text-[#8a3d1d]">{text}</span>, { rows: 1 })}{T(`priority.${priority.dimensionId}.urgency`, `Urgência ${meta.urgency.toLowerCase()}`, text => <span className="rounded-full bg-[#f8ecd2] px-2.5 py-0.5 text-[#8a6214]">{text}</span>, { rows: 1 })}</div>
            <div className="mt-4">{T(`priority.${priority.dimensionId}.step`, firstStep ?? "", text => text ? <p className="!text-left text-sm leading-6 text-[#514943]"><strong className="text-[#2a2622]">Próximo passo:</strong> {text}</p> : null, { rows: 3 })}</div>
          </div>;
        })}</div>
      </section>

      <section className="border-b border-[#2a2622]/10 py-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Recomendações por dimensão</p>
        {T("titleDimensions", "O que tratar em cada dimensão", text => <h2 className="mt-3 font-serif text-3xl">{text}</h2>, { rows: 1 })}
        {T("dimensionsIntro", "As 8 dimensões estão organizadas em 4 pilares. Para cada uma: a leitura do momento atual, os pontos que pediram atenção nas respostas, por onde começar, as ações recomendadas e o sinal que indica avanço.", text => <p className="mt-3 leading-7 text-[#776e68]">{text}</p>)}
        <div className="mt-10 space-y-14">{PILLARS.map(pillar => <div key={pillar.id}>
          <h3 className="font-serif text-2xl">{pillar.title}</h3>
          {T(`pillar.${pillar.id}`, pillar.description, text => <p className="mt-1 text-sm leading-6 text-[#776e68]">{text}</p>, { rows: 2 })}
          <div className="mt-4"><PillarBar score={pillarScore(pillar.dimensions, dimensions)} /></div>
          <div className="mt-5 space-y-5">{pillar.dimensions.map(id => dimensions.find(item => item.id === id)).filter((item): item is Dimension => Boolean(item)).map(dimension => <div key={dimension.id}>{dimensionCard(dimension)}</div>)}</div>
        </div>)}</div>
      </section>



      <section className="border-b border-[#2a2622]/10 py-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Perguntas estratégicas</p>
        {T("titleQuestions", "O que precisa ser discutido", text => <h2 className="mt-3 font-serif text-3xl">{text}</h2>, { rows: 1 })}
        {T("questionsIntro", "Estas perguntas ajudam a transformar a análise em decisões. Elas serão aprofundadas no Planejamento Estratégico Inteligente.", text => <p className="mt-3 leading-7 text-[#776e68]">{text}</p>)}
        <div className="mt-6"><EditableText {...editing} value={edits.questions} fallback={DEFAULT_STRATEGIC_QUESTIONS.join("\n")} onSave={value => save({ ...edits, questions: value })} rows={6} hint="Uma pergunta por linha." render={text => <div className="space-y-3">{toLines(text).map(question => <div key={question} className="flex gap-3 rounded-xl bg-[#faf8f5] p-4 text-sm leading-6"><span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#a65e3f]" /><span className="flex-1 text-justify">{question}</span></div>)}</div>} /></div>
      </section>

      <section className="print:hidden my-10 overflow-hidden rounded-[2rem] bg-[#1f1b18] p-8 text-white sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#e8b79f]">Próximo passo</p>
        {T("ctaTitle", "Transforme este diagnóstico em um plano para o seu negócio", text => <h2 className="mt-3 max-w-xl font-serif text-3xl leading-tight sm:text-4xl">{text}</h2>, { rows: 2 })}
        {T("ctaText", "O primeiro passo é uma sessão de clareza, sem custo para quem fez o diagnóstico. Nela, validamos juntos as prioridades deste relatório e definimos o prazo ideal do seu Planejamento Estratégico Inteligente: objetivos, indicadores e um plano de ação possível para a sua realidade.", text => <p className="mt-4 max-w-xl leading-7 text-[#dfd5ce]">{text}</p>, { rows: 5 })}
        <a href={planningUrl} target="_blank" rel="noreferrer" className="mt-7 inline-flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#a65e3f] to-[#c47e5c] px-6 py-4 text-base font-semibold text-white transition hover:brightness-110">Quero agendar minha sessão de clareza <span aria-hidden>→</span></a>
        <p className="mt-4 text-sm text-[#bfb3aa]">Prefere conversar antes? <a href={`https://wa.me/5514996755751?text=${encodeURIComponent("Olá, Taynara! Li o relatório do meu Diagnóstico 360º e tenho uma dúvida sobre a sessão de clareza.")}`} target="_blank" rel="noreferrer" className="font-semibold text-white underline underline-offset-4">Fale comigo no WhatsApp</a>.</p>
      </section>
      <section className="border-b border-[#2a2622]/10 py-10"><div className="flex gap-3"><CircleAlert className="mt-1 h-5 w-5 shrink-0 text-[#a65e3f]" /><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Lacunas e confiança</p>{T("gapsText", "A confiança considera a quantidade e a consistência das respostas disponíveis. Informações não respondidas permanecem como lacunas e devem ser consideradas antes de decisões relevantes.", text => <p className="mt-3 leading-7 text-[#776e68]">{text}</p>)}{result.gaps.length > 0 && <ul className="mt-4 space-y-2 text-sm text-[#776e68]">{result.gaps.map(gap => <li key={gap}>• {gap}</li>)}</ul>}</div></div></section>


      <section className="py-10"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Metodologia e critérios da análise</p>{T("methodology", "As notas foram calculadas por média das respostas pontuadas em cada dimensão. A pontuação geral utiliza as dimensões com informação suficiente. A classificação é própria deste instrumento e não representa benchmark de mercado, auditoria, certificação ou parecer profissional personalizado; esses aprofundamentos fazem parte do Planejamento Estratégico Inteligente. O relatório tem como objetivo organizar prioridades e orientar ações. Nenhuma etapa garante resultado, pois a eficácia da análise depende da execução e da gestão das ações.", text => <p className="mt-4 leading-7 text-[#776e68]">{text}</p>, { rows: 6 })}</section>
      <footer className="border-t border-[#2a2622]/10 pt-6 text-xs text-[#776e68]">Diagnóstico Estratégico 360º · Clareza para decidir, prioridade para agir.</footer>
    </article>
  </div>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl bg-[#f1e8e1] p-4"><p className="text-xs font-semibold uppercase tracking-wide text-[#776e68]">{label}</p><p className="mt-2 font-serif text-2xl text-[#a65e3f]">{value}</p></div>;
}
