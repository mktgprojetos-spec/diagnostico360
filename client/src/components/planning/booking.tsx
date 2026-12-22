import { ArrowRight, CalendarDays, Check, Compass, ExternalLink, Gift, Hammer, ListOrdered, Loader2, ShieldCheck, Target, Video } from "lucide-react";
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
export function PlanJourneyCard({ contractOpen = true }: { contractOpen?: boolean }) {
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
  // Chegou por um link para #planejamento (botões do relatório e do topo): rola até o cartão quando ele aparece.
  useEffect(() => {
    if (data && window.location.hash === "#planejamento") window.setTimeout(() => document.getElementById("planejamento")?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }, [Boolean(data)]);
  if (!data) return null;
  if (data.step === "contratar") return contractOpen ? <ContractStep data={data} /> : null;
  if (data.step === "agendar") return <BookingStep data={data} onDone={refresh} />;
  if (data.step === "publicado") return <CreditNote credit={data.credit} />;
  return <BuildingStep data={data} />;
}

type Journey = NonNullable<inferRouterOutputs<AppRouter>["planning"]["journey"]>;
type StepData<S extends Journey["step"]> = Extract<Journey, { step: S }>;

function ContractStep({ data }: { data: StepData<"contratar"> }) {
  const [period, setPeriod] = useState<PlanPeriod | null>(null);
  const [accepted, setAccepted] = useState(false);
  const checkout = trpc.planning.checkout.useMutation({ onSuccess: result => { window.location.href = result.url; }, onError: error => toast.error(error.message) });
  const track = trpc.journey.track.useMutation();
  const choose = (next: PlanPeriod) => { setPeriod(next); track.mutate({ event: "planejamento_prazo_escolhido", source: next, assessmentId: data.assessmentId }); };
  const offer = Object.values(data.quotes).find(quote => quote.label)?.label;
  return (
    <section id="planejamento" className={`${shell} bg-white`}>
      <p className={eyebrow}>Planejamento Estratégico Inteligente</p>
      <h2 className="mt-2 font-serif text-3xl">Escolha o prazo do seu planejamento</h2>
      <p className="mt-2 text-sm text-[#4a433e]">Inclui sessão de clareza, metas, plano de ação e roadmap.{offer ? <> <strong className="text-[#86472f]">{offer}.</strong></> : null}</p>
      <Steps current={0} />
      <div className="mt-5"><TierCards compact selected={period} onSelect={choose} objectivesCount={data.objectives.length || undefined} quotes={data.quotes} /></div>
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
        <span className="text-xs text-[#776e68]">{!period ? "Escolha um prazo." : !accepted ? "Aceite as condições." : "Pix ou cartão em até 3x sem juros, pelo Mercado Pago."}</span>
      </div>
      <p className="mt-3 text-xs text-[#9b8f87]">Os resultados dependem da execução das ações.</p>
      <CreditNote credit={data.credit} />
    </section>
  );
}

const SESSION_GAINS = [
  { icon: Target, title: "Metas claras", text: "com indicadores para acompanhar" },
  { icon: ListOrdered, title: "Prioridades definidas", text: "o que fazer primeiro e por quê" },
  { icon: Compass, title: "Direção do plano", text: "a base do seu plano de ação" },
] as const;

const dayParts = (date: Date) => ({
  weekday: date.toLocaleDateString("pt-BR", { weekday: "long", timeZone: "America/Sao_Paulo" }),
  day: date.toLocaleDateString("pt-BR", { day: "2-digit", timeZone: "America/Sao_Paulo" }),
  month: date.toLocaleDateString("pt-BR", { month: "short", timeZone: "America/Sao_Paulo" }).replace(".", ""),
  time: date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }),
});

