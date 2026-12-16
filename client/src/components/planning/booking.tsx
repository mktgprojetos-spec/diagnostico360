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
  return <p className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><Gift className="h-4 w-4 shrink-0" /> Crédito em serviços: <strong>{formatBRL(credit.amountInCents / 100)}</strong> até {fmtDate(credit.expiresAt)}.</p>;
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
      if (result.paid) toast.success("Pagamento confirmado.");
      else toast.message("Pagamento em processamento.");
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
  const offer = Object.values(data.quotes).find(quote => quote.label)?.label;
  return (
    <section id="planejamento" className={`${shell} bg-white`}>
      <p className={eyebrow}>Planejamento Estratégico Inteligente</p>
      <h2 className="mt-2 font-serif text-3xl">Escolha o prazo do seu planejamento</h2>
      <p className="mt-2 text-sm text-[#4a433e]">Inclui sessão de clareza, metas, plano de ação e roadmap.{offer ? <> <strong className="text-[#86472f]">{offer}.</strong></> : null}</p>
      <Steps current={0} />
      <div className="mt-5"><TierCards compact selected={period} onSelect={setPeriod} objectivesCount={data.objectives.length || undefined} quotes={data.quotes} /></div>
      <div className="mt-5 rounded-2xl bg-[#faf8f5] p-5">
        <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-[#a65e3f]" /> Condições</p>
        <ul className="mt-2 space-y-1.5 text-sm text-[#4a433e]">{PLAN_TERMS.map(term => <li key={term} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#a65e3f]" />{term}</li>)}</ul>
        <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} className="h-4 w-4 accent-[#a65e3f]" />
          Li e concordo com as condições.
        </label>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" disabled={!period || !accepted || checkout.isPending} onClick={() => period && checkout.mutate({ assessmentId: data.assessmentId, period, acceptTerms: true })} className={primary}>{checkout.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{checkout.isPending ? "Abrindo pagamento…" : "Contratar e pagar"} <ArrowRight className="h-4 w-4" /></button>
        <span className="text-xs text-[#776e68]">{!period ? "Escolha um prazo." : !accepted ? "Aceite as condições." : "Pix ou 3x sem juros, pelo Mercado Pago."}</span>
      </div>
      <p className="mt-3 text-xs text-[#9b8f87]">Os resultados dependem da execução das ações.</p>
      <CreditNote credit={data.credit} />
    </section>
  );
}

function BookingStep({ data, onDone }: { data: StepData<"agendar">; onDone: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const confirm = trpc.planning.confirmBooking.useMutation({
    onSuccess: result => { toast.success(`Sessão registrada para ${fmt(result.scheduledFor)}.`); setEditing(false); onDone(); },
    onError: error => toast.error(error.message),
  });
  const tier = data.period ? PLAN_TIERS[data.period] : null;
  const openCalendar = () => { if (data.url) window.open(data.url, "_blank", "noopener,noreferrer"); };
  const scheduled = data.scheduledFor && !editing;
  const from = data.bookableFrom ? new Date(data.bookableFrom) : null;
  const minValue = toLocalInput(from && from.getTime() > Date.now() ? from : new Date());

  return (
    <section id="planejamento" className={`${shell} bg-[#f8eee8]`}>
      <p className={eyebrow}>Planejamento {tier?.label ?? ""} · contratado</p>
      {scheduled ? (
        <>
          <h2 className="mt-2 flex items-center gap-2 font-serif text-3xl"><CalendarCheck className="h-7 w-7 text-[#a65e3f]" /> Sessão de clareza agendada</h2>
          <p className="mt-2 text-sm text-[#4a433e]"><strong className="capitalize">{fmt(data.scheduledFor!)}</strong>. O link da reunião está no convite enviado ao seu e-mail.</p>
          <Steps current={1} />
          <div className="mt-4 flex flex-wrap gap-2">
            {data.url && <button type="button" onClick={openCalendar} className={ghost}>Remarcar <ExternalLink className="h-3.5 w-3.5" /></button>}
            <button type="button" onClick={() => setEditing(true)} className={ghost}>Corrigir data</button>
          </div>
        </>
      ) : !data.canBook && from ? (
        <>
          <h2 className="mt-2 flex items-center gap-2 font-serif text-3xl"><Lock className="h-6 w-6 text-[#a65e3f]" /> Agende sua sessão a partir de {fmtDate(from)}</h2>
          <p className="mt-2 text-sm text-[#4a433e]">Pagamento confirmado. Até lá, preparamos a análise do seu diagnóstico.</p>
          <Steps current={1} />
        </>
      ) : (
        <>
          <h2 className="mt-2 font-serif text-3xl">Agende sua sessão de clareza</h2>
          <p className="mt-2 text-sm text-[#4a433e]">Reunião online para validar o diagnóstico e definir metas e prioridades.</p>
          <Steps current={1} />
          <div className="mt-4 flex flex-wrap items-end gap-3">
            {data.url && <button type="button" onClick={openCalendar} className={primary}><CalendarDays className="h-4 w-4" /> 1. Escolher horário</button>}
            <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); if (value) confirm.mutate({ planId: data.planId, scheduledFor: new Date(value).toISOString() }); }}>
              <label className="text-xs font-semibold text-[#4a433e]">2. Informe o horário escolhido
                <input type="datetime-local" value={value} min={minValue} onChange={event => setValue(event.target.value)} required className="mt-1 block rounded-xl border border-[#2a2622]/15 bg-white px-3 py-2 text-sm font-normal" />
              </label>
              <button type="submit" disabled={!value || confirm.isPending} className="inline-flex items-center gap-2 rounded-full bg-[#2a2622] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40">{confirm.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Confirmar</button>
            </form>
          </div>
          {!data.url && <p className="mt-3 text-xs text-[#776e68]">A consultora vai te enviar o link da agenda.</p>}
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
      toast.success(result.status === "recusada" ? `Mantido o plano ${from.label}.` : result.status === "credito" ? `Plano ${to.label}. ${value} em crédito de serviços.` : `Plano ${to.label}. ${value} serão devolvidos.`);
      onDone();
    },
    onError: error => toast.error(error.message),
  });
  const busy = pay.isPending || respond.isPending;
  const upgrade = adjustment.kind === "upgrade";
  return (
    <section id="planejamento" className={`${shell} bg-white`}>
      <p className={eyebrow}>Resultado da sessão de clareza</p>
      <h2 className="mt-2 font-serif text-3xl">Sugestão: {upgrade ? "ampliar" : "reduzir"} para o plano {to.label}</h2>
      <p className="mt-2 text-sm text-[#4a433e]">{upgrade ? <>Diferença a pagar: <strong>{value}</strong>.</> : <>Diferença a seu favor: <strong>{value}</strong>, em crédito de serviços (válido por 6 meses) ou devolvida.</>}</p>
      {adjustment.note && <blockquote className="mt-3 rounded-2xl border-l-4 border-[#a65e3f] bg-[#faf8f5] px-4 py-3 text-sm text-[#4a433e]">{adjustment.note}</blockquote>}
      <Steps current={1} />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {upgrade ? (
          <button type="button" disabled={busy} onClick={() => pay.mutate({ planId: data.planId })} className={primary}>{pay.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Ampliar e pagar {value}</button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => respond.mutate({ planId: data.planId, choice: "credito" })} className={primary}><Gift className="h-4 w-4" /> Aceitar com crédito</button>
            <button type="button" disabled={busy} onClick={() => respond.mutate({ planId: data.planId, choice: "devolucao" })} className={ghost}>Aceitar com devolução</button>
          </>
        )}
        <button type="button" disabled={busy} onClick={() => respond.mutate({ planId: data.planId, choice: "manter" })} className={ghost}>Manter o plano {from.label}</button>
      </div>
    </section>
  );
}

function BuildingStep({ data }: { data: StepData<"construcao"> }) {
  const tier = data.period ? PLAN_TIERS[data.period] : null;
  return (
    <section id="planejamento" className={`${shell} bg-[#f8eee8]`}>
      <p className={eyebrow}>Planejamento {tier?.label ?? ""}</p>
      <h2 className="mt-2 flex items-center gap-2 font-serif text-3xl"><Hammer className="h-6 w-6 text-[#a65e3f]" /> Seu planejamento está em construção</h2>
      <p className="mt-2 text-sm text-[#4a433e]">Ele aparece aqui quando estiver pronto.</p>
      <Steps current={2} />
      <CreditNote credit={data.credit} />
    </section>
  );
}
