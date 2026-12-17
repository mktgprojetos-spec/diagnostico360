import { PRICE_IN_CENTS, REVIEW_SLA_HOURS } from "@shared/product";
import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, BellRing, Clock3, RefreshCw, TrendingUp, UserPlus, Wallet } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { LEAD_STAGES, type LeadStage } from "@shared/leadStage";
import { INTEREST_SOURCES, JOURNEY_EVENTS, type JourneyEvent } from "@shared/journey";

type Row = {
  id: number;
  status: string;
  paymentStatus: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  submittedAt: Date | string | null;
  paidAt: Date | string | null;
  isTest?: boolean;
  stripePaymentIntentId?: string | null;
};

/** Filtro aplicado na lista de leads a partir de um clique no painel. */
export type LeadFilter = { label: string; stages?: LeadStage[]; followUp?: boolean; userId?: number } | null;

export const isCouponRow = (row: { stripePaymentIntentId?: string | null }) => Boolean(row.stripePaymentIntentId?.startsWith("cupom:"));

const SLA_MS = REVIEW_SLA_HOURS * 3600000;
const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const ms = (value: Date | string) => new Date(value).getTime();
const daysAgo = (value: Date | string | null | undefined) => {
  if (!value) return "";
  const days = Math.floor((Date.now() - ms(value)) / 86400000);
  return days <= 0 ? "hoje" : days === 1 ? "ontem" : `há ${days} dias`;
};

/** Numeração interna sequencial (1, 2, 3…) por ordem de criação. Uso exclusivo do admin. */
export function internalNumbers(rows: Pick<Row, "id" | "createdAt">[]) {
  const map = new Map<number, number>();
  [...rows].sort((a, b) => ms(a.createdAt) - ms(b.createdAt) || a.id - b.id).forEach((row, index) => map.set(row.id, index + 1));
  return map;
}

type Period = "7" | "30" | "all";
const PERIODS: { id: Period; label: string }[] = [{ id: "7", label: "7 dias" }, { id: "30", label: "30 dias" }, { id: "all", label: "Tudo" }];

type Phase = "diagnostico" | "planejamento";
/** Do topo (mais claro) para o fundo do funil (mais forte). */
const FUNNEL_TONES = ["#dba487", "#c98a68", "#b8714f", "#a65e3f", "#8f4d32", "#743d27"];
/** Cada passo conta quem chegou nele ou passou dele; `stuck` são as etapas de quem parou exatamente ali. */
type Step = { label: string; from?: LeadStage; stuck?: LeadStage[]; stuckLabel?: string; event?: JourneyEvent };
const FUNNEL: Record<Phase, Step[]> = {
  diagnostico: [
    { label: "Cadastraram", from: "signed_up", stuck: ["signed_up"], stuckLabel: "não abriram o questionário" },
    { label: "Começaram o questionário", from: "started", stuck: ["started", "answering"], stuckLabel: "pararam no meio" },
    { label: "Concluíram e viram o resultado", from: "initial_result", stuck: ["initial_result"], stuckLabel: "não compraram" },
    { label: "Contrataram o relatório", from: "to_review", stuck: ["to_review"], stuckLabel: "para você analisar" },
    { label: "Receberam o relatório", from: "report_sent", stuck: ["report_sent"], stuckLabel: "ainda não abriram" },
  ],
  planejamento: [
    { label: "Abriram o relatório", from: "report_viewed", stuck: ["report_viewed"], stuckLabel: "não clicaram no planejamento" },
    { label: "Clicaram em “Montar meu planejamento”", from: "plan_interest", stuck: ["plan_interest"], stuckLabel: "não abriram o pagamento" },
    { label: "Abriram o pagamento", from: "plan_checkout", stuck: ["plan_checkout"], stuckLabel: "não concluíram" },
    { label: "Contrataram o planejamento", from: "plan_paid", stuck: ["plan_paid"], stuckLabel: "falta agendar a sessão" },
    { label: "Agendaram a sessão de clareza", from: "session_booked", stuck: ["session_booked"], stuckLabel: "com sessão marcada" },
    { label: "Fizeram a sessão", event: "sessao_concluida" },
    { label: "Receberam o plano", event: "plano_publicado" },
    { label: "Concluíram uma etapa do plano", event: "etapa_concluida" },
  ],
};

