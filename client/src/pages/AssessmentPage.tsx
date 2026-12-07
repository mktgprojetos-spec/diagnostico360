import { NOT_INFORMED_HELP } from "@shared/confidence";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, ArrowRight, Check, Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { DIAGNOSTIC_SCALE, getDiagnosticDimensions, questionText } from "@shared/diagnostic";
import { toast } from "sonner";

const MIN_SCORED_ANSWERS = 18;

const MOMENTS = [
  "Definindo direção e prioridades",
  "Reorganizando prioridades",
  "Estruturando posicionamento e proposta de valor",
  "Conhecendo melhor clientes e mercado",
  "Estruturando marketing e comunicação",
  "Aprimorando vendas e processo comercial",
  "Organizando processos e capacidade de execução",
  "Criando indicadores para decidir melhor",
  "Gerenciando riscos e próximos passos",
  "Em crescimento e buscando escala",
  "Consolidada e revisando a estratégia",
];

export default function AssessmentPage() {
  const { user, loading } = useAuth({ redirectOnUnauthenticated: true, redirectPath: `/entrar?next=${encodeURIComponent(typeof window === "undefined" ? "/app" : window.location.pathname + window.location.search)}` });
  const [, setLocation] = useLocation();
  const id = Number(new URLSearchParams(window.location.search).get("id"));
  const query = trpc.assessment.get.useQuery({ id }, { enabled: Boolean(user && id), retry: false });
  const save = trpc.assessment.save.useMutation({ onError: error => toast.error(error.message) });
  const submit = trpc.assessment.submit.useMutation({ onSuccess: () => setLocation(`/resultado/${id}`), onError: error => toast.error(error.message) });
  const dimensions = useMemo(() => getDiagnosticDimensions(query.data?.assessment.version), [query.data?.assessment.version]);
  const totalQuestions = useMemo(() => dimensions.reduce((total, item) => total + item.questions.length, 0), [dimensions]);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [contextMoments, setContextMoments] = useState<string[]>([]);
  const [contextChallenge, setContextChallenge] = useState("");
  const [contextExpectation, setContextExpectation] = useState("");
  const dimensionIndex = Math.max(0, step - 1);
  const dimension = dimensions[dimensionIndex] ?? dimensions[0];

  useEffect(() => {
    if (!query.data) return;
    const mapped = Object.fromEntries(query.data.answers.map(answer => [answer.questionId, answer.value]));
    setAnswers(mapped);
    const savedMoments = query.data.assessment.contextMoments ? JSON.parse(query.data.assessment.contextMoments) as string[] : [];
    setContextMoments(savedMoments);
    setContextChallenge(query.data.assessment.contextChallenge ?? "");
    setContextExpectation(query.data.assessment.contextExpectation ?? "");
    setStep(Math.min(8, Math.max(0, query.data.assessment.currentStep ?? 0)));
  }, [query.data]);

  const answeredCount = useMemo(() => Object.values(answers).filter(value => typeof value === "number").length, [answers]);
  const respondedCount = useMemo(() => dimensions.reduce((total, item) => total + item.questions.filter(question => answers[question.id] !== undefined).length, 0), [answers, dimensions]);
  const notInformedCount = respondedCount - answeredCount;
  const [savedForLater, setSavedForLater] = useState<{ email: string | null; sent: boolean } | null>(null);
  const resume = trpc.assessment.sendResumeLink.useMutation({ onSuccess: result => setSavedForLater({ email: result.email, sent: result.sent }), onError: error => toast.error(error.message) });
  const saveForLater = () => save.mutate({ assessmentId: id, answers: allAnswers, currentStep: step, contextMoments, contextChallenge, contextExpectation }, { onSuccess: () => resume.mutate({ assessmentId: id }) });
  const allAnswers = useMemo(() => Object.fromEntries(dimensions.flatMap(item => item.questions.map(question => [question.id, answers[question.id] ?? null]))), [answers, dimensions]);
  const contextComplete = contextMoments.length > 0 && contextMoments.length <= 3 && contextChallenge.trim().length >= 10 && contextExpectation.trim().length >= 10;
  const stepComplete = step === 0 ? contextComplete : dimension.questions.every(question => answers[question.id] !== undefined);
  const persist = (nextStep: number) => save.mutate({ assessmentId: id, answers: allAnswers, currentStep: nextStep, contextMoments, contextChallenge, contextExpectation });
  const goNext = () => { persist(step + 1); setStep(current => Math.min(8, current + 1)); };
  const goBack = () => { persist(Math.max(0, step - 1)); setStep(current => Math.max(0, current - 1)); };
  const finish = () => { if (!contextComplete || answeredCount < MIN_SCORED_ANSWERS) return; submit.mutate({ assessmentId: id, answers: allAnswers, contextMoments, contextChallenge, contextExpectation }); };

  if (loading || query.isLoading) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] text-sm text-[#776e68]">Carregando diagnóstico…</div>;
  if (!user || !query.data) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6 text-center">Não foi possível carregar esta avaliação.</div>;
  if (savedForLater) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] px-5 py-10 text-[#2a2622]"><div className="max-w-lg rounded-[2rem] border border-[#2a2622]/10 bg-white p-8 text-center shadow-sm">
    <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Respostas salvas</p>
    <h1 className="mt-3 font-serif text-3xl">Pode continuar quando quiser</h1>
    <p className="mt-4 leading-7 text-[#776e68]">{savedForLater.sent && savedForLater.email ? <>Enviamos para <strong className="text-[#2a2622]">{savedForLater.email}</strong> um link que leva você de volta à etapa em que parou. Ele vale por 7 dias. Se não encontrar, procure no spam.</> : "Suas respostas estão salvas."} Você também pode voltar a qualquer momento entrando no site com o mesmo e-mail.</p>
    <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row"><Button onClick={() => setSavedForLater(null)} className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">Continuar agora</Button><Button variant="outline" onClick={() => setLocation("/app")} className="rounded-full">Ir para minha área</Button></div>
  </div></div>;
  if (query.data.assessment.status !== "draft") return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] px-5 py-10 text-[#2a2622]"><div className="max-w-lg rounded-[2rem] border border-[#2a2622]/10 bg-white p-8 text-center shadow-sm"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Diagnóstico finalizado</p><h1 className="mt-4 font-serif text-3xl">Esta avaliação está fechada.</h1><p className="mt-4 leading-7 text-[#776e68]">Para preservar a consistência da análise, respostas não podem ser alteradas depois do envio. Se você identificou um erro factual, solicite uma correção administrativa.</p><a href={`mailto:taynaracampos@hotmail.com?subject=${encodeURIComponent("Solicitação de correção | Diagnóstico Estratégico 360º")}&body=${encodeURIComponent(`Olá, Taynara.\n\nGostaria de solicitar uma correção na avaliação #${id}.\n\nMotivo:\n`)}`} className="mt-6 inline-flex rounded-full bg-[#a65e3f] px-5 py-3 text-sm font-semibold text-white">Solicitar correção</a><a href={`/resultado/${id}`} className="mt-4 block text-sm font-semibold text-[#a65e3f]">Voltar ao resultado</a></div></div>;

  return <div className="min-h-screen bg-[#faf8f5] text-[#2a2622]">
    <header className="border-b border-[#2a2622]/10 bg-[#faf8f5]/90 px-5 py-4 backdrop-blur-xl"><div className="mx-auto flex max-w-6xl items-center justify-between"><a href="/app" className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-xs font-bold text-white">D3</span><span className="font-serif">Diagnóstico Estratégico 360º</span></a><span className="flex items-center gap-2 text-xs text-[#776e68]"><Save className="h-4 w-4 text-[#a65e3f]" /> {save.isPending ? "Salvando…" : "Progresso salvo"}</span></div></header>
    <main className="mx-auto max-w-6xl px-5 py-10 lg:px-10">
      <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Diagnóstico em andamento</p><h1 className="mt-3 font-serif text-4xl tracking-[-0.03em]">{step === 0 ? "Vamos entender o contexto do seu negócio." : "Como seu negócio está organizado hoje?"}</h1></div><div className="flex flex-col items-start gap-2 sm:items-end"><p className="text-sm text-[#776e68]">{step === 0 ? "Contexto inicial" : <>{respondedCount} de {totalQuestions} respondidas{notInformedCount > 0 && <span className="block text-xs">({notInformedCount} como “Não informado”)</span>}</>}</p><button type="button" onClick={saveForLater} disabled={save.isPending || resume.isPending} className="text-sm font-semibold text-[#a65e3f] underline underline-offset-4 disabled:opacity-50">{save.isPending || resume.isPending ? "Salvando…" : "Salvar e continuar depois"}</button></div></div>
      <div className="mb-8"><div className="mb-2 flex justify-between text-xs font-semibold text-[#776e68]"><span>Etapa {step + 1} de 9</span><span>{Math.round(((step + 1) / 9) * 100)}%</span></div><Progress value={((step + 1) / 9) * 100} className="h-2 bg-[#eadfd6]" /></div>
      {step === 0 ? <ContextStep contextMoments={contextMoments} setContextMoments={setContextMoments} contextChallenge={contextChallenge} setContextChallenge={setContextChallenge} contextExpectation={contextExpectation} setContextExpectation={setContextExpectation} onNext={goNext} complete={contextComplete} /> : <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside className="hidden lg:block lg:w-[240px]"><div className="sticky top-8 space-y-2"><ContextNav />{dimensions.map((item, index) => <button key={item.id} onClick={() => setStep(index + 1)} className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${index + 1 === step ? "bg-[#2a2622] text-white" : "text-[#776e68] hover:bg-white"}`}><span className={`font-mono text-xs ${index + 1 === step ? "text-[#eadfd6]" : "text-[#a65e3f]"}`}>{item.eyebrow}</span><span className="leading-5">{item.title}</span>{index + 1 < step && <Check className="ml-auto h-4 w-4 text-[#eadfd6]" />}</button>)}</div></aside>
        <section className="rounded-[2rem] border border-[#2a2622]/10 bg-white p-6 shadow-sm sm:p-10"><div className="mb-8 border-b border-[#2a2622]/10 pb-7"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">{dimension.eyebrow} / 08</p><h2 className="mt-3 font-serif text-3xl">{dimension.title}</h2><p className="mt-3 max-w-2xl leading-7 text-[#776e68]">{dimension.description} Escolha a alternativa que melhor representa a realidade atual.</p><p className="mt-4 rounded-xl bg-[#faf8f5] px-4 py-3 text-xs leading-5 text-[#776e68]"><strong className="text-[#5f5650]">Escala:</strong> 0 Não existe · 1 Informal · 2 Parcial · 3 Estruturado · 4 Acompanhado · N/I Não informado</p></div>
          <div className="space-y-8">{dimension.questions.map((question, questionIndex) => <div key={question.id}><div className="flex gap-3"><span className="mt-0.5 font-mono text-xs text-[#a65e3f]">{question.id}</span><h3 className="font-medium leading-6">{questionText(question, query.data?.workMode ?? "team", query.data?.assessment.version)}</h3></div><div className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">{DIAGNOSTIC_SCALE.map(option => { const selected = answers[question.id] === option.value; return <button key={`${question.id}-${option.label}`} title={option.description} aria-label={`${option.value === null ? "Não informado" : option.value} - ${option.label}`} onClick={() => setAnswers(current => ({ ...current, [question.id]: option.value }))} className={`min-h-14 rounded-xl border px-2 py-1.5 text-center text-xs transition ${selected ? "border-[#a65e3f] bg-[#f1e8e1] text-[#a65e3f] shadow-sm" : "border-[#2a2622]/10 text-[#776e68] hover:border-[#a65e3f]/50 hover:bg-[#faf8f5]"}`}><span className="block font-semibold">{option.value === null ? "N/I" : option.value}</span><span className="mt-0.5 block leading-4">{option.label}</span></button>; })}</div>{questionIndex < dimension.questions.length - 1 && <div className="mt-7 border-b border-[#2a2622]/10" />}</div>)}</div>
          <div className="mt-8 rounded-xl bg-[#faf8f5] px-4 py-3 text-xs leading-5 text-[#776e68]"><strong className="text-[#5f5650]">N/I — Não informado.</strong> {NOT_INFORMED_HELP}</div>
          <div className="mt-8 flex flex-col-reverse justify-between gap-3 border-t border-[#2a2622]/10 pt-6 sm:flex-row"><Button variant="outline" onClick={goBack} disabled={step === 1} className="rounded-full"><ArrowLeft className="mr-2 h-4 w-4" /> Voltar</Button>{step < 8 ? <Button onClick={goNext} disabled={!stepComplete} className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">Próxima dimensão <ArrowRight className="ml-2 h-4 w-4" /></Button> : <Button onClick={finish} disabled={answeredCount < MIN_SCORED_ANSWERS || submit.isPending} className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">{submit.isPending ? "Processando…" : answeredCount < MIN_SCORED_ANSWERS ? "Responda mais perguntas" : "Ver meu resultado"}<ArrowRight className="ml-2 h-4 w-4" /></Button>}</div><p className="mt-4 text-center text-xs text-[#776e68]">Para uma análise consistente, responda pelo menos {MIN_SCORED_ANSWERS} das {totalQuestions} perguntas.</p>
        </section></div>}
    </main>
  </div>;
}

function ContextStep({ contextMoments, setContextMoments, contextChallenge, setContextChallenge, contextExpectation, setContextExpectation, onNext, complete }: { contextMoments: string[]; setContextMoments: (value: string[]) => void; contextChallenge: string; setContextChallenge: (value: string) => void; contextExpectation: string; setContextExpectation: (value: string) => void; onNext: () => void; complete: boolean }) {
  const toggle = (moment: string) => setContextMoments(contextMoments.includes(moment) ? contextMoments.filter(item => item !== moment) : contextMoments.length < 3 ? [...contextMoments, moment] : contextMoments);
  return <section className="mx-auto max-w-3xl rounded-[2rem] border border-[#2a2622]/10 bg-white p-6 shadow-sm sm:p-10"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Contexto do diagnóstico</p><h2 className="mt-3 font-serif text-3xl">O que está acontecendo agora?</h2><p className="mt-3 leading-7 text-[#776e68]">Estas informações pertencem a esta avaliação e ajudam a interpretar o resultado. Selecione até 3 alternativas que melhor representam o momento atual do seu negócio.</p><div className="mt-7 grid gap-3 sm:grid-cols-2">{MOMENTS.map(moment => <button type="button" key={moment} onClick={() => toggle(moment)} className={`rounded-xl border px-4 py-3 text-left text-sm transition ${contextMoments.includes(moment) ? "border-[#a65e3f] bg-[#f1e8e1] font-semibold text-[#a65e3f]" : "border-[#2a2622]/10 text-[#625851] hover:border-[#a65e3f]/40"}`}>{moment}</button>)}</div><p className="mt-2 text-xs text-[#776e68]">{contextMoments.length}/3 selecionadas</p><label className="mt-8 block"><span className="mb-2 block text-sm font-semibold">O que mais está dificultando as decisões ou o avanço do seu negócio neste momento?</span><textarea required value={contextChallenge} onChange={event => setContextChallenge(event.target.value)} className="min-h-28 w-full rounded-xl border border-[#2a2622]/10 p-3 text-sm outline-none focus:border-[#a65e3f]" placeholder="Descreva a situação que motivou a busca pelo diagnóstico." /></label><label className="mt-6 block"><span className="mb-2 block text-sm font-semibold">O que você espera compreender com este diagnóstico?</span><textarea required value={contextExpectation} onChange={event => setContextExpectation(event.target.value)} className="min-h-24 w-full rounded-xl border border-[#2a2622]/10 p-3 text-sm outline-none focus:border-[#a65e3f]" placeholder="Qual resposta seria mais importante obter ao final desta análise?" /></label><p className="mt-8 rounded-xl border border-[#a65e3f]/20 bg-[#fbf1eb] px-4 py-3 text-sm leading-6 text-[#5f5650]"><strong className="text-[#86472f]">Antes de começar:</strong> depois de concluído, um novo diagnóstico só pode ser feito após 90 dias, porque esse é o tempo para as ações darem resultado. Responda com calma, pensando no momento atual do seu negócio. Se precisar parar, use “Salvar e continuar depois” que enviamos um link para você voltar de onde parou.</p><div className="mt-6 flex justify-end border-t border-[#2a2622]/10 pt-6"><Button onClick={onNext} disabled={!complete} className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">Começar as 8 dimensões <ArrowRight className="ml-2 h-4 w-4" /></Button></div></section>;
}

function ContextNav() { return <div className="mb-2 flex w-full items-center gap-3 rounded-xl bg-[#f1e8e1] px-3 py-2.5 text-sm font-semibold text-[#a65e3f]"><span className="font-mono text-xs">00</span><span className="truncate">Contexto inicial</span></div>; }
