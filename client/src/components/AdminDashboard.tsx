import { PRICE_IN_CENTS, REVIEW_SLA_HOURS } from "@shared/product";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, FileText, TrendingUp, UserPlus, Wallet } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { LEAD_STAGES } from "@shared/leadStage";
import { INTEREST_SOURCES, JOURNEY_EVENTS, PLANNING_FUNNEL } from "@shared/journey";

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

export const isCouponRow = (row: { stripePaymentIntentId?: string | null }) => Boolean(row.stripePaymentIntentId?.startsWith("cupom:"));

const SLA_MS = REVIEW_SLA_HOURS * 3600000;
const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const ms = (value: Date | string) => new Date(value).getTime();

/** Numeração interna sequencial (1, 2, 3…) por ordem de criação. Uso exclusivo do admin. */
export function internalNumbers(rows: Pick<Row, "id" | "createdAt">[]) {
  const map = new Map<number, number>();
  [...rows].sort((a, b) => ms(a.createdAt) - ms(b.createdAt) || a.id - b.id).forEach((row, index) => map.set(row.id, index + 1));
  return map;
}

type Period = "7" | "30" | "all";
const PERIODS: { id: Period; label: string }[] = [{ id: "7", label: "7 dias" }, { id: "30", label: "30 dias" }, { id: "all", label: "Tudo" }];

