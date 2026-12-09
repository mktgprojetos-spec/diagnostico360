import { BCG_LABELS, GE_LABELS, PLAN_TIERS, bcgQuadrant, computeRfm, formatBRL, geEvaluation, planEndDate, planSummary, roadmapMonths, tierAllows, type DiagnosticInput, type Kpi, type PlanData, type PlanPeriod } from "@shared/planning";
import { applyDecision, approvedProjects, attackOrder, formatKpiValue, kpiTrajectory, monthlyLoad, pendingDecisions, type DecisionChoice, type DeltaTone, type PlanDecision } from "@shared/planDecisions";
import { AlertTriangle, ArrowRight, ChevronDown, Info } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Empty, NumberField, OriginBadge, Pill, Section, type TabProps } from "./ui";

/** Cores fixas por posição (o projeto mantém a cor ao trocar de visão). */
const PROJECT_COLORS = ["#2F6B4F", "#A65E3F", "#5E8FB0", "#C9885F", "#7A9E8B", "#8C6BA8", "#B59A3C", "#6B625C"];
const TONE: Record<DeltaTone, string> = { good: "bg-emerald-50 text-emerald-900", warn: "bg-amber-50 text-amber-900", neutral: "bg-[#f1e8e1] text-[#4a433e]" };
/** "jan. de 27" → "jan/27" */
const shortMonth = (label: string) => label.replace(/\.? de /, "/");
const br = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—");

type Props = { data: PlanData; diagnostic?: DiagnosticInput; onNavigate?: (tab: string) => void; showAlerts?: boolean; period?: PlanPeriod | null; update?: TabProps["update"] };

export { shortMonth };

