import { PRICE_IN_CENTS } from "@shared/product";
import { confidenceExplanation } from "@shared/confidence";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, CheckCircle2, Download, Info, LockKeyhole, Printer, RefreshCw } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { ReviewPending } from "@/components/ReviewPending";
import { GaugeChart, RadarChart } from "@/components/ScoreCharts";
import { ShareResult } from "@/components/ShareResult";
import { LEVELS, getProfile, levelFor, profileStage } from "@shared/profiles";
import { useEffect, useRef, useState } from "react";

export default function ResultPage({ params }: { params: { id: string } }) {
  const [, setLocation] = useLocation();
  const id = Number(params.id);
  const checkoutWindow = useRef<Window | null>(null);
  const paymentQuery = trpc.assessment.paymentStatus.useQuery({ id }, { retry: false, refetchInterval: query => query.state.data?.status === "approved" ? false : query.state.data?.paymentStatus === "paid" ? 60000 : 3000 });
  const returnParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const paymentId = returnParams?.get("payment_id") ?? returnParams?.get("collection_id") ?? null;
  const paymentPending = returnParams?.get("payment") === "pending";
  const confirmPayment = trpc.assessment.confirmPayment.useMutation({ onSuccess: () => paymentQuery.refetch(), onError: error => toast.error(error.message) });
  const checkout = trpc.assessment.checkout.useMutation({ onSuccess: result => { if (result.url) { if (checkoutWindow.current) checkoutWindow.current.location.href = result.url; else window.location.href = result.url; toast.success("Checkout aberto em uma nova aba."); } else { paymentQuery.refetch(); } }, onError: error => { checkoutWindow.current?.close(); toast.error(error.message); } });
  const [coupon, setCoupon] = useState<{ code: string; priceInCents: number } | null>(null);
  const applyCoupon = trpc.assessment.applyCoupon.useMutation({
    onSuccess: result => {
      if (result.paid) { toast.success("Pronto! Seu diagnóstico foi liberado sem custo e entrou na revisão especializada."); setCoupon(null); paymentQuery.refetch(); return; }
      if ("needsConfirm" in result && result.needsConfirm) return;
      toast.success(`Cupom aplicado: ${result.percentOff}% de desconto.`);
    },
    onError: error => toast.error(error.message),
  });
  const previewQuery = trpc.assessment.preview.useQuery({ id }, { enabled: paymentQuery.data !== undefined && paymentQuery.data.paymentStatus !== "paid", retry: false });
  const query = trpc.assessment.result.useQuery({ id }, { enabled: paymentQuery.data?.paymentStatus === "paid" && paymentQuery.data?.status === "approved", retry: false });
  useEffect(() => {
    if (paymentId && /^\d+$/.test(paymentId) && paymentQuery.data?.paymentStatus !== "paid" && !confirmPayment.isPending) confirmPayment.mutate({ assessmentId: id, paymentId });
  }, [id, paymentId, paymentQuery.data?.paymentStatus]);
  if (paymentQuery.isLoading) return <Loading />;
  if (paymentQuery.isError) return <ErrorState />;
  if (paymentQuery.data?.paymentStatus !== "paid") return <PaymentGate assessmentId={id} preview={previewQuery.data} onCheckout={() => { checkoutWindow.current = window.open("about:blank", "_blank"); checkout.mutate({ assessmentId: id, couponCode: coupon?.code }); }} pending={checkout.isPending} processing={paymentPending} couponPrice={coupon?.priceInCents ?? null} couponCode={coupon?.code ?? null} couponPending={applyCoupon.isPending} onApplyCoupon={code => applyCoupon.mutate({ assessmentId: id, code }, { onSuccess: result => { if (!result.paid) setCoupon({ code, priceInCents: result.priceInCents }); } })} onConfirmFree={() => coupon && applyCoupon.mutate({ assessmentId: id, code: coupon.code, confirm: true })} onRemoveCoupon={() => setCoupon(null)} />;
  if (paymentQuery.data?.status !== "approved") return <ReviewPending assessmentId={id} paidAt={paymentQuery.data?.paidAt} releasedByCoupon={paymentQuery.data?.releasedByCoupon} />;
  if (query.isLoading) return <Loading />;
  if (query.isError || !query.data) return <ErrorState />;
  const { result, assessment } = query.data;
  const whatsappUrl = "https://wa.me/5514996755751?text=Ol%C3%A1%2C%20Taynara!%20Quero%20agendar%20meu%20planejamento%20estrat%C3%A9gico%20a%20partir%20do%20meu%20Diagn%C3%B3stico%20360.";
  return <div className="min-h-screen bg-[#faf8f5] text-[#2a2622]"><header className="border-b border-[#2a2622]/10 bg-[#faf8f5]/90 px-5 py-4 backdrop-blur-xl lg:px-10"><div className="mx-auto flex max-w-7xl items-center justify-between"><a href="/app" className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-xs font-bold text-white">D3</span><span className="font-serif">Diagnóstico Estratégico 360º</span></a><a href="/app" className="text-sm font-semibold text-[#a65e3f]">Voltar para minha área</a></div></header><main className="mx-auto max-w-7xl px-5 py-10 lg:px-10"><div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Resultado do seu diagnóstico</p><h1 className="mt-3 font-serif text-5xl tracking-[-0.04em]">Uma visão para agir.</h1><p className="mt-3 max-w-2xl text-lg leading-8 text-[#776e68]">Este resultado organiza o que foi informado e aponta onde a atenção pode gerar mais clareza.</p></div><div className="flex flex-wrap gap-2"><a href={`mailto:taynaracampos@hotmail.com?subject=${encodeURIComponent("Solicitação de correção | Diagnóstico Estratégico 360º")}&body=${encodeURIComponent(`Olá, Taynara.\n\nGostaria de solicitar uma correção na avaliação #${id}.\n\nMotivo:\n`)}`} className="inline-flex items-center rounded-full border border-[#a65e3f] px-4 py-2 text-sm font-semibold text-[#a65e3f]">Solicitar correção</a><Button variant="outline" onClick={() => setLocation(`/relatorio/${id}`)} className="rounded-full"><Printer className="mr-2 h-4 w-4" /> Ver relatório</Button><Button onClick={() => window.print()} className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]"><Download className="mr-2 h-4 w-4" /> Salvar PDF</Button></div></div><section className="mt-10 grid gap-5 lg:grid-cols-[.85fr_1.15fr]"><div className="rounded-[2rem] bg-[#2a2622] p-7 text-[#faf8f5] sm:p-10"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#eadfd6]">Visão geral</p><p className="mt-6 font-serif text-7xl">{result.overallScore ?? "—"}</p><p className="mt-1 text-sm text-[#eadfd6]">de 100 no instrumento</p></div><Badge className="bg-[#eadfd6] text-[#2a2622]">Confiança {result.confidenceLabel.toLowerCase()}</Badge></div><div className="mt-10 border-t border-white/15 pt-6"><p className="text-sm font-semibold">{result.overallScore === null ? "Ainda faltam informações" : result.overallScore < 50 ? "Ponto de partida definido" : result.overallScore < 75 ? "Parcialmente estruturado" : "Base consistente para avançar"}</p><p className="mt-2 text-sm leading-6 text-[#dfd5ce]">{result.completionPercent}% das perguntas receberam uma resposta pontuada. A classificação é própria deste diagnóstico e não é um benchmark de mercado.</p></div></div><div className="rounded-[2rem] border border-[#2a2622]/10 bg-white p-7 sm:p-10"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Por dimensão</p><h2 className="mt-2 font-serif text-2xl">Onde sua empresa está hoje</h2></div><Info className="h-5 w-5 text-[#a65e3f]" /></div><div className="mt-8 space-y-5">{result.dimensions.map(dimension => <div key={dimension.id}><div className="mb-2 flex items-center justify-between gap-4"><span className="text-sm font-medium">{dimension.title}</span><span className="text-xs font-semibold text-[#a65e3f]">{dimension.score ?? "—"} {dimension.score !== null && "/ 100"}</span></div><div className="h-2 rounded-full bg-[#e8e3de]"><div className="h-2 rounded-full bg-[#a65e3f]" style={{ width: `${dimension.score ?? 0}%` }} /></div><p className="mt-1 text-xs text-[#776e68]">{dimension.label} · {dimension.answered}/{dimension.total} respostas</p></div>)}</div></div></section><section className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_.9fr]"><div className="rounded-[2rem] border border-[#2a2622]/10 bg-white p-7 sm:p-10"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Prioridades sugeridas</p><h2 className="mt-2 font-serif text-3xl">Onde começar</h2><p className="mt-3 leading-7 text-[#776e68]">As prioridades abaixo são hipóteses de trabalho baseadas nas respostas. Elas não substituem uma análise aprofundada da operação.</p><div className="mt-8 space-y-4">{result.priorities.slice(0, 5).map((priority, index) => <div key={priority.dimensionId} className="rounded-2xl border border-[#2a2622]/10 p-5"><div className="flex gap-4"><span className="font-mono text-sm text-[#a65e3f]">0{index + 1}</span><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{priority.title}</h3><Badge variant="outline">{priority.score}/100</Badge></div><p className="mt-2 text-sm leading-6 text-[#776e68]">{priority.reason}</p><div className="mt-3 flex gap-2 text-sm font-medium text-[#a65e3f]"><ArrowRight className="h-4 w-4 shrink-0" /> {priority.nextStep}</div></div></div></div>)}</div></div><div className="space-y-5"><div className="rounded-[2rem] bg-[#f1e8e1] p-7 sm:p-8"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Pontos fortes</p><div className="mt-6 space-y-4">{result.strengths.length === 0 && <p className="text-sm leading-6 text-[#6b625c]">Nenhuma dimensão atingiu ainda a faixa “Parcialmente estruturado” (50/100). As bases a desenvolver estão nas prioridades ao lado.</p>}{result.strengths.map(item => <div key={item.title} className="flex items-center justify-between gap-4 border-b border-[#a65e3f]/15 pb-4"><span className="flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="h-4 w-4 text-[#a65e3f]" />{item.title}</span><span className="font-mono text-sm text-[#a65e3f]">{item.score}</span></div>)}</div></div><div className="rounded-[2rem] border border-[#2a2622]/10 bg-white p-7 sm:p-8"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Próximo passo</p><h2 className="mt-3 font-serif text-2xl">Transforme análise em plano.</h2><p className="mt-3 text-sm leading-6 text-[#776e68]">Se você quer sair do diagnóstico para uma priorização estruturada de objetivos, iniciativas e indicadores, agende seu Planejamento Estratégico Inteligente.</p><a href={whatsappUrl} target="_blank" rel="noreferrer" className="mt-6 inline-flex h-10 items-center justify-center rounded-full bg-[#a65e3f] px-5 text-sm font-semibold text-white transition hover:bg-[#86472f]">Agendar planejamento no WhatsApp <ArrowRight className="ml-2 h-4 w-4" /></a><Button onClick={() => setLocation("/app")} variant="outline" className="ml-2 mt-6 rounded-full">Voltar à minha área</Button></div></div></section>{result.gaps.length > 0 && <section className="mt-5 rounded-[2rem] border border-[#b98263]/30 bg-[#f8eee8] p-7 sm:p-8"><div className="flex gap-3"><Info className="mt-0.5 h-5 w-5 shrink-0 text-[#9a573c]" /><div><h2 className="font-semibold text-[#6b3f2f]">Lacunas de informação</h2><p className="mt-2 text-sm leading-6 text-[#7a5545]">Esses pontos indicam onde ampliar as informações disponíveis antes de tomar decisões importantes.</p><ul className="mt-3 space-y-1 text-sm text-[#7a5545]">{result.gaps.map(gap => <li key={gap}>• {gap}</li>)}</ul></div></div></section>}</main></div>;
}

function ContactOptIn() {
  const company = trpc.company.current.useQuery();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState(false);
  const save = trpc.company.contact.useMutation({ onSuccess: () => { setDone(true); company.refetch(); }, onError: error => toast.error(error.message) });
  if (company.isLoading || !company.data) return null;
  if (done || (company.data.phone && company.data.responsibleName)) return <p className="mt-6 rounded-2xl bg-[#e6efe6] p-4 text-sm text-[#3d6b45]">Pronto! Seus dados de contato estão salvos. Se você contratar o relatório completo, te aviso pelo WhatsApp quando ele for liberado.</p>;
  return <form onSubmit={event => { event.preventDefault(); save.mutate({ responsibleName: name || undefined, phone: phone || undefined, marketingConsent: consent }); }} className="mt-6 rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-5">
    <p className="font-semibold">Quer receber um aviso no WhatsApp?</p>
    <p className="mt-1 text-sm leading-6 text-[#776e68]">Se você contratar o relatório completo, te aviso quando ele for liberado. É opcional.</p>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {!company.data.responsibleName && <input value={name} onChange={event => setName(event.target.value)} placeholder="Seu nome" aria-label="Seu nome" className="h-11 rounded-full border border-[#2a2622]/15 px-4 text-sm outline-none focus:border-[#a65e3f]" />}
      <input value={phone} onChange={event => setPhone(event.target.value)} inputMode="tel" placeholder="WhatsApp com DDD" aria-label="WhatsApp com DDD" className="h-11 rounded-full border border-[#2a2622]/15 px-4 text-sm outline-none focus:border-[#a65e3f]" />
    </div>
    <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-[#776e68]"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} className="mt-0.5 accent-[#a65e3f]" />Aceito receber conteúdos e novidades por e-mail e WhatsApp.</label>
    <Button type="submit" disabled={save.isPending || (!phone && !name)} variant="outline" className="mt-4 rounded-full border-[#a65e3f] text-[#a65e3f]">{save.isPending ? "Salvando…" : "Quero ser avisada(o)"}</Button>
  </form>;
}

type Preview = {
  overallScore: number | null;
  overallLabel: string;
  confidenceLabel: string;
  notInformed?: number;
  dimensions: { id: string; title: string; score: number | null; label: string }[];
  topPriority: { title: string; score: number | null; label: string; reading: string; firstStep: string; weakPoints: string[] } | null;
  lockedPriorities: number;
};

function PaymentGate({ assessmentId, preview, onCheckout, pending, processing, onApplyCoupon, couponPending, couponPrice, couponCode, onConfirmFree, onRemoveCoupon }: { assessmentId: number; preview?: Preview; onCheckout: () => void; pending: boolean; processing?: boolean; onApplyCoupon: (code: string) => void; couponPending: boolean; couponPrice: number | null; couponCode: string | null; onConfirmFree: () => void; onRemoveCoupon: () => void }) {
  const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const free = couponPrice === 0;
  const [showCoupon, setShowCoupon] = useState(false);
  const [code, setCode] = useState("");
  const priceLabel = couponPrice === null ? "R$ 497" : (couponPrice / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const score = preview?.overallScore ?? null;
  const top = preview?.topPriority;
  const profile = preview ? getProfile(preview.overallScore, preview.dimensions) : null;
  const locked = [
    `${preview?.lockedPriorities ?? 4} prioridades seguintes, com impacto e urgência`,
    "O que tratar em cada uma das 8 dimensões: leitura, por onde começar, ações e sinal de avanço",
    "Perguntas estratégicas para decidir os próximos passos",
    "Revisão especializada: um especialista confere cada recomendação antes da liberação, em até 72h",
  ];

  const offer = <div className="rounded-2xl border border-[#a65e3f]/20 bg-[#f1e8e1] p-5">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#a65e3f]">Relatório completo com revisão especializada</p>
    <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">{couponPrice !== null && <span className="text-lg text-[#776e68] line-through">R$ 497</span>}<span className="font-serif text-4xl text-[#a65e3f]">{priceLabel}</span><span className="text-sm text-[#776e68]">no Pix ou em até 3x sem juros no cartão</span></div>
    {processing && <p className="mt-4 rounded-xl bg-white/70 p-3 text-sm leading-6 text-[#514943]">Seu pagamento está em processamento. Se você escolheu Pix, conclua o pagamento no app do seu banco. Esta página se atualiza sozinha assim que o Mercado Pago confirmar.</p>}
    {couponPrice !== null && couponCode && <div className="mt-4 rounded-xl border border-[#a65e3f]/25 bg-white p-4 text-sm">
      <div className="flex justify-between gap-4 text-[#5f5650]"><span>Valor</span><span>{brl(PRICE_IN_CENTS)}</span></div>
      <div className="mt-1 flex justify-between gap-4 text-[#4a6346]"><span>Cupom {couponCode}</span><span>− {brl(PRICE_IN_CENTS - couponPrice)}</span></div>
      <div className="mt-2 flex justify-between gap-4 border-t border-[#2a2622]/10 pt-2 text-base font-bold text-[#2a2622]"><span>Total</span><span>{brl(couponPrice)}</span></div>
      <p className="mt-2 text-xs leading-5 text-[#776e68]">{free ? `Total: R$ 0,00 (desconto de ${brl(PRICE_IN_CENTS)} aplicado). Nada será cobrado e nenhum dado de pagamento é pedido.` : `Total: ${brl(couponPrice)} (desconto de ${brl(PRICE_IN_CENTS - couponPrice)} aplicado).`}</p>
      <button type="button" onClick={onRemoveCoupon} className="mt-2 text-xs font-semibold text-[#a65e3f] underline underline-offset-2">Remover cupom</button>
    </div>}
    {free
      ? <Button onClick={onConfirmFree} disabled={couponPending} className="mt-5 h-12 w-full rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f] sm:w-auto sm:px-7">{couponPending ? "Liberando…" : "Confirmar e liberar sem custo"}<ArrowRight className="ml-2 h-4 w-4" /></Button>
      : <Button onClick={onCheckout} disabled={pending} className="mt-5 h-12 w-full rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f] sm:w-auto sm:px-7">{pending ? "Abrindo pagamento…" : "Quero a leitura especializada do meu diagnóstico"}<ArrowRight className="ml-2 h-4 w-4" /></Button>}
    {!free && <p className="mt-3 text-xs leading-5 text-[#776e68]">Pagamento seguro pelo Mercado Pago. Para parcelar, escolha <strong>Cartão de crédito</strong> na tela do Mercado Pago: as opções em até 3x aparecem depois de informar o cartão.</p>}
    <div className="mt-4 border-t border-[#a65e3f]/15 pt-4">{!showCoupon ? <button type="button" onClick={() => setShowCoupon(true)} className="text-sm font-semibold text-[#a65e3f] underline underline-offset-4">Tenho um cupom de desconto</button> : <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); if (code.trim()) onApplyCoupon(code.trim()); }}><input value={code} onChange={event => setCode(event.target.value.toUpperCase())} placeholder="Código do cupom" aria-label="Código do cupom" className="h-11 min-w-0 flex-1 rounded-full border border-[#2a2622]/15 bg-white px-4 text-sm uppercase tracking-wide outline-none focus:border-[#a65e3f]" /><Button type="submit" disabled={couponPending || !code.trim()} variant="outline" className="h-11 rounded-full border-[#a65e3f] px-5 text-[#a65e3f]">{couponPending ? "Aplicando…" : "Aplicar cupom"}</Button></form>}</div>
  </div>;

  return <div lang="pt-BR" className="min-h-screen bg-[#faf8f5] px-5 py-10 text-[#2a2622] sm:py-16"><div className="mx-auto max-w-6xl">
    <div className="mb-8"><a href="/app" className="flex items-center gap-3 text-sm font-semibold text-[#a65e3f]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-xs font-bold text-white">D3</span>Voltar para minha área</a></div>
    <div className="grid items-start gap-10 lg:grid-cols-[1.05fr_.95fr]">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Resultado inicial · gratuito</p>
        <p className="mt-6 text-sm font-semibold uppercase tracking-[0.18em] text-[#776e68]">Seu perfil</p>
        <h1 className="mt-2 max-w-xl font-serif text-5xl tracking-[-0.04em] sm:text-6xl" style={{ color: LEVELS[levelFor(score)].text }}>{profile?.name ?? "Calculando…"}</h1>
        {profile && profileStage(score) && <p className="mt-2 text-sm font-semibold uppercase tracking-[0.16em] text-[#776e68]">Momento: {profileStage(score)}</p>}
        {profile && <p className="mt-5 max-w-xl text-justify text-lg leading-8 [hyphens:auto] text-[#514943]">{profile.summary}</p>}
        <p className="mt-4 max-w-xl text-sm leading-6 text-[#776e68]">Abaixo está a sua prioridade nº 1 e o primeiro passo para começar. O relatório completo mostra o que tratar em cada dimensão, com ações pensadas para a sua realidade.</p>
        <ShareResult assessmentId={assessmentId} />
        {top && <div className="mt-8 rounded-[1.5rem] bg-[#2a2622] p-6 text-[#faf8f5]">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#eadfd6]">Sua prioridade nº 1</p><span className="font-mono text-sm text-[#e8b79f]">{top.score ?? "—"}/100 · {top.label}</span></div>
          <h2 className="mt-3 font-serif text-3xl">{top.title}</h2>
          <p className="mt-3 text-justify leading-7 [hyphens:auto] text-[#dfd5ce]">{top.reading}</p>
          {top.weakPoints.length > 0 && <ul className="mt-4 space-y-1 text-sm text-[#dfd5ce]">{top.weakPoints.map(point => <li key={point}>• {point}</li>)}</ul>}
          <div className="mt-5 rounded-xl bg-white/10 p-4"><p className="text-xs font-bold uppercase tracking-wide text-[#e8b79f]">Comece por</p><p className="mt-1 font-semibold leading-6">{top.firstStep}</p></div>
        </div>}
        <div className="mt-6 rounded-[1.5rem] border border-dashed border-[#2a2622]/20 bg-white p-6">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#a65e3f]"><LockKeyhole className="h-4 w-4" /> No relatório completo</p>
          <ul className="mt-4 space-y-3">{locked.map(item => <li key={item} className="flex gap-3 text-sm leading-6 text-[#514943]"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#a65e3f]" />{item}</li>)}</ul>
        </div>
        <div className="mt-6">{offer}</div>
        <ContactOptIn />
      </div>
      <div className="relative rounded-[2rem] border border-[#2a2622]/10 bg-white p-5 shadow-[0_30px_80px_rgba(13,79,86,.12)] sm:p-7 lg:sticky lg:top-8">
        <div className="border-b border-[#2a2622]/10 pb-5"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a65e3f]">Visão geral</p><h2 className="mt-2 font-serif text-2xl">Seu raio-x</h2></div>
        <div className="py-4"><p className="text-sm font-semibold">Índice geral</p><div className="flex justify-center"><GaugeChart score={score} size={230} /></div><p className="text-center text-xs font-semibold text-[#a65e3f]">Confiança {preview?.confidenceLabel?.toLowerCase() ?? "—"}</p>{preview && <p className="mx-auto mt-2 max-w-xs text-center text-[11px] leading-5 text-[#776e68]">{confidenceExplanation(preview.confidenceLabel, preview.notInformed ?? 0)}</p>}</div>
        <div className="border-t border-[#2a2622]/10 pt-5"><p className="text-sm font-semibold">Seu negócio em 8 dimensões</p>{preview && <RadarChart dimensions={preview.dimensions} />}</div>
        <p className="mt-6 rounded-xl bg-[#faf8f5] p-3 text-xs leading-5 text-[#776e68]">As notas mostram o grau de organização de cada área segundo este instrumento. Não são comparação com o mercado.</p>
      </div>
    </div>
  </div></div>;
}

function Loading() { return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] text-sm text-[#776e68]">Calculando seu resultado…</div>; }
function ErrorState() { return <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#faf8f5] p-6 text-center"><RefreshCw className="h-8 w-8 text-[#a65e3f]" /><p>Não foi possível carregar este resultado.</p><a href="/app" className="text-sm font-semibold text-[#a65e3f]">Voltar para minha área</a></div>; }
