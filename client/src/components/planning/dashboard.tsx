import { BCG_LABELS, GE_LABELS, PLAN_TIERS, bcgQuadrant, computeRfm, formatBRL, geEvaluation, planSummary, tierAllows, type DiagnosticInput, type PlanData, type PlanPeriod } from "@shared/planning";
import { AlertTriangle, ArrowRight, CircleCheck, Info } from "lucide-react";
import { Empty, Pill, Section, Stat } from "./ui";

export function PlanDashboard({ data, diagnostic, onNavigate, showAlerts = true, period }: { data: PlanData; diagnostic?: DiagnosticInput; onNavigate?: (tab: string) => void; showAlerts?: boolean; period?: PlanPeriod | null }) {
  const summary = planSummary(data, new Date(), period);
  const allowed = (tool: Parameters<typeof tierAllows>[1]) => period === undefined || tierAllows(period, tool);
  const rfm = computeRfm(allowed("rfm") ? data.rfmCustomers : []);
  const topSegment = [...rfm.segments].sort((a, b) => b.revenueShare - a.revenueShare)[0];
  const maxGut = Math.max(1, ...summary.topProblems.map(p => p.score));
  return (
    <div className="space-y-5">
      <section className="rounded-[1.75rem] bg-[#2a2622] p-6 text-[#faf8f5] sm:p-8">
        <div className="grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-end">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#eadfd6]">Painel do planejamento</p>
            <h2 className="mt-2 font-serif text-3xl tracking-[-0.02em] sm:text-4xl">{summary.readiness}% pronto para execução</h2>
            <p className="mt-2 max-w-lg text-sm leading-6 text-[#dfd5ce]">Mede se o plano tem metas com forma de medir, projetos aprovados, ações com responsável e prazo e, quando incluso, riscos mapeados. Não mede resultado: ele vem da execução.</p>
          </div>
          <div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={summary.readiness} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-[#eadfd6]" style={{ width: `${summary.readiness}%` }} /></div>
            {diagnostic?.overallScore != null && <p className="mt-3 text-xs text-[#dfd5ce]">Ponto de partida: nota {diagnostic.overallScore}/100 no Diagnóstico 360º.{period ? ` Plano ${PLAN_TIERS[period].label} · ${PLAN_TIERS[period].months} meses.` : ""}</p>}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Metas" value={data.objectives.length} hint={`${summary.kpis} forma(s) de medir`} />
        <Stat label="Projetos prioritários" value={summary.approvedInitiatives} hint={`${summary.proposedInitiatives} em avaliação`} />
        <Stat label="Investimento estimado" value={formatBRL(summary.totalCost)} hint={`${summary.actionsReady}/${summary.actions} ações com responsável e prazo`} />
        {allowed("riscos") ? <Stat label="Riscos altos" value={summary.highRisks} hint={`${data.risks.length} risco(s) mapeado(s)`} /> : <Stat label="Ações no prazo" value={summary.next90.length} hint="começam nos próximos 90 dias" />}
      </div>

      {showAlerts && summary.health.length > 0 && (
        <Section title="O que falta para fechar o plano">
          <ul className="space-y-1.5">
            {summary.health.map((alert, index) => (
              <li key={index} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm hover:bg-[#faf8f5]">
                <span className="flex items-center gap-2">{alert.level === "alto" ? <AlertTriangle className="h-4 w-4 text-red-700" /> : alert.level === "medio" ? <AlertTriangle className="h-4 w-4 text-amber-600" /> : <Info className="h-4 w-4 text-[#776e68]" />}<span><span className="sr-only">{alert.level === "alto" ? "Bloqueante: " : alert.level === "medio" ? "Atenção: " : "Info: "}</span>{alert.text}</span></span>
                {onNavigate && <button type="button" onClick={() => onNavigate(alert.tab)} className="flex shrink-0 items-center gap-1 text-xs font-semibold text-[#a65e3f]">Resolver <ArrowRight className="h-3 w-3" /></button>}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {showAlerts && !summary.health.length && <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900"><CircleCheck className="h-4 w-4" /> Plano completo: todos os objetivos têm indicadores, iniciativas e ações com responsável e prazo.</div>}

      <Section eyebrow="Do objetivo à ação" title="Metas → projetos → ações" description="Cada meta, como ela será medida e o que foi aprovado para alcançá-la.">
        {!summary.objectives.length ? <Empty>Nenhum objetivo definido ainda.</Empty> : (
          <div className="grid gap-3 md:grid-cols-2">
            {summary.objectives.map((objective, index) => (
              <div key={objective.id} className="rounded-2xl border border-[#2a2622]/10 p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">O{index + 1}</p>
                <p className="mt-1 font-serif text-xl leading-tight">{objective.title}</p>
                <ul className="mt-3 space-y-1">
                  {objective.kpis.length ? objective.kpis.map(kpi => <li key={kpi.id} className="flex justify-between gap-3 text-sm"><span className="text-[#6b625c]">{kpi.name || "Indicador"}</span><span className="shrink-0 font-mono text-xs">{kpi.baseline || "?"} → <strong>{kpi.target || "?"}</strong>{kpi.unit && !`${kpi.baseline} ${kpi.target}`.includes(kpi.unit) ? ` ${kpi.unit}` : ""}{kpi.deadline ? ` · ${new Date(`${kpi.deadline}T00:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" })}` : ""}</span></li>) : <li className="text-xs text-amber-800">Sem forma de medir definida</li>}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px]"><Pill>{objective.initiatives} projeto(s)</Pill><Pill>{objective.actions} ação(ões)</Pill><Pill>{formatBRL(objective.cost)}</Pill></div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section eyebrow="Prioridade dos problemas · Matriz GUT" title="O que resolver primeiro">
          {!summary.topProblems.length ? <Empty>Sem problemas registrados.</Empty> : (
            <ul className="space-y-3">
              {summary.topProblems.map(problem => (
                <li key={problem.id}>
                  <div className="flex justify-between gap-3 text-sm"><span className="font-semibold">{problem.title}</span><span className="font-mono text-xs text-[#776e68]">GUT {problem.score}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-[#f1e8e1]"><div className="h-full rounded-full bg-[#a65e3f]" style={{ width: `${(problem.score / maxGut) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section eyebrow="Próximos 90 dias" title="O que começa agora">
          {!summary.next90.length ? <Empty>Nenhuma ação com data nos próximos 90 dias.</Empty> : (
            <ul className="divide-y divide-[#2a2622]/5">
              {summary.next90.slice(0, 8).map(action => (
                <li key={action.id} className="flex justify-between gap-3 py-2 text-sm"><span>{action.what}<span className="block text-xs text-[#776e68]">{action.who || "sem responsável"}</span></span><span className="shrink-0 text-xs text-[#776e68]">{new Date(`${action.start}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}{action.end ? ` – ${new Date(`${action.end}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}` : ""}</span></li>
              ))}
            </ul>
          )}
        </Section>
      </div>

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