function BookingStep({ data, onDone }: { data: StepData<"agendar">; onDone: () => void }) {
  const [editing, setEditing] = useState(false);
  const [informing, setInforming] = useState(false);
  const [value, setValue] = useState("");
  const confirm = trpc.planning.confirmBooking.useMutation({
    onSuccess: result => { toast.success(`Sessão registrada para ${fmt(result.scheduledFor)}.`); setEditing(false); setInforming(false); onDone(); },
    onError: error => toast.error(error.message),
  });
  const tier = data.period ? PLAN_TIERS[data.period] : null;
  const track = trpc.journey.track.useMutation();
  const openCalendar = () => { track.mutate({ event: "sessao_agenda_aberta", planId: data.planId, assessmentId: data.assessmentId }); if (data.url) window.open(data.url, "_blank", "noopener,noreferrer"); setInforming(true); };
  const scheduled = data.scheduledFor && !editing;
  const from = data.bookableFrom ? new Date(data.bookableFrom) : null;
  const future = from && from.getTime() > Date.now() ? from : null;
  const minValue = toLocalInput(future ?? new Date());

  const form = (
    <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); if (value) confirm.mutate({ planId: data.planId, scheduledFor: new Date(value).toISOString() }); }}>
      <label className="text-xs font-semibold text-[#4a433e]">Dia e horário que você escolheu
        <input type="datetime-local" value={value} min={minValue} onChange={event => setValue(event.target.value)} required className="mt-1 block rounded-xl border border-[#2a2622]/15 bg-white px-3 py-2 text-sm font-normal" />
      </label>
      <button type="submit" disabled={!value || confirm.isPending} className="inline-flex items-center gap-2 rounded-full bg-[#2a2622] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40">{confirm.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Confirmar</button>
    </form>
  );

  if (scheduled) {
    const when = dayParts(new Date(data.scheduledFor!));
    return (
      <section id="planejamento" className="overflow-hidden rounded-[2rem] bg-[#2a2622] text-white print:hidden">
        <div className="grid gap-6 p-7 sm:p-9 md:grid-cols-[auto_1fr] md:items-center">
          <div className="flex h-28 w-28 flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-[#a65e3f] to-[#c47e5c] text-center shadow-lg">
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/80">{when.month}</span>
            <span className="font-serif text-5xl leading-none">{when.day}</span>
            <span className="mt-1 text-xs font-semibold">{when.time}</span>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#e8b79f]">Sessão de clareza confirmada</p>
            <h2 className="mt-2 font-serif text-3xl leading-tight sm:text-4xl">Sua sessão está marcada</h2>
            <p className="mt-1 text-base text-white">{when.weekday}, {fmtDate(data.scheduledFor!).slice(0, 5)}, às {when.time}</p>
            <p className="mt-2 text-sm text-[#dfd5ce]">Os detalhes estão no convite enviado ao seu e-mail. Traga suas dúvidas e o que mudou desde o diagnóstico.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {data.url && <button type="button" onClick={() => data.url && window.open(data.url, "_blank", "noopener,noreferrer")} className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10">Remarcar <ExternalLink className="h-3.5 w-3.5" /></button>}
              <button type="button" onClick={() => { setEditing(true); setInforming(true); }} className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10">Corrigir data</button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="planejamento" className="overflow-hidden rounded-[2rem] bg-[#2a2622] text-white print:hidden">
      <div className="grid md:grid-cols-[1.35fr_1fr]">
        <div className="p-7 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#e8b79f]">Planejamento {tier?.label ?? ""} · próximo passo</p>
          <h2 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">Vamos transformar o seu diagnóstico em direção</h2>
          <p className="mt-3 max-w-lg text-sm leading-6 text-[#dfd5ce]">Na sessão de clareza, definimos juntos o que o seu plano vai perseguir nos próximos meses.</p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            {SESSION_GAINS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3 rounded-2xl bg-white/[0.06] px-4 py-3 sm:block sm:p-4">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#e8b79f]" />
                <div><p className="text-sm font-semibold sm:mt-2">{title}</p>
                <p className="mt-0.5 text-xs leading-5 text-[#bfb3aa]">{text}</p></div>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col justify-center bg-[#f8eee8] p-7 text-[#2a2622] sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Sessão de clareza</p>
          <p className="mt-2 flex items-center gap-2 text-xs text-[#6b625c]"><Video className="h-4 w-4 text-[#a65e3f]" /> On-line ou presencial em Lins/SP · incluída no seu plano</p>
          {data.url
            ? <button type="button" onClick={openCalendar} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#a65e3f] to-[#c47e5c] px-6 py-4 text-base font-semibold text-white shadow-md transition hover:brightness-110"><CalendarDays className="h-5 w-5" /> Escolher meu horário</button>
            : <p className="mt-5 rounded-2xl bg-white p-4 text-sm">A consultora vai te enviar o link da agenda.</p>}
          {informing || editing ? form : <button type="button" onClick={() => setInforming(true)} className="mt-3 text-xs font-semibold text-[#86472f] underline underline-offset-4">Já agendei · informar o horário</button>}
        </div>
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