export function PlanDashboard({ data, diagnostic, onNavigate, showAlerts = true, period, update }: Props) {
  const summary = planSummary(data, new Date(), period);
  const allowed = (tool: Parameters<typeof tierAllows>[1]) => period === undefined || tierAllows(period, tool);
  const projects = useMemo(() => attackOrder(approvedProjects(data)), [data]);
  const colorOf = (id: string) => PROJECT_COLORS[Math.max(0, projects.findIndex(p => p.id === id)) % PROJECT_COLORS.length];
  const editable = Boolean(update && showAlerts);
  const end = planEndDate(data.context);
  const rfm = computeRfm(allowed("rfm") ? data.rfmCustomers : []);
  const topSegment = [...rfm.segments].sort((a, b) => b.revenueShare - a.revenueShare)[0];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        {editable ? <DecisionCard data={data} period={period} update={update!} onNavigate={onNavigate} /> : (
          <section className="rounded-[1.75rem] bg-white p-6 sm:p-7">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#a65e3f]">{period ? `Plano ${PLAN_TIERS[period].label}` : "Planejamento"}{data.context.startDate && end ? ` · ${br(data.context.startDate)} a ${br(end)}` : ""}</p>
            <h2 className="mt-2 font-serif text-3xl leading-tight tracking-[-0.02em]">{projects.length ? `${projects.length} projeto(s) para ${data.objectives.length} meta(s)` : "O plano está sendo montado"}</h2>
            {data.context.executiveSummary && <p className="mt-3 line-clamp-4 max-w-2xl text-[15px] leading-7 text-[#4a433e]">{data.context.executiveSummary}</p>}
            {diagnostic?.overallScore != null && <p className="mt-3 text-sm text-[#6b625c]">Ponto de partida: nota {diagnostic.overallScore}/100 no Diagnóstico 360º.</p>}
          </section>
        )}
        <section className="flex flex-col justify-between gap-5 rounded-[1.75rem] bg-[#2a2622] p-6 text-[#faf8f5]">
          <div className="flex items-center gap-4">
            <svg width="76" height="76" viewBox="0 0 76 76" role="img" aria-label={`Plano ${summary.readiness}% pronto para executar`}>
              <circle cx="38" cy="38" r="31" fill="none" stroke="rgba(250,248,245,.15)" strokeWidth="9" />
              <circle cx="38" cy="38" r="31" fill="none" stroke="#8FD1AE" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${Math.round((summary.readiness / 100) * 195)} 195`} transform="rotate(-90 38 38)" style={{ transition: "stroke-dasharray .5s ease" }} />
            </svg>
            <div><p className="text-3xl font-semibold">{summary.readiness}%</p><p className="text-sm opacity-75">pronto para executar</p></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><p className="text-xs opacity-70">Projetos</p><p className="text-xl font-semibold">{summary.approvedInitiatives}{period ? <span className="text-sm font-normal opacity-70"> de {PLAN_TIERS[period].maxApprovedInitiatives}</span> : null}</p></div>
            <div><p className="text-xs opacity-70">Investimento</p><p className="text-xl font-semibold">{formatBRL(summary.totalCost)}</p></div>
          </div>
          {editable && data.decisionLog.length > 0 && (
            <div className="border-t border-white/15 pt-3">
              <p className="text-xs opacity-70">Decisões tomadas</p>
              <ul className="mt-2 space-y-1.5">
                {data.decisionLog.slice(0, 4).map(entry => <li key={entry.id} className="flex gap-2 text-[13px] leading-5"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#8FD1AE]" />{entry.text}</li>)}
              </ul>
            </div>
          )}
        </section>
      </div>

      <ProjectsBoard data={data} projects={projects} colorOf={colorOf} />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <LoadChart data={data} projects={projects} colorOf={colorOf} update={editable ? update : undefined} />
        <GoalsColumn data={data} onNavigate={editable ? onNavigate : undefined} />
      </div>

      {showAlerts && summary.health.length > 0 && (
        <details className="group rounded-[1.75rem] bg-white p-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold">Todos os pontos de atenção ({summary.health.length})<ChevronDown className="h-4 w-4 transition group-open:rotate-180" /></summary>
          <ul className="mt-3 space-y-1.5">
            {summary.health.map((alert, index) => (
              <li key={index} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm hover:bg-[#faf8f5]">
                <span className="flex items-center gap-2">{alert.level === "alto" ? <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" /> : alert.level === "medio" ? <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" /> : <Info className="h-4 w-4 shrink-0 text-[#776e68]" />}<span><span className="sr-only">{alert.level === "alto" ? "Bloqueante: " : alert.level === "medio" ? "Atenção: " : "Info: "}</span>{alert.text}</span></span>
                {onNavigate && <button type="button" onClick={() => onNavigate(alert.tab)} className="flex shrink-0 items-center gap-1 text-xs font-semibold text-[#a65e3f]">Resolver <ArrowRight className="h-3 w-3" /></button>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {((allowed("bcg") && data.offerings.length > 0) || topSegment) && (
        <Section eyebrow="Produtos e clientes" title="Onde concentrar recursos">
          <div className="grid gap-3 md:grid-cols-2">
            {(allowed("bcg") ? data.offerings : []).map(offering => { const q = bcgQuadrant(offering, data.bcgGrowthThreshold); const ge = geEvaluation(offering); return (
              <div key={offering.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#2a2622]/10 p-3 text-sm"><span className="font-semibold">{offering.name}</span><span className="flex flex-wrap justify-end gap-1"><Pill tone={q === "estrela" ? "accent" : "neutral"}>{BCG_LABELS[q].label}</Pill>{allowed("ge") && ge.strategy && <Pill>{GE_LABELS[ge.strategy].label}</Pill>}</span></div>
            ); })}
            {topSegment && <div className="rounded-xl border border-[#2a2622]/10 p-3 text-sm md:col-span-2"><span className="font-semibold">Clientes que mais valem:</span> o segmento “{topSegment.label}” concentra {(topSegment.revenueShare * 100).toFixed(0)}% da receita analisada com {(topSegment.customerShare * 100).toFixed(0)}% dos clientes. {topSegment.action}</div>}
          </div>
        </Section>
      )}
    </div>
  );
}

/* Decisão da vez ------------------------------------------------------------ */

function DecisionCard({ data, period, update, onNavigate }: { data: PlanData; period?: PlanPeriod | null; update: TabProps["update"]; onNavigate?: (tab: string) => void }) {
  const decisions = useMemo(() => pendingDecisions(data, period), [data, period]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const queue = decisions.filter(d => !skipped.includes(d.key));
  const current = queue[0] ?? decisions[0];
  const position = current ? decisions.findIndex(d => d.key === current.key) : -1;

  const choose = (decision: PlanDecision, choice: DecisionChoice) => {
    if (choice.navigate) { onNavigate?.(choice.navigate); return; }
    if (choice.disabledReason) { toast.error(choice.disabledReason); return; }
    const preview = applyDecision(data, decision, choice);
    if (preview.error) { toast.error(preview.error); return; }
    update(d => applyDecision(d, decision, choice).plan);
    toast.success(`Decidido: ${choice.label.toLowerCase()}.`);
  };

  if (!current) {
    return (
      <section className="flex flex-col justify-between gap-4 rounded-[1.75rem] bg-white p-6 sm:p-7">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-800">Tudo decidido</p>
          <h2 className="mt-2 font-serif text-3xl leading-tight tracking-[-0.02em]">O plano está pronto para começar</h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-7 text-[#4a433e]">Projetos aprovados dentro do prazo, metas com forma de medir e ações com responsável e data.</p>
        </div>
        {onNavigate && <button type="button" onClick={() => onNavigate("relatorio")} className="self-start rounded-full bg-[#2a2622] px-5 py-3 text-sm font-semibold text-[#faf8f5]">Ver o relatório do cliente →</button>}
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-4 rounded-[1.75rem] bg-white p-6 sm:p-7" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#a65e3f]">Decisão {position + 1} de {decisions.length}</p>
          <h2 className="mt-2 font-serif text-[1.9rem] leading-tight tracking-[-0.02em]">{current.title}</h2>
        </div>
        <div className="flex items-center gap-1.5 pt-2" aria-hidden="true">{decisions.slice(0, 8).map((d, i) => <span key={d.key} className="h-2.5 rounded-full transition-all" style={{ width: i === position ? 26 : 10, background: i === position ? "#a65e3f" : "#e2d8cf" }} />)}</div>
      </div>
      <p className="max-w-3xl text-[15px] leading-7 text-[#4a433e]">{current.why}</p>
      <div className="flex flex-wrap gap-3">
        {current.choices.map((choice, index) => (
          <button key={choice.id} type="button" onClick={() => choose(current, choice)} aria-disabled={Boolean(choice.disabledReason)} title={choice.disabledReason}
            className={`flex min-w-[15rem] flex-1 flex-col items-start gap-1 rounded-2xl px-4 py-3 text-left transition hover:-translate-y-0.5 ${index === 0 ? "bg-[#2a2622] text-[#faf8f5]" : "border border-[#2a2622]/15 bg-white"} ${choice.disabledReason ? "opacity-50" : ""}`}>
            <span className="text-[15px] font-semibold">{choice.label}</span>
            <span className="text-[13px] leading-5 opacity-80">{choice.effect}</span>
            {choice.deltas.length > 0 && <span className="mt-1 flex flex-wrap gap-1.5">{choice.deltas.map(delta => <span key={delta.text} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[delta.tone]}`}>{delta.text}</span>)}</span>}
          </button>
        ))}
      </div>
      {queue.length > 1 && <button type="button" onClick={() => setSkipped(prev => [...prev, current.key])} className="self-start text-sm font-semibold text-[#6b625c] underline-offset-4 hover:underline">Decidir depois</button>}
      {queue.length <= 1 && skipped.length > 0 && <button type="button" onClick={() => setSkipped([])} className="self-start text-sm font-semibold text-[#6b625c] underline-offset-4 hover:underline">Voltar às que ficaram para depois ({skipped.length})</button>}
    </section>
  );
}