export function AdminDashboard({ rows: allRows, onFilter }: { rows: Row[]; onFilter: (filter: LeadFilter) => void }) {
  const now = Date.now();
  const [period, setPeriod] = useState<Period>("all");
  const [phase, setPhase] = useState<Phase>("diagnostico");
  const utils = trpc.useUtils();
  const refreshAll = () => { utils.admin.list.invalidate(); utils.admin.leads.invalidate(); utils.journey.summary.invalidate(); };
  const leadsQuery = trpc.admin.leads.useQuery(undefined, { refetchInterval: 60000, refetchOnWindowFocus: true });
  const journeyQuery = trpc.journey.summary.useQuery({ days: period === "all" ? null : Number(period) }, { refetchInterval: 60000 });
  const since = period === "all" ? 0 : now - Number(period) * 86400000;
  const inPeriod = (value: Date | string | null | undefined) => Boolean(value) && ms(value!) >= since;

  const rows = allRows.filter(row => !row.isTest);
  const testCount = allRows.length - rows.length;
  const allLeads = (leadsQuery.data ?? []).filter(lead => !lead.isTest);
  const leads = allLeads.filter(lead => inPeriod(lead.createdAt));

  // Contratação do diagnóstico = concluiu e pagou (Mercado Pago) ou ganhou cupom de 100%.
  const contracted = rows.filter(row => row.status !== "draft" && row.paymentStatus === "paid");
  const contractedInPeriod = contracted.filter(row => inPeriod(row.paidAt ?? row.updatedAt));
  const couponInPeriod = contractedInPeriod.filter(isCouponRow);
  const mpInPeriod = contractedInPeriod.length - couponInPeriod.length;
  const revenue = mpInPeriod * (PRICE_IN_CENTS / 100);

  const awaiting = contracted.filter(row => row.status !== "approved");
  const overdue = awaiting.filter(row => row.paidAt && now > ms(row.paidAt) + SLA_MS);
  const releaseTimes = contracted.filter(row => row.status === "approved" && row.paidAt).map(row => (ms(row.updatedAt) - ms(row.paidAt!)) / 3600000).filter(hours => hours >= 0);
  const avgRelease = releaseTimes.length ? releaseTimes.reduce((sum, hours) => sum + hours, 0) / releaseTimes.length : null;

  const endOfToday = new Date(); endOfToday.setHours(23, 59, 59, 999);
  const followUps = allLeads.filter(lead => lead.nextFollowUpAt && ms(lead.nextFollowUpAt) <= endOfToday.getTime());

  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - (5 - index));
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    const count = contracted.filter(row => { const d = new Date(row.paidAt ?? row.updatedAt); return `${d.getFullYear()}-${d.getMonth()}` === key; }).length;
    return { label: date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), count };
  });

  const order = (stage: LeadStage) => LEAD_STAGES.indexOf(stage);
  const steps = useMemo(() => FUNNEL[phase].map(step => {
    const value = step.from ? leads.filter(lead => order(lead.stage) >= order(step.from!)).length : journeyQuery.data?.people[step.event!] ?? 0;
    const stuckCount = step.stuck ? leads.filter(lead => step.stuck!.includes(lead.stage)).length : 0;
    return { ...step, value, stuckCount };
  }), [phase, leads, journeyQuery.data]);
  const top = Math.max(1, steps[0]?.value ?? 1);
  // Maior perda entre dois passos seguidos (só entre passos medidos pela jornada dos leads).
  let biggestDrop = -1, dropSize = 0;
  steps.forEach((step, index) => {
    if (index === 0 || !step.from) return;
    const lost = steps[index - 1].value - step.value;
    if (lost > dropSize) { dropSize = lost; biggestDrop = index; }
  });

  // Quem demonstrou interesse e não comprou (na fase escolhida).
  const hesitant = phase === "diagnostico"
    ? allLeads.filter(lead => lead.stage === "initial_result" && inPeriod(lead.assessment?.submittedAt ?? lead.createdAt)).map(lead => ({ lead, when: lead.assessment?.submittedAt ?? lead.createdAt, tag: lead.assessment?.overallScore != null ? `nota ${lead.assessment.overallScore}` : "" }))
    : allLeads.filter(lead => (lead.stage === "plan_interest" || lead.stage === "plan_checkout") && inPeriod(lead.planInterestAt ?? lead.planCheckoutAt)).map(lead => ({ lead, when: lead.planCheckoutAt ?? lead.planInterestAt, tag: lead.stage === "plan_checkout" ? "abriu o pagamento" : "só clicou" }));
  hesitant.sort((a, b) => ms(b.when ?? 0) - ms(a.when ?? 0));
  const hesitantStages: LeadStage[] = phase === "diagnostico" ? ["initial_result"] : ["plan_interest", "plan_checkout"];
  const sources = Object.entries(journeyQuery.data?.sources ?? {}).sort((a, b) => b[1] - a[1]);
  const sourceTop = Math.max(1, ...sources.map(([, value]) => value));

  const lastStep = steps[steps.length - 1];
  const contractedStep = steps[3];
  const headline = steps[0].value ? `${contractedStep.value} de ${steps[0].value} contrataram${phase === "planejamento" ? " o planejamento" : " o relatório"} (${Math.round((contractedStep.value / steps[0].value) * 100)}%)` : "Sem dados no período";
  const updatedAt = leadsQuery.dataUpdatedAt ? new Date(leadsQuery.dataUpdatedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : null;

  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-1 rounded-full border border-[#2a2622]/10 bg-white p-1">{PERIODS.map(item => <button key={item.id} type="button" onClick={() => setPeriod(item.id)} className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${period === item.id ? "bg-[#2a2622] text-white" : "text-[#5f5650] hover:text-[#a65e3f]"}`}>{item.label}</button>)}</div>
      <p className="flex items-center gap-2 text-xs text-[#776e68]">{updatedAt ? `Atualizado às ${updatedAt}` : "Carregando…"}{testCount > 0 && ` · ${testCount} teste(s) fora das métricas`}<button type="button" onClick={refreshAll} aria-label="Atualizar agora" title="Atualizar agora" className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2a2622]/10 bg-white hover:text-[#a65e3f]"><RefreshCw className={`h-3.5 w-3.5 ${leadsQuery.isFetching ? "animate-spin" : ""}`} /></button></p>
    </div>

    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <Card icon={<UserPlus className="h-5 w-5" />} label="Cadastros" value={String(leads.length)} hint={period === "all" ? "desde o início" : "no período"} />
      <Card icon={<TrendingUp className="h-5 w-5" />} label="Relatórios contratados" value={String(contractedInPeriod.length)} hint={`${mpInPeriod} pagos · ${couponInPeriod.length} cortesia`}><MonthBars months={months} /></Card>
      <Card icon={<Wallet className="h-5 w-5" />} label="Receita" value={currency(revenue)} hint={`${mpInPeriod} × ${currency(PRICE_IN_CENTS / 100)}`} />
      <Card icon={<Clock3 className="h-5 w-5" />} label="Para analisar" value={String(awaiting.length)} hint={overdue.length ? `${overdue.length} com prazo vencido` : avgRelease === null ? "nenhum atrasado" : `libera em ${avgRelease < 1 ? "menos de 1h" : `${Math.round(avgRelease)}h`} em média`} alert={overdue.length > 0} onClick={awaiting.length ? () => onFilter({ label: "Para analisar", stages: ["to_review"] }) : undefined} />
      <Card icon={<BellRing className="h-5 w-5" />} label="Contatos para hoje" value={String(followUps.length)} hint={followUps.length ? "inclui os atrasados" : "nenhum agendado"} alert={followUps.some(lead => ms(lead.nextFollowUpAt!) < new Date().setHours(0, 0, 0, 0))} onClick={followUps.length ? () => onFilter({ label: "Contatos para hoje", followUp: true }) : undefined} />
    </div>

    <div className="grid gap-5 lg:grid-cols-[1.35fr_.65fr]">
      <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">Funil da jornada</p><p className="mt-1 font-serif text-xl">{headline}</p></div>
          <div className="flex gap-1 rounded-full bg-[#f3ece6] p-1">{(["diagnostico", "planejamento"] as Phase[]).map(id => <button key={id} type="button" onClick={() => setPhase(id)} className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${phase === id ? "bg-white text-[#a65e3f] shadow-sm" : "text-[#5f5650]"}`}>{id === "diagnostico" ? "Diagnóstico" : "Planejamento"}</button>)}</div>
        </div>
        <ol className="mt-6">{steps.map((step, index) => {
          const previous = index > 0 ? steps[index - 1].value : null;
          const rate = previous ? Math.round((step.value / previous) * 100) : null;
          const isDrop = index === biggestDrop;
          const afterSession = !step.from && index > 0 && steps[index - 1].from;
          // Largura do topo e da base do trapézio (em % da coluna do funil); mínimo para o número caber.
          const width = (value: number) => 22 + (value / top) * 78;
          const w1 = width(step.value);
          const next = steps[index + 1];
          const w2 = next && Boolean(next.from) === Boolean(step.from) ? width(next.value) : Math.max(22, w1 - 6);
          const shape = `polygon(${(100 - w1) / 2}% 0, ${(100 + w1) / 2}% 0, ${(100 + w2) / 2}% 100%, ${(100 - w2) / 2}% 100%)`;
          const tone = step.from ? FUNNEL_TONES[Math.min(index, FUNNEL_TONES.length - 1)] : "#6f6660";
          return <li key={step.label}>
            {afterSession && <p className="mb-2 mt-5 text-center text-[10px] font-bold uppercase tracking-[0.17em] text-[#a39a93]">Depois da sessão · registrado desde 17/12</p>}
            <div className={`grid grid-cols-[minmax(0,13rem)_1fr_9.5rem] items-center gap-x-4 px-2 ${isDrop ? "bg-[#fbf1eb]" : ""}`}>
              <div className="py-2 text-right">
                <p className="text-sm leading-5">{step.label}</p>
                <p className="mt-0.5 text-[11px] text-[#776e68]">{rate !== null && <span className={rate < 50 ? "font-semibold text-[#a65e3f]" : ""}>{rate}% do passo anterior</span>}{isDrop && <span className="ml-1.5 rounded-full bg-[#a65e3f] px-2 py-0.5 text-[10px] font-semibold text-white">maior perda</span>}</p>
              </div>
              <div className="relative min-h-12 self-stretch" title={`${step.label}: ${step.value}`}>
                <div className="absolute inset-x-0 top-0 bottom-[3px] transition-[clip-path] duration-500" style={{ clipPath: shape, WebkitClipPath: shape, background: tone }} />
                <span className="absolute inset-0 flex items-center justify-center pb-[3px] font-serif text-xl text-white">{step.value}</span>
              </div>
              {step.stuck ? <button type="button" disabled={!step.stuckCount} onClick={() => onFilter({ label: `${step.label} · ${step.stuckLabel}`, stages: step.stuck })} className={`rounded-full border px-3 py-1.5 text-left text-[11px] leading-4 transition ${step.stuckCount ? "border-[#2a2622]/12 text-[#5f5650] hover:border-[#a65e3f] hover:text-[#a65e3f]" : "border-transparent text-[#b8afa8]"}`}><strong className={step.stuckCount ? "text-[#2a2622]" : ""}>{step.stuckCount}</strong> {step.stuckLabel}</button> : <span />}
            </div>
          </li>;
        })}</ol>
        <p className="mt-3 px-3 text-[11px] text-[#a39a93]">Clique no número à direita para ver essas pessoas na lista de leads.{lastStep && !lastStep.from && " Os passos depois da sessão contam pessoas pelos registros da plataforma."}</p>
      </div>

      <div className="flex flex-col gap-5">
        <div className="rounded-[1.5rem] border border-[#a65e3f]/25 bg-[#fbf8f5] p-6">
          <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#a65e3f]">{phase === "diagnostico" ? "Viram o resultado e não compraram" : "Clicaram e não compraram"}</p>
          <p className="mt-2 font-serif text-4xl">{hesitant.length}</p>
          {hesitant.length === 0 ? <p className="mt-2 text-xs text-[#776e68]">Ninguém nessa situação no período.</p> : <ul className="mt-3 divide-y divide-[#2a2622]/8">{hesitant.slice(0, 5).map(({ lead, when, tag }) => <li key={lead.userId}><button type="button" onClick={() => onFilter({ label: lead.name || lead.email || "Lead", userId: lead.userId })} className="flex w-full items-center justify-between gap-3 py-2 text-left text-sm hover:text-[#a65e3f]"><span className="min-w-0"><span className="block truncate font-semibold">{lead.name || lead.email}</span><span className="block text-[11px] text-[#776e68]">{[tag, daysAgo(when)].filter(Boolean).join(" · ")}</span></span><ArrowRight className="h-4 w-4 shrink-0 opacity-50" /></button></li>)}</ul>}
          {hesitant.length > 0 && <button type="button" onClick={() => onFilter({ label: phase === "diagnostico" ? "Viram o resultado e não compraram" : "Clicaram e não compraram", stages: hesitantStages })} className="mt-3 text-xs font-semibold text-[#a65e3f] hover:underline">Ver {hesitant.length > 5 ? `todos os ${hesitant.length}` : "na lista"} e fazer follow-up →</button>}
        </div>
        {phase === "planejamento" && <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6">
          <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">De onde vêm os cliques</p>
          {sources.length ? <ul className="mt-4 space-y-3">{sources.map(([source, people]) => <li key={source}><div className="flex justify-between gap-3 text-sm"><span>{INTEREST_SOURCES[source as keyof typeof INTEREST_SOURCES] ?? "Outro"}</span><strong>{people}</strong></div><div className="mt-1 h-1.5 rounded-full bg-[#f1e8e1]"><div className="h-1.5 rounded-full bg-[#2a2622] transition-all duration-500" style={{ width: `${(people / sourceTop) * 100}%` }} /></div></li>)}</ul> : <p className="mt-3 text-xs text-[#776e68]">Nenhum clique ainda no período.</p>}
          <p className="mt-4 text-[11px] text-[#a39a93]">{JOURNEY_EVENTS.planejamento_interesse.label}: pessoas diferentes por botão.</p>
        </div>}
      </div>
    </div>
  </section>;
}

function Card({ icon, label, value, hint, alert, onClick, children }: { icon: React.ReactNode; label: string; value: string; hint: string; alert?: boolean; onClick?: () => void; children?: React.ReactNode }) {
  const Tag = onClick ? "button" : "div";
  return <Tag type={onClick ? "button" : undefined} onClick={onClick} className={`rounded-[1.5rem] border bg-white p-5 text-left transition ${alert ? "border-red-300" : "border-[#2a2622]/10"} ${onClick ? "hover:-translate-y-0.5 hover:border-[#a65e3f]/50 hover:shadow-sm" : ""}`}>
    <div className="flex items-center justify-between"><p className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#776e68]">{label}</p><span className={alert ? "text-red-700" : "text-[#a65e3f]"}>{alert ? <AlertTriangle className="h-5 w-5" /> : icon}</span></div>
    <div className="mt-3 flex items-end justify-between gap-3"><p className="font-serif text-4xl leading-none text-[#2a2622]">{value}</p>{children}</div>
    <p className={`mt-2 text-xs ${alert ? "font-semibold text-red-700" : "text-[#776e68]"}`}>{hint}{onClick && <span className="ml-1 text-[#a65e3f]">· ver</span>}</p>
  </Tag>;
}

/** Barrinhas dos últimos 6 meses (relatórios contratados), do mais antigo ao atual. */
function MonthBars({ months }: { months: { label: string; count: number }[] }) {
  const max = Math.max(1, ...months.map(month => month.count));
  return <div className="flex h-10 items-end gap-1" role="img" aria-label={months.map(month => `${month.label}: ${month.count}`).join(", ")}>
    {months.map((month, index) => <div key={month.label} title={`${month.label}: ${month.count}`} className={`w-2.5 rounded-t-sm ${index === months.length - 1 ? "bg-[#a65e3f]" : "bg-[#dba487]"}`} style={{ height: `${Math.max(8, (month.count / max) * 100)}%`, opacity: month.count ? 1 : 0.35 }} />)}
  </div>;
}