export function AdminDashboard({ rows: allRows }: { rows: Row[] }) {
  const now = Date.now();
  const [period, setPeriod] = useState<Period>("all");
  const leadsQuery = trpc.admin.leads.useQuery(undefined, { refetchInterval: 60000, refetchOnWindowFocus: true });
  const journeyQuery = trpc.journey.summary.useQuery({ days: period === "all" ? null : Number(period) }, { refetchInterval: 60000 });
  const since = period === "all" ? 0 : now - Number(period) * 86400000;
  const inPeriod = (value: Date | string | null | undefined) => Boolean(value) && ms(value!) >= since;

  const rows = allRows.filter(row => !row.isTest);
  const testCount = allRows.length - rows.length;
  const leads = (leadsQuery.data ?? []).filter(lead => !lead.isTest && inPeriod(lead.createdAt));

  // Contratação = concluiu o diagnóstico e pagou (Mercado Pago) ou ganhou cupom de 100%.
  const contracted = rows.filter(row => row.status !== "draft" && row.paymentStatus === "paid");
  const contractedInPeriod = contracted.filter(row => inPeriod(row.paidAt ?? row.updatedAt));
  const couponInPeriod = contractedInPeriod.filter(isCouponRow);
  const mpInPeriod = contractedInPeriod.length - couponInPeriod.length;
  const submittedInPeriod = rows.filter(row => row.status !== "draft" && inPeriod(row.submittedAt ?? row.updatedAt));
  const revenue = mpInPeriod * (PRICE_IN_CENTS / 100);
  const conversion = submittedInPeriod.length ? Math.round((contractedInPeriod.filter(row => inPeriod(row.submittedAt ?? row.updatedAt)).length / submittedInPeriod.length) * 100) : 0;

  const awaiting = contracted.filter(row => row.status !== "approved");
  const overdue = awaiting.filter(row => row.paidAt && now > ms(row.paidAt) + SLA_MS);
  const released = contracted.filter(row => row.status === "approved");
  const releaseTimes = released.filter(row => row.paidAt).map(row => (ms(row.updatedAt) - ms(row.paidAt!)) / 3600000).filter(hours => hours >= 0);
  const avgRelease = releaseTimes.length ? releaseTimes.reduce((sum, hours) => sum + hours, 0) / releaseTimes.length : null;

  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - (5 - index));
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    const count = contracted.filter(row => { const d = new Date(row.paidAt ?? row.updatedAt); return `${d.getFullYear()}-${d.getMonth()}` === key; }).length;
    return { label: date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "").replace(/^./, c => c.toUpperCase()), count };
  });

  // Funil pela jornada de cada pessoa (cada etapa conta quem chegou nela ou passou dela).
  const order = (stage: string) => LEAD_STAGES.indexOf(stage as never);
  const funnel = [
    { label: "Cadastros (deixaram o e-mail)", value: leads.length },
    { label: "Começaram o questionário", value: leads.filter(lead => order(lead.stage) >= order("started") && lead.stage !== "signed_up").length },
    { label: "Concluíram (resultado inicial)", value: leads.filter(lead => lead.assessment && lead.assessment.status !== "draft").length },
    { label: "Contrataram (pagamento ou cupom)", value: leads.filter(lead => lead.assessment && lead.assessment.status !== "draft" && lead.assessment.paymentStatus === "paid").length },
    { label: "Relatório liberado", value: leads.filter(lead => lead.assessment?.status === "approved").length },
    { label: "Abriram o relatório", value: leads.filter(lead => order(lead.stage) >= order("report_viewed")).length },
    { label: "Clicaram no planejamento", value: leads.filter(lead => order(lead.stage) >= order("plan_interest")).length },
    { label: "Abriram o pagamento do planejamento", value: leads.filter(lead => order(lead.stage) >= order("plan_checkout")).length },
    { label: "Contrataram o planejamento", value: leads.filter(lead => order(lead.stage) >= order("plan_paid")).length },
    { label: "Agendaram a sessão", value: leads.filter(lead => lead.stage === "session_booked").length },
  ];
  const top = funnel[0].value || 1;
  const updatedAt = leadsQuery.dataUpdatedAt ? new Date(leadsQuery.dataUpdatedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : null;
  const newLeads7 = (leadsQuery.data ?? []).filter(lead => !lead.isTest && ms(lead.createdAt) >= now - 7 * 86400000).length;

  return <section className="mt-10 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-1 rounded-full border border-[#2a2622]/10 bg-white p-1">{PERIODS.map(item => <button key={item.id} type="button" onClick={() => setPeriod(item.id)} className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${period === item.id ? "bg-[#2a2622] text-white" : "text-[#5f5650] hover:text-[#a65e3f]"}`}>{item.label}</button>)}</div>
      <p className="text-xs text-[#776e68]">{updatedAt ? `Atualiza sozinho a cada minuto · última atualização ${updatedAt}` : "Carregando…"}{testCount > 0 && ` · ${testCount} teste(s) fora das métricas`}</p>
    </div>
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      <Card icon={<UserPlus className="h-5 w-5" />} label="Cadastros" value={String(leads.length)} hint={period === "all" ? `${newLeads7} nos últimos 7 dias` : `no período selecionado`} />
      <Card icon={<TrendingUp className="h-5 w-5" />} label="Contratações" value={String(contractedInPeriod.length)} hint={`${mpInPeriod} pagas · ${couponInPeriod.length} por cupom · ${conversion}% de quem concluiu`} />
      <Card icon={<Wallet className="h-5 w-5" />} label="Receita confirmada" value={currency(revenue)} hint={`${mpInPeriod} × ${currency(PRICE_IN_CENTS / 100)} pelo Mercado Pago`} />
      <Card icon={<Clock3 className="h-5 w-5" />} label="Aguardando sua análise" value={String(awaiting.length)} hint={overdue.length ? `${overdue.length} com prazo vencido` : "Nenhum prazo vencido"} alert={overdue.length > 0} />
    </div>

    <div className="grid gap-5 lg:grid-cols-[.9fr_1.1fr]">
      <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6">
        <div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">Contratações por mês</p><FileText className="h-4 w-4 text-[#a65e3f]" /></div>
        <PieChart slices={months.map(month => ({ label: month.label, value: month.count }))} />
        <p className="mt-4 border-t border-[#2a2622]/10 pt-4 text-sm text-[#6b625c]">Tempo médio entre contratação e liberação: <strong className="text-[#2a2622]">{avgRelease === null ? "sem dados ainda" : avgRelease < 1 ? "menos de 1h" : `${Math.round(avgRelease)}h`}</strong></p>
      </div>
      <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6">
        <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">Funil da jornada</p>
        <div className="mt-5 space-y-3">{funnel.map((step, index) => {
          const previous = index > 0 ? funnel[index - 1].value : null;
          const rate = previous ? Math.round((step.value / previous) * 100) : null;
          return <div key={step.label}>
            <div className="mb-1 flex justify-between gap-3 text-sm"><span>{step.label}</span><span className="shrink-0"><strong>{step.value}</strong>{rate !== null && <span className="ml-2 text-xs text-[#776e68]">{rate}% da etapa anterior</span>}</span></div>
            <div className="h-2 rounded-full bg-[#eadfd6]"><div className="h-2 rounded-full bg-[#a65e3f] transition-all" style={{ width: `${(step.value / top) * 100}%` }} /></div>
          </div>;
        })}</div>
      </div>
    </div>
    <JourneyPanel data={journeyQuery.data} />
  </section>;
}

/** Jornada do planejamento por eventos: pessoas únicas em cada passo no período e de onde vêm os cliques. */
function JourneyPanel({ data }: { data?: { people: Record<string, number>; total: Record<string, number>; sources: Record<string, number> } }) {
  const steps = PLANNING_FUNNEL.map(event => ({ event, label: JOURNEY_EVENTS[event].label, value: data?.people[event] ?? 0, total: data?.total[event] ?? 0 }));
  const top = Math.max(1, ...steps.map(step => step.value));
  const sources = Object.entries(data?.sources ?? {}).sort((a, b) => b[1] - a[1]);
  const clicked = data?.people.planejamento_interesse ?? 0;
  const paid = data?.people.planejamento_pago ?? 0;
  return <div className="grid gap-5 lg:grid-cols-[1.4fr_.6fr]">
    <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6">
      <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">Jornada do planejamento · passo a passo</p>
      <p className="mt-1 text-xs text-[#776e68]">Pessoas diferentes em cada passo, no período. Registrado a partir de 17/12/2026; sem testes e sem administradoras.</p>
      <div className="mt-5 space-y-2.5">{steps.map((step, index) => {
        const previous = index > 0 ? steps[index - 1].value : null;
        const rate = previous ? Math.round((step.value / previous) * 100) : null;
        return <div key={step.event}>
          <div className="mb-1 flex justify-between gap-3 text-sm"><span>{step.label}</span><span className="shrink-0"><strong>{step.value}</strong>{step.total > step.value && <span className="ml-1 text-xs text-[#776e68]">({step.total} vezes)</span>}{rate !== null && <span className="ml-2 text-xs text-[#776e68]">{rate}%</span>}</span></div>
          <div className="h-2 rounded-full bg-[#eadfd6]"><div className="h-2 rounded-full bg-[#2a2622] transition-all" style={{ width: `${(step.value / top) * 100}%` }} /></div>
        </div>;
      })}</div>
    </div>
    <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6">
      <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">Clicaram e não compraram</p>
      <p className="mt-3 font-serif text-4xl">{Math.max(0, clicked - paid)}</p>
      <p className="mt-1 text-xs text-[#776e68]">de {clicked} que clicaram no planejamento. Veja quem são no funil de leads, nas etapas "Interesse no planejamento" e "Abriu o pagamento".</p>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">Qual botão gera mais cliques</p>
      <ul className="mt-3 space-y-2 text-sm">{sources.length ? sources.map(([source, people]) => <li key={source} className="flex justify-between gap-3"><span>{INTEREST_SOURCES[source as keyof typeof INTEREST_SOURCES] ?? "Outro"}</span><strong>{people}</strong></li>) : <li className="text-xs text-[#776e68]">Nenhum clique ainda no período.</li>}</ul>
    </div>
  </div>;
}

function Card({ icon, label, value, hint, alert }: { icon: React.ReactNode; label: string; value: string; hint: string; alert?: boolean }) {
  return <div className={`rounded-[1.5rem] border bg-white p-6 ${alert ? "border-red-300" : "border-[#2a2622]/10"}`}>
    <div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">{label}</p><span className={alert ? "text-red-700" : "text-[#a65e3f]"}>{alert ? <AlertTriangle className="h-5 w-5" /> : icon}</span></div>
    <p className="mt-4 font-serif text-4xl text-[#2a2622]">{value}</p>
    <p className={`mt-2 text-xs ${alert ? "font-semibold text-red-700" : "text-[#776e68]"}`}>{hint}</p>
  </div>;
}

// Do mês mais antigo (claro) para o atual (mais forte).
const PIE_COLORS = ["#eccab5", "#dba487", "#c47e5c", "#a65e3f", "#86472f", "#5c2f1f"];

/** Pizza dos diagnósticos pagos por mês (últimos 6 meses). */
function PieChart({ slices }: { slices: { label: string; value: number }[] }) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const r = 80, c = 90;
  let angle = -Math.PI / 2;
  const arcs = slices.map((slice, index) => {
    const share = total ? slice.value / total : 0;
    const start = angle; angle += share * 2 * Math.PI;
    const large = share > 0.5 ? 1 : 0;
    const p = (a: number) => `${c + r * Math.cos(a)} ${c + r * Math.sin(a)}`;
    return { ...slice, color: PIE_COLORS[index % PIE_COLORS.length], share, d: `M ${c} ${c} L ${p(start)} A ${r} ${r} 0 ${large} 1 ${p(angle)} Z` };
  });
  return <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row">
    <svg viewBox="0 0 180 180" className="h-48 w-48 shrink-0" role="img" aria-label="Diagnósticos pagos por mês">
      {total === 0 ? <circle cx={c} cy={c} r={r} fill="#eadfd6" /> : arcs.filter(arc => arc.value > 0).map(arc => arc.share >= 0.9999
        ? <circle key={arc.label} cx={c} cy={c} r={r} fill={arc.color}><title>{`${arc.label}: ${arc.value}`}</title></circle>
        : <path key={arc.label} d={arc.d} fill={arc.color} stroke="#fff" strokeWidth={1.5}><title>{`${arc.label}: ${arc.value}`}</title></path>)}
      {total === 0 && <text x={c} y={c + 4} textAnchor="middle" className="fill-[#776e68] text-[11px]">sem dados</text>}
    </svg>
    <ul className="w-full space-y-2 text-sm">{arcs.map(arc => <li key={arc.label} className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 capitalize"><span className="h-3 w-3 rounded-sm" style={{ background: arc.color, opacity: arc.value ? 1 : 0.35 }} />{arc.label}</span><span className="font-semibold text-[#2a2622]">{arc.value}{total ? <span className="ml-1 font-normal text-[#776e68]">({Math.round(arc.share * 100)}%)</span> : null}</span></li>)}</ul>
  </div>;
}
