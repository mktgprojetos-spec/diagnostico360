import { ArrowRight, CalendarCheck, CalendarDays, Check, ExternalLink, Gift, Hammer, Loader2, Lock, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../../server/routers";
import { trpc } from "@/lib/trpc";
import { PLAN_TIERS, formatBRL, type PlanPeriod } from "@shared/planning";
import { PLAN_TERMS, fmtDate } from "@shared/planAdjustment";
import { TierCards } from "./contract";

const fmt = (value: Date | string) => new Date(value).toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" });
const toLocalInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

const shell = "rounded-[2rem] border border-[#a65e3f]/25 p-7 print:hidden";
const eyebrow = "text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]";
const primary = "inline-flex items-center gap-2 rounded-full bg-[#a65e3f] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#86472f] disabled:opacity-40";
const ghost = "inline-flex items-center gap-2 rounded-full border border-[#2a2622]/15 bg-white px-4 py-2 text-xs font-semibold disabled:opacity-40";

/** Os passos da jornada, para o cliente sempre saber onde está e o que vem depois. */
const STEPS = ["Contratação", "Sessão de clareza", "Construção do plano", "Plano e roadmap"] as const;
function Steps({ current }: { current: number }) {
  return (
    <ol className="mt-4 flex flex-wrap gap-2 text-[11px] font-semibold" aria-label="Etapas do planejamento">
      {STEPS.map((label, index) => (
        <li key={label} aria-current={index === current ? "step" : undefined} className={`flex items-center gap-1.5 rounded-full px-3 py-1 ${index < current ? "bg-emerald-50 text-emerald-800" : index === current ? "bg-[#2a2622] text-white" : "bg-white text-[#776e68]"}`}>
          {index < current ? <Check className="h-3 w-3" /> : <span>{index + 1}</span>} {label}
        </li>
      ))}
    </ol>
  );
}

function CreditNote({ credit }: { credit: { amountInCents: number; expiresAt: string } | null }) {
  if (!credit) return null;
  return <p className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><Gift className="h-4 w-4 shrink-0" /> Você tem <strong>{formatBRL(credit.amountInCents / 100)}</strong> de crédito em serviços de marketing, válido até {fmtDate(credit.expiresAt)}.</p>;
}

/**
 * Jornada do Planejamento Estratégico Inteligente na Minha área:
 * contratar (com as condições) → agendar a sessão a partir do 8º dia → responder ao ajuste de prazo → plano em construção.
 */
export function PlanJourneyCard() {
  const utils = trpc.useUtils();
  const journey = trpc.planning.journey.useQuery(undefined, { retry: false });
  const refresh = () => void utils.planning.journey.invalidate();
  const confirm = trpc.planning.confirmPayment.useMutation({
    onSuccess: result => {
      if (result.paid) toast.success("Pagamento confirmado. Obrigada pela confiança!");
      else toast.message("Pagamento em processamento. Assim que for aprovado, esta página atualiza.");
      refresh();
    },
  });
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const planId = Number(params.get("plano"));
    const paymentId = params.get("payment_id") ?? params.get("collection_id");
    if (planId && paymentId && /^\d+$/.test(paymentId)) confirm.mutate({ planId, paymentId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const data = journey.data;
  if (!data) return null;
  if (data.step === "contratar") return <ContractStep data={data} />;
  if (data.step === "agendar") return <BookingStep data={data} onDone={refresh} />;
  if (data.step === "ajuste") return <AdjustmentStep data={data} onDone={refresh} />;
  if (data.step === "publicado") return <CreditNote credit={data.credit} />;
  return <BuildingStep data={data} />;
}

type Journey = NonNullable<inferRouterOutputs<AppRouter>["planning"]["journey"]>;
type StepData<S extends Journey["step"]> = Extract<Journey, { step: S }>;

function ContractStep({ data }: { data: StepData<"contratar"> }) {
  const [period, setPeriod] = useState<PlanPeriod | null>(null);
  const [accepted, setAccepted] = useState(false);
  const checkout = trpc.planning.checkout.useMutation({ onSuccess: result => { window.location.href = result.url; }, onError: error => toast.error(error.message) });
  return (
    <section id="planejamento" className={`${shell} bg-white`}>
      <p className={eyebrow}>Próximo passo · Planejamento Estratégico Inteligente</p>
      <h2 className="mt-2 font-serif text-3xl">Transforme o diagnóstico em um plano para o seu negócio</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-[#4a433e]">Assim que você decide avançar, nós realizamos uma sessão de clareza para definir as metas e indicadores, priorizar os problemas e os projetos, e você recebe o plano de ação completo, com o roadmap para acompanhar. A sessão está incluída em todos os prazos.</p>
      <Steps current={0} />
      <div className="mt-5"><TierCards selected={period} onSelect={setPeriod} objectivesCount={data.objectives.length || undefined} quotes={data.quotes} /></div>
      <div className="mt-5 rounded-2xl bg-[#faf8f5] p-5">
        <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-[#a65e3f]" /> Como funciona a contratação</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-5 text-[#4a433e]">{PLAN_TERMS.map(term => <li key={term}>{term}</li>)}</ul>
        <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm">
          <input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} className="mt-1 h-4 w-4 accent-[#a65e3f]" />
          <span>Li e concordo com as condições de contratação.</span>
        </label>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" disabled={!period || !accepted || checkout.isPending} onClick={() => period && checkout.mutate({ assessmentId: data.assessmentId, period, acceptTerms: true })} className={primary}>{checkout.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{checkout.isPending ? "Abrindo pagamento…" : "Contratar e pagar"} <ArrowRight className="h-4 w-4" /></button>
        <span className="text-xs text-[#776e68]">{!period ? "Escolha um prazo. " : !accepted ? "Marque que leu as condições. " : ""}Pagamento seguro pelo Mercado Pago · Pix ou até 3x sem juros no cartão. Nenhuma etapa garante resultado: a eficácia depende da execução.</span>
      </div>
      <CreditNote credit={data.credit} />
    </section>
  );
}

function BookingStep({ data, onDone }: { data: StepData<"agendar">; onDone: () => void }) {
  const [opened, setOpened] = useState(false);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const confirm = trpc.planning.confirmBooking.useMutation({
    onSuccess: result => { toast.success(`Sessão de clareza registrada para ${fmt(result.scheduledFor)}.`); setEditing(false); onDone(); },
    onError: error => toast.error(error.message),
  });
  const tier = data.period ? PLAN_TIERS[data.period] : null;
  const openCalendar = () => { if (data.url) window.open(data.url, "_blank", "noopener,noreferrer"); setOpened(true); };
  const scheduled = data.scheduledFor && !editing;
  const from = data.bookableFrom ? new Date(data.bookableFrom) : null;
  const minValue = toLocalInput(from && from.getTime() > Date.now() ? from : new Date());

  return (
    <section id="planejamento" className={`${shell} bg-[#f8eee8]`}>
      <p className={eyebrow}>Planejamento Estratégico Inteligente{tier ? ` · ${tier.label}` : ""} · contratado</p>
      {scheduled ? (
        <>
          <h2 className="mt-2 flex items-center gap-2 font-serif text-3xl"><CalendarCheck className="h-7 w-7 text-[#a65e3f]" /> Sessão de clareza agendada</h2>
          <p className="mt-2 text-sm leading-6 text-[#4a433e]">Para <strong className="capitalize">{fmt(data.scheduledFor!)}</strong>. O convite com o link da reunião chega no seu e-mail pelo Google Agenda. Na sessão validamos o diagnóstico, alinhamos os objetivos e confirmamos o prazo ideal do plano.</p>
          <Steps current={1} />
          <div className="mt-4 flex flex-wrap gap-2">
            {data.url && <button type="button" onClick={openCalendar} className={ghost}>Remarcar na agenda <ExternalLink className="h-3.5 w-3.5" /></button>}
            <button type="button" onClick={() => setEditing(true)} className={ghost}>Corrigir data informada</button>
          </div>
        </>
      ) : !data.canBook && from ? (
        <>
          <h2 className="mt-2 flex items-center gap-2 font-serif text-3xl"><Lock className="h-6 w-6 text-[#a65e3f]" /> Sua sessão pode ser agendada a partir de {fmtDate(from)}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#4a433e]">Pagamento confirmado{data.paidAt ? ` em ${fmtDate(data.paidAt)}` : ""}. Nestes primeiros dias preparamos a análise do seu diagnóstico para a sessão de clareza, que está incluída no seu plano. A partir de {fmtDate(from)} esta área mostra o botão para escolher o horário.</p>
          <Steps current={1} />
        </>
      ) : (
        <>
          <h2 className="mt-2 font-serif text-3xl">Agende sua sessão de clareza</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#4a433e]">Uma reunião online, incluída no seu plano, para validar o diagnóstico, levantar o que não aparece no questionário, definir metas e indicadores e priorizar problemas e projetos. Ao final, confirmamos se o prazo contratado é o mais adequado.</p>
          <Steps current={1} />
          <ol className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <li className="rounded-2xl bg-white p-4">
              <p className="font-semibold">1. Escolha um horário</p>
              <p className="mt-1 text-xs leading-5 text-[#6b625c]">A agenda mostra só os horários disponíveis{from ? `; escolha a partir de ${fmtDate(from)}` : ""}. Ao confirmar, você recebe o convite com o link do Google Meet.</p>
              {data.url ? <button type="button" onClick={openCalendar} className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#a65e3f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#86472f]"><CalendarDays className="h-4 w-4" /> Escolher data e horário</button>
                : <p className="mt-3 text-xs text-[#776e68]">A consultora vai te enviar o link da agenda.</p>}
            </li>
            <li className={`rounded-2xl bg-white p-4 ${opened || editing ? "" : "opacity-80"}`}>
              <p className="font-semibold">2. Informe o horário escolhido</p>
              <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={event => { event.preventDefault(); if (value) confirm.mutate({ planId: data.planId, scheduledFor: new Date(value).toISOString() }); }}>
                <input type="datetime-local" value={value} min={minValue} onChange={event => setValue(event.target.value)} required aria-label="Data e horário da sessão" className="rounded-xl border border-[#2a2622]/15 bg-white px-3 py-2 text-sm" />
                <button type="submit" disabled={!value || confirm.isPending} className="inline-flex items-center gap-2 rounded-full bg-[#2a2622] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">{confirm.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Confirmar</button>
              </form>
              <p className="mt-2 text-xs leading-5 text-[#6b625c]">Assim a consultora prepara a sessão com base no seu diagnóstico.</p>
            </li>
          </ol>
        </>
      )}
      <CreditNote credit={data.credit} />
    </section>
  );
}

function AdjustmentStep({ data, onDone }: { data: StepData<"ajuste">; onDone: () => void }) {
  const { adjustment } = data;
  const from = PLAN_TIERS[adjustment.from];
  const to = PLAN_TIERS[adjustment.to];
  const value = formatBRL(adjustment.amountInCents / 100);
  const pay = trpc.planning.adjustmentCheckout.useMutation({ onSuccess: result => { window.location.href = result.url; }, onError: error => toast.error(error.message) });
  const respond = trpc.planning.respondAdjustment.useMutation({
    onSuccess: result => {
      toast.success(result.status === "recusada" ? `Combinado: seguimos com o prazo ${from.label}.` : result.status === "credito" ? `Prazo ajustado para ${to.label}. ${value} viraram crédito em serviços.` : `Prazo ajustado para ${to.label}. A consultora vai devolver ${value}.`);
      onDone();
    },
    onError: error => toast.error(error.message),
  });
  const busy = pay.isPending || respond.isPending;
  const upgrade = adjustment.kind === "upgrade";
  return (
    <section id="planejamento" className={`${shell} bg-white`}>
      <p className={eyebrow}>Sessão de clareza concluída · sugestão de prazo</p>
      <h2 className="mt-2 font-serif text-3xl">{upgrade ? `Sugerimos ampliar para o plano ${to.label}` : `Sugerimos ajustar para o plano ${to.label}`}</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-[#4a433e]">
        {upgrade
          ? <>Depois da análise, o prazo {to.label} ({to.months} meses) cabe melhor nos objetivos que alinhamos. Você paga apenas a diferença: <strong>{value}</strong>.</>
          : <>Depois da análise, o prazo {to.label} ({to.months} meses) já dá conta dos objetivos que alinhamos. A diferença de <strong>{value}</strong> vira crédito em serviços de marketing por 6 meses ou, se preferir, é devolvida.</>}
      </p>
      {adjustment.note && <blockquote className="mt-4 rounded-2xl border-l-4 border-[#a65e3f] bg-[#faf8f5] px-4 py-3 text-sm leading-6 text-[#4a433e]">{adjustment.note}</blockquote>}
      <Steps current={1} />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {upgrade ? (
          <button type="button" disabled={busy} onClick={() => pay.mutate({ planId: data.planId })} className={primary}>{pay.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Ampliar para {to.label} · pagar {value}</button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => respond.mutate({ planId: data.planId, choice: "credito" })} className={primary}><Gift className="h-4 w-4" /> Ajustar e receber {value} em crédito</button>
            <button type="button" disabled={busy} onClick={() => respond.mutate({ planId: data.planId, choice: "devolucao" })} className={ghost}>Ajustar e receber a devolução</button>
          </>
        )}
        <button type="button" disabled={busy} onClick={() => respond.mutate({ planId: data.planId, choice: "manter" })} className={ghost}>Manter o plano {from.label}</button>
      </div>
      <p className="mt-3 text-xs text-[#776e68]">É uma sugestão: você pode manter o prazo contratado. A construção do plano começa assim que você responder.</p>
    </section>
  );
}

function BuildingStep({ data }: { data: StepData<"construcao"> }) {
  const tier = data.period ? PLAN_TIERS[data.period] : null;
  return (
    <section id="planejamento" className={`${shell} bg-[#f8eee8]`}>
      <p className={eyebrow}>Planejamento Estratégico Inteligente{tier ? ` · ${tier.label}` : ""}</p>
      <h2 className="mt-2 flex items-center gap-2 font-serif text-3xl"><Hammer className="h-6 w-6 text-[#a65e3f]" /> Seu planejamento está em construção</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-[#4a433e]">A sessão de clareza foi concluída{data.sessionDoneAt ? ` em ${fmtDate(data.sessionDoneAt)}` : ""}. Agora a consultora organiza as análises, prioriza problemas e projetos e monta o plano de ação com o roadmap. Quando estiver pronto, ele aparece aqui na Minha área.</p>
      <Steps current={2} />
      <CreditNote credit={data.credit} />
    </section>
  );
}