/* Projetos: ordem de ataque, onde investir e detalhe -------------------------------------- */

function ProjectsBoard({ data, projects, colorOf }: { data: PlanData; projects: ReturnType<typeof approvedProjects>; colorOf: (id: string) => string }) {
  const [view, setView] = useState<"ordem" | "dinheiro">("ordem");
  const [picked, setPicked] = useState<string | null>(null);
  const selected = projects.find(p => p.id === picked) ?? projects[0];
  const months = roadmapMonths(data.context.startDate, data.context.horizonMonths);
  const monthIndex = (iso: string) => Math.max(0, months.findIndex(m => m.key >= iso.slice(0, 7)));
  const paid = projects.filter(p => p.cost > 0).sort((a, b) => b.cost - a.cost);
  const invest = paid.reduce((sum, p) => sum + p.cost, 0);

  if (!projects.length) return <Section eyebrow="Projetos" title="Ordem de ataque"><Empty>Nenhum projeto aprovado ainda. Aprove iniciativas em Projetos prioritários.</Empty></Section>;

  const row = (p: (typeof projects)[number], extra: ReactNode) => (
    <button key={p.id} type="button" onClick={() => setPicked(p.id)} aria-pressed={selected?.id === p.id}
      className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition ${selected?.id === p.id ? "bg-[#faf3ee] ring-2 ring-[#a65e3f]" : "border border-[#2a2622]/10 hover:bg-[#faf8f5]"}`}>
      {extra}
    </button>
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
      <section className="space-y-4 rounded-[1.75rem] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-2xl tracking-[-0.01em]">{view === "ordem" ? "Ordem de ataque" : "Para onde vai o dinheiro"}</h2>
          <div role="tablist" aria-label="Como ver os projetos" className="flex gap-1 rounded-full bg-[#f1e8e1] p-1">
            {([["ordem", "O que fazer primeiro"], ["dinheiro", "Onde investir"]] as const).map(([value, label]) => (
              <button key={value} type="button" role="tab" aria-selected={view === value} onClick={() => setView(value)} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${view === value ? "bg-[#2a2622] text-white" : "text-[#4a433e]"}`}>{label}</button>
            ))}
          </div>
        </div>

        {view === "ordem" ? (
          <>
            <div className="space-y-2">
              {projects.map((p, index) => row(p, <>
                <span className="w-7 shrink-0 font-serif text-2xl text-[#a65e3f]">{index + 1}</span>
                <span className="h-3 w-3 shrink-0 rounded" style={{ background: colorOf(p.id) }} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-snug">{p.title}</span>
                  <span className="mt-1.5 flex items-center gap-3"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#f1e8e1]"><span className="block h-full rounded-full transition-all" style={{ width: `${Math.round((p.priority / 125) * 100)}%`, background: p.priority >= 60 ? "#2f6b4f" : "#a65e3f" }} /></span><span className="w-24 shrink-0 text-right text-xs text-[#6b625c]">{p.start ? `começa ${br(p.start)}` : "sem data"}</span></span>
                </span>
              </>))}
            </div>
            {months.length > 0 && (
              <div className="space-y-1.5" aria-label="Cronograma dos projetos">
                <div className="grid text-[10px] font-bold uppercase tracking-wider text-[#6b625c]" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>{months.map(m => <span key={m.key}>{shortMonth(m.label)}</span>)}</div>
                {projects.map(p => {
                  const from = p.start ? monthIndex(p.start) : -1;
                  const to = p.end ? Math.min(months.length - 1, monthIndex(p.end) + (p.end.slice(0, 7) > months[months.length - 1].key ? 1 : 0)) : from;
                  const overflow = Boolean(p.end && p.end.slice(0, 7) > months[months.length - 1].key);
                  return (
                    <div key={p.id} className="relative h-5 rounded-md bg-[#faf8f5]" title={`${p.title}: ${br(p.start)} a ${br(p.end)}`}>
                      {from >= 0 && <span className="absolute inset-y-[3px] rounded transition-all" style={{ left: `${(from / months.length) * 100}%`, width: `${((Math.max(to, from) - from + 1) / months.length) * 100}%`, background: colorOf(p.id), opacity: selected?.id === p.id ? 1 : 0.7, borderRight: overflow ? "3px dashed #8a5a00" : undefined }} />}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-3">
            {!paid.length ? <Empty>Nenhum projeto com custo: o plano usa só o tempo da equipe.</Empty> : (
              <>
                <div className="flex h-8 overflow-hidden rounded-xl bg-[#f1e8e1]">{paid.map(p => <button key={p.id} type="button" aria-label={p.title} onClick={() => setPicked(p.id)} className="h-full transition-all" style={{ width: `${(p.cost / invest) * 100}%`, background: colorOf(p.id), opacity: selected?.id === p.id ? 1 : 0.8 }} />)}</div>
                <div className="space-y-2">{paid.map(p => row(p, <>
                  <span className="h-3.5 w-3.5 shrink-0 rounded" style={{ background: colorOf(p.id) }} />
                  <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold leading-snug">{p.title}</span><span className="text-xs text-[#6b625c]">{Math.round((p.cost / invest) * 100)}% do investimento · prioridade {p.priority}</span></span>
                  <span className="shrink-0 text-[15px] font-semibold">{formatBRL(p.cost)}</span>
                </>))}</div>
                {paid[0] && invest > 0 && <p className="rounded-2xl bg-[#faf8f5] p-3 text-sm leading-6 text-[#4a433e]">“{paid[0].title}” leva {Math.round((paid[0].cost / invest) * 100)}% do investimento{paid[0].priority < 60 ? ", com prioridade abaixo dos demais: vale confirmar se é o melhor uso do dinheiro agora." : "."}{projects.length > paid.length ? ` ${projects.length - paid.length} projeto(s) não custam nada além de tempo.` : ""}</p>}
              </>
            )}
          </div>
        )}
      </section>

      {selected && (
        <aside className="space-y-4 rounded-[1.75rem] bg-white p-5 sm:p-6" aria-live="polite">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#a65e3f]">Projeto selecionado</p>
          <h3 className="font-serif text-2xl leading-tight">{selected.title}</h3>
          {selected.objectiveTitle && <p className="text-sm text-[#6b625c]">Meta: {selected.objectiveTitle}</p>}
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-[#faf8f5] px-3 py-2"><span className="block text-xs text-[#6b625c]">Quem</span><strong>{selected.owner || "a definir"}</strong></div>
            <div className="rounded-xl bg-[#faf8f5] px-3 py-2"><span className="block text-xs text-[#6b625c]">Quando</span><strong>{selected.start ? `${br(selected.start)} a ${br(selected.end)}` : "sem data"}</strong></div>
            <div className="rounded-xl bg-[#faf8f5] px-3 py-2"><span className="block text-xs text-[#6b625c]">Custo</span><strong>{selected.cost ? formatBRL(selected.cost) : "sem custo"}</strong></div>
            <div className="rounded-xl bg-[#faf8f5] px-3 py-2"><span className="block text-xs text-[#6b625c]">Prioridade</span><strong>{selected.priority} de 125</strong></div>
          </div>
          {selected.initiative.description && <div><p className="text-xs font-bold text-[#6b625c]">Por que importa</p><p className="mt-1 text-sm leading-6">{selected.initiative.description}</p></div>}
          {selected.actions[0] && <div><p className="text-xs font-bold text-[#6b625c]">Primeiro passo</p><p className="mt-1 text-sm leading-6">{selected.actions[0].how || selected.actions[0].what}</p></div>}
          <OriginBadge origin={selected.initiative.origin} />
        </aside>
      )}
    </div>
  );
}

/* Carga de trabalho ------------------------------------------------------- */

function LoadChart({ data, projects, colorOf, update }: { data: PlanData; projects: ReturnType<typeof approvedProjects>; colorOf: (id: string) => string; update?: TabProps["update"] }) {
  const load = monthlyLoad(data);
  const capacity = data.context.capacityHours;
  const hasHours = load.some(m => m.total > 0);
  const max = Math.max(capacity || 0, ...load.map(m => m.total), 1);
  const over = capacity ? load.filter(m => m.total > capacity) : [];
  const HEIGHT = 160;
  return (
    <section className="space-y-4 rounded-[1.75rem] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-serif text-2xl tracking-[-0.01em]">Cabe na agenda?</h2>
        {hasHours && capacity > 0 && <span className={`rounded-full px-3 py-1 text-xs font-bold ${over.length ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}>{over.length ? `Acima do limite em ${over.map(m => shortMonth(m.label)).join(", ")}` : "Cabe em todos os meses"}</span>}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-md text-sm text-[#6b625c]">Horas por mês que as ações pedem, contra o tempo disponível para executar o plano.</p>
        {update ? (
          <label className="flex items-center gap-2 text-sm"><span className="text-[#4a433e]">Horas disponíveis/mês</span><span className="w-24"><NumberField value={capacity} min={0} onChange={value => update(d => ({ ...d, context: { ...d.context, capacityHours: Math.max(0, Math.round(value)) } }))} /></span></label>
        ) : capacity > 0 ? <span className="text-sm text-[#4a433e]">Disponível: {capacity} h/mês</span> : null}
      </div>
      {!hasHours ? <Empty>{update ? "Informe as horas por mês de cada ação no Plano de ação para ver a carga." : "A carga de trabalho aparece quando as ações tiverem horas estimadas."}</Empty> : (
        <>
          <div className="relative grid items-end gap-2 border-b border-[#2a2622]/10" style={{ gridTemplateColumns: `repeat(${load.length}, minmax(0, 1fr))`, height: HEIGHT + 24 }}>
            {capacity > 0 && <><span className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-amber-700" style={{ bottom: (capacity / max) * HEIGHT }} /><span className="pointer-events-none absolute right-0 bg-white px-1 text-[11px] font-bold text-amber-800" style={{ bottom: (capacity / max) * HEIGHT + 4 }}>limite {capacity} h</span></>}
            {load.map(month => (
              <div key={month.key} className="flex flex-col items-stretch gap-1" title={`${shortMonth(month.label)}: ${month.total} h`}>
                <span className={`text-center text-[11px] font-bold ${capacity && month.total > capacity ? "text-amber-800" : "text-[#4a433e]"}`}>{month.total ? `${month.total} h` : ""}</span>
                <div className={`flex flex-col-reverse gap-0.5 rounded-md ${capacity && month.total > capacity ? "p-0.5 ring-2 ring-amber-300" : ""}`}>
                  {month.parts.map(part => <span key={part.projectId} className="block rounded-[3px] transition-all" style={{ height: (part.hours / max) * HEIGHT, background: colorOf(part.projectId) }} />)}
                </div>
              </div>
            ))}
          </div>
          <div className="grid text-center text-[10px] font-bold uppercase tracking-wider text-[#6b625c]" style={{ gridTemplateColumns: `repeat(${load.length}, minmax(0, 1fr))` }}>{load.map(m => <span key={m.key}>{shortMonth(m.label)}</span>)}</div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#4a433e]">{projects.filter(p => p.hours > 0).map(p => <span key={p.id} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: colorOf(p.id) }} />{p.title}</span>)}</div>
        </>
      )}
    </section>
  );
}

/* Metas: trajetória mês a mês --------------------------------------------- */

function GoalsColumn({ data, onNavigate }: { data: PlanData; onNavigate?: (tab: string) => void }) {
  if (!data.objectives.length) return <Section title="Metas"><Empty>Nenhuma meta definida ainda.</Empty></Section>;
  return (
    <div className="space-y-4">
      {data.objectives.map(objective => {
        const kpi = objective.kpis.find(k => k.target) ?? objective.kpis[0];
        const trajectory = kpi ? kpiTrajectory(kpi, data) : null;
        if (!kpi || !trajectory) {
          return (
            <section key={objective.id} className="space-y-2 rounded-[1.75rem] bg-white p-5 ring-2 ring-inset ring-amber-200">
              <p className="text-sm font-semibold">{objective.title}</p>
              <p className="text-sm text-amber-900">{kpi ? "Indicador sem valor de hoje ou meta em número." : "Falta definir como medir."}</p>
              {onNavigate && <button type="button" onClick={() => onNavigate("objetivos")} className="text-sm font-semibold text-[#a65e3f]">Definir agora →</button>}
            </section>
          );
        }
        return (
          <section key={objective.id} className="space-y-2 rounded-[1.75rem] bg-white p-5">
            <TrajectoryChart kpi={kpi} data={data} />
            <p className="text-xs leading-5 text-[#6b625c]">{objective.title}. Cada ponto é o marco do mês; dois meses seguidos abaixo dele pedem revisão do plano.</p>
          </section>
        );
      })}
    </div>
  );
}

/** Linha da meta mês a mês: de hoje até o alvo, com os marcos mensais. */
export function TrajectoryChart({ kpi, data }: { kpi: Kpi; data: PlanData }) {
  const trajectory = kpiTrajectory(kpi, data);
  if (!trajectory) return null;
  const all = [{ value: trajectory.from, label: "hoje" }, ...trajectory.points.map(p => ({ value: p.value, label: shortMonth(p.label) }))];
  const lo = Math.min(trajectory.from, trajectory.to), hi = Math.max(trajectory.from, trajectory.to);
  const x = (i: number) => 16 + (i / (all.length - 1)) * 308;
  const y = (v: number) => 128 - ((v - lo) / (hi - lo || 1)) * 104;
  const mid = Math.floor(all.length / 2);
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm"><strong>{kpi.name || "Meta"}</strong><span className="font-semibold text-emerald-800">{trajectory.step >= 0 ? "+" : "−"}{formatKpiValue(Math.abs(trajectory.step), kpi)} por mês</span></div>
      <svg viewBox="0 -6 340 156" className="h-auto w-full" role="img" aria-label={`${kpi.name}: de ${formatKpiValue(trajectory.from, kpi)} hoje a ${formatKpiValue(trajectory.to, kpi)} em ${all[all.length - 1].label}`}>
        <line x1="16" y1="128" x2="324" y2="128" stroke="#EAE2DA" />
        <polyline points={all.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} fill="none" stroke="#2F6B4F" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {all.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.value)} r={i === 0 ? 5 : i === all.length - 1 ? 6 : 3.5} fill={i === 0 ? "#2A2622" : i === all.length - 1 ? "#2F6B4F" : "#FFFFFF"} stroke="#2F6B4F" strokeWidth={i === 0 || i === all.length - 1 ? 0 : 2} />)}
        <text x="20" y="144" fontSize="11" fill="#6B625C">Hoje {formatKpiValue(trajectory.from, kpi)}</text>
        <text x="324" y={y(trajectory.to) + (trajectory.to >= trajectory.from ? -12 : 20)} fontSize="11" fill="#2A2622" fontWeight="700" textAnchor="end">{all[all.length - 1].label} {formatKpiValue(trajectory.to, kpi)}</text>
        {all.length > 3 && <text x={x(mid) + 6} y={y(all[mid].value) + (trajectory.to >= trajectory.from ? 18 : -10)} fontSize="11" fill="#6B625C">{all[mid].label} {formatKpiValue(all[mid].value, kpi)}</text>}
      </svg>
    </>
  );
}
