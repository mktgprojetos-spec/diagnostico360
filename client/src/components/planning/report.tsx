import {
  ANSOFF_LABELS, BCG_LABELS, PLAN_TIERS, tierAllows, CONTENT_QUADRANTS, FUNNEL_STAGES, GE_LABELS, INSIGHT_LABELS, ISHIKAWA_CATEGORIES, OPPORTUNITY_QUADRANTS, PLAN_METHOD_VERSION, PRODUCT2_NAME, SERVICE_MENU,
  ansoffStrategy, bcgQuadrant, computeRfm, formatBRL, geEvaluation, initiativePriority, opportunityQuadrant, planSummary, rankInitiatives, rankProblems, riskLevel, roadmapMonths, actionSpan,
  type DiagnosticInput, type OpportunityQuadrant, type PlanData, type PlanPeriod, type PlanTool,
} from "@shared/planning";
import type { ReactNode } from "react";

const fmtDate = (iso: string) => iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR") : "—";

export function PlanReport({ data, diagnostic, companyName, sector, period }: { data: PlanData; diagnostic?: DiagnosticInput; companyName: string | null; sector?: string | null; period?: PlanPeriod | null }) {
  const summary = planSummary(data, new Date(), period);
  const allowed = (tool: PlanTool) => period === undefined || tierAllows(period, tool);
  const byMonth = period ? PLAN_TIERS[period].roadmap === "mensal" : data.context.horizonMonths <= 6;
  const problems = rankProblems(data.problems);
  const approved = rankInitiatives(data.initiatives.filter(i => i.status === "aprovada"));
  const rfm = computeRfm(allowed("rfm") ? data.rfmCustomers : []);
  const revealed = data.insights.filter(i => i.status === "aceito" && ["necessidade_oculta", "contradicao", "decisao", "restricao"].includes(i.type));
  const months = roadmapMonths(data.context.startDate, data.context.horizonMonths);
  const quarters = Array.from(new Set(months.map(m => m.quarter)));
  const sections: Array<{ title: string; body: ReactNode }> = [];
  const add = (title: string, condition: boolean, body: ReactNode) => { if (condition) sections.push({ title, body }); };

  add("Resumo executivo", Boolean(data.context.executiveSummary), <div className="space-y-3 whitespace-pre-line text-[15px] leading-7">{data.context.executiveSummary}</div>);

  add("Ponto de partida: Diagnóstico 360º", Boolean(diagnostic), diagnostic && (
    <div>
      <p className="text-sm leading-6 text-[#6b625c]">Nota geral {diagnostic.overallScore ?? "—"}/100 · confiança {diagnostic.confidenceLabel.toLowerCase()}. As dimensões mais frágeis foram levadas como fraquezas e problemas prioritários para a sessão de clareza.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {diagnostic.dimensions.map(d => <div key={d.id} className="text-sm"><div className="flex justify-between"><span>{d.title}</span><span className="font-mono text-xs">{d.score ?? "—"}</span></div><div className="mt-1 h-1.5 rounded-full bg-[#f1e8e1]"><div className="h-full rounded-full bg-[#a65e3f]" style={{ width: `${d.score ?? 0}%` }} /></div></div>)}
      </div>
    </div>
  ));

  add("O que a sessão de clareza revelou", Boolean(data.context.consultantNotes || revealed.length), (
    <div className="space-y-4">
      {data.context.consultantNotes && <p className="whitespace-pre-line text-[15px] leading-7">{data.context.consultantNotes}</p>}
      {revealed.length > 0 && <ul className="space-y-2">{revealed.map(i => <li key={i.id} className="rounded-xl bg-[#faf8f5] p-3 text-sm"><span className="text-[11px] font-bold uppercase tracking-wider text-[#a65e3f]">{INSIGHT_LABELS[i.type]}</span><p className="mt-1">{i.text}</p>{i.evidence && <p className="mt-1 text-xs italic text-[#6b625c]">“{i.evidence}”</p>}</li>)}</ul>}
    </div>
  ));

  add("Direção estratégica", Boolean(data.context.mission || data.context.vision || data.objectives.length), (
    <div className="space-y-5">
      {(data.context.mission || data.context.vision) && <div className="grid gap-4 sm:grid-cols-2">{data.context.mission && <div><p className="text-[11px] font-bold uppercase tracking-wider text-[#a65e3f]">Missão</p><p className="mt-1 text-sm leading-6">{data.context.mission}</p></div>}{data.context.vision && <div><p className="text-[11px] font-bold uppercase tracking-wider text-[#a65e3f]">Visão</p><p className="mt-1 text-sm leading-6">{data.context.vision}</p></div>}</div>}
      <Table head={["Objetivo", "Indicador", "Hoje", "Meta", "Prazo", "Acompanhamento"]} rows={data.objectives.flatMap((o, index) => (o.kpis.length ? o.kpis : [null]).map((k, ki) => [ki === 0 ? `O${index + 1} · ${o.title}` : "", k?.name || "—", k ? `${k.baseline}${k.unit ? ` ${k.unit}` : ""}` : "—", k ? `${k.target}${k.unit ? ` ${k.unit}` : ""}` : "—", k ? fmtDate(k.deadline) : "—", k?.frequency ?? "—"]))} />
    </div>
  ));

  add("Matriz SWOT / FOFA", allowed("swot") && data.swot.length > 0, (
    <div className="grid gap-3 sm:grid-cols-2">
      {([["S", "Forças"], ["W", "Fraquezas"], ["O", "Oportunidades"], ["T", "Ameaças"]] as const).map(([q, label]) => <div key={q} className="rounded-xl border border-[#2a2622]/10 p-3"><p className="font-serif text-lg">{label}</p><ul className="mt-1 list-disc space-y-1 pl-4 text-sm">{data.swot.filter(s => s.quadrant === q).sort((a, b) => b.weight - a.weight).map(s => <li key={s.id}>{s.text}</li>)}</ul></div>)}
    </div>
  ));

  add("Problemas prioritários e causas", allowed("gut") && problems.length > 0, (
    <div className="space-y-4">
      <Table head={["#", "Problema", "G", "U", "T", "GUT"]} rows={problems.map((p, i) => [`${i + 1}º`, p.title, p.g, p.u, p.t, p.score])} />
      {data.ishikawa.filter(d => d.causes.length).map(diagram => { const problem = problems.find(p => p.id === diagram.problemId); if (!problem) return null; return (
        <div key={diagram.problemId} className="rounded-xl bg-[#faf8f5] p-4">
          <p className="font-semibold">Ishikawa · {problem.title}</p>
          <div className="mt-2 grid gap-2 text-sm sm:grid-cols-3">{ISHIKAWA_CATEGORIES.map(c => { const causes = diagram.causes.filter(x => x.category === c.id); return causes.length ? <div key={c.id}><p className="text-[11px] font-bold uppercase tracking-wider text-[#776e68]">{c.label}</p><ul className="mt-1 space-y-0.5">{causes.map(x => <li key={x.id} className={x.isRoot ? "font-semibold text-[#86472f]" : ""}>{x.isRoot ? "● " : "· "}{x.text}</li>)}</ul></div> : null; })}</div>
          <p className="mt-2 text-[11px] text-[#776e68]">● causa-raiz</p>
        </div>
      ); })}
    </div>
  ));

  add(allowed("ge") ? "Portfólio: BCG e GE-McKinsey" : "Portfólio: Matriz BCG", allowed("bcg") && data.offerings.length > 0, (
    <Table head={["Produto/serviço", "Receita anual", "Crescimento mercado", "Part. relativa", "BCG", ...(allowed("ge") ? ["GE-McKinsey"] : [])]} rows={data.offerings.map(o => { const ge = geEvaluation(o); return [o.name, formatBRL(o.revenue), `${o.marketGrowth}%`, `${String(o.relativeShare).replace(".", ",")}×`, BCG_LABELS[bcgQuadrant(o, data.bcgGrowthThreshold)].label, ...(allowed("ge") ? [ge.strategy ? GE_LABELS[ge.strategy].label : "—"] : [])]; })} />
  ));

  add("Caminhos de crescimento (Ansoff)", allowed("ansoff") && data.ansoff.length > 0, <Table head={["Movimento", "Estratégia", "Risco", "Observações"]} rows={data.ansoff.map(m => { const s = ansoffStrategy(m); return [m.title, ANSOFF_LABELS[s].label, ANSOFF_LABELS[s].risk, m.notes]; })} />);

  add("Clientes (RFM)", rfm.segments.length > 0, (
    <div><p className="mb-3 text-sm text-[#6b625c]">{data.rfmCustomers.length} clientes analisados por recência, frequência e valor.</p>
      <Table head={["Segmento", "Clientes", "% receita", "Ação"]} rows={[...rfm.segments].sort((a, b) => b.revenue - a.revenue).map(s => [s.label, s.count, `${(s.revenueShare * 100).toFixed(0)}%`, s.action])} /></div>
  ));

  add("Marketing de conteúdo", allowed("conteudo") && data.content.length > 0, (
    <Table head={["Quadrante", "Formato", "Funil", "Canal", "Frequência", "Objetivo"]} rows={data.content.map(c => [CONTENT_QUADRANTS.find(q => q.id === c.quadrant)?.label ?? "", c.title, FUNNEL_STAGES.find(s => s.id === c.funnel)?.label ?? "", c.channel, c.frequency, data.objectives.find(o => o.id === c.objectiveId)?.title ?? "—"])} />
  ));

  add("Mapa de oportunidades", data.opportunities.length > 0, (
    <div className="grid gap-3 sm:grid-cols-2">{(Object.keys(OPPORTUNITY_QUADRANTS) as OpportunityQuadrant[]).map(q => { const items = data.opportunities.filter(o => opportunityQuadrant(o) === q); return items.length ? <div key={q} className="rounded-xl border border-[#2a2622]/10 p-3"><p className="font-serif text-lg">{OPPORTUNITY_QUADRANTS[q].label}</p><ul className="mt-1 list-disc space-y-1 pl-4 text-sm">{items.map(o => <li key={o.id}>{o.title}</li>)}</ul></div> : null; })}</div>
  ));

  add("Iniciativas priorizadas", approved.length > 0, <Table head={["#", "Iniciativa", "Objetivo", "Prioridade", "Execução", "Custo estimado"]} rows={approved.map((i, index) => [`${index + 1}º`, i.title, data.objectives.find(o => o.id === i.objectiveId)?.title ?? "—", initiativePriority(i), i.execution === "apoio" ? `Apoio: ${SERVICE_MENU.find(s => s.id === i.serviceId)?.name ?? "a definir"}` : "Interna", formatBRL(i.costEstimate)])} />);

  const actions = data.actions.filter(a => approved.some(i => i.id === a.initiativeId));
  add("Plano de ação 5W2H", actions.length > 0, <Table small head={["O quê", "Por quê", "Onde", "Quem", "Quando", "Como", "Quanto"]} rows={actions.map(a => [a.what, a.why, a.where, a.who || "—", `${fmtDate(a.start)} a ${fmtDate(a.end)}`, a.how, formatBRL(a.howMuch)])} />);

  const buckets = byMonth
    ? months.map((m, index) => ({ key: m.key, title: m.label, subtitle: "", indexes: [index] }))
    : quarters.map(q => { const qMonths = months.filter(m => m.quarter === q); return { key: `T${q}`, title: `T${q}`, subtitle: `${qMonths[0]?.label} a ${qMonths[qMonths.length - 1]?.label}`, indexes: qMonths.map(m => months.indexOf(m)) }; });
  add("Cronograma e roadmap", actions.some(a => a.start), (
    <div className="grid gap-3 sm:grid-cols-2">{buckets.map(bucket => { const list = actions.filter(a => { const span = actionSpan(a, months); return span && bucket.indexes.some(i => i >= span.from && i <= span.to); }); return <div key={bucket.key} className="rounded-xl border border-[#2a2622]/10 p-3"><p className="font-serif text-lg">{bucket.title} {bucket.subtitle && <span className="text-sm text-[#776e68]">· {bucket.subtitle}</span>}</p>{list.length ? <ul className="mt-1 space-y-1 text-sm">{list.map(a => <li key={a.id}>{a.what} <span className="text-xs text-[#776e68]">({a.who || "sem responsável"})</span></li>)}</ul> : <p className="mt-1 text-xs text-[#776e68]">Sem ações previstas.</p>}</div>; })}</div>
  ));

  add("Riscos e mitigação", allowed("riscos") && data.risks.length > 0, <Table head={["Risco", "Nível", "Mitigação", "Responsável"]} rows={[...data.risks].sort((a, b) => riskLevel(b).value - riskLevel(a).value).map(r => { const l = riskLevel(r); return [r.text, `${l.level === "alto" ? "Alto" : l.level === "medio" ? "Médio" : "Baixo"} (${l.value})`, r.mitigation || "—", r.owner || "—"]; })} />);

  add("Recursos e investimento", actions.length > 0, <p className="text-[15px] leading-7">Investimento total estimado: <strong>{formatBRL(summary.totalCost)}</strong>, distribuído em {summary.approvedInitiatives} iniciativa(s) e {summary.actions} ação(ões). {approved.filter(i => i.execution === "apoio").length > 0 ? `${approved.filter(i => i.execution === "apoio").length} iniciativa(s) preveem apoio especializado.` : ""} Os valores são estimativas para orientar decisão e devem ser confirmados com orçamentos.</p>);

  return (
    <article className="mx-auto max-w-4xl bg-white text-[#2a2622] print:max-w-none">
      <header className="border-b border-[#2a2622]/10 px-8 py-12 sm:px-12">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#a65e3f]">{PRODUCT2_NAME}</p>
        <h1 className="mt-4 font-serif text-5xl tracking-[-0.04em]">{companyName ?? "Empresa"}</h1>
        <p className="mt-3 text-sm text-[#776e68]">{sector ? `${sector} · ` : ""}{period ? `Plano ${PLAN_TIERS[period].label} · ` : ""}Horizonte de {data.context.horizonMonths} meses a partir de {fmtDate(data.context.startDate)} · emitido em {new Date().toLocaleDateString("pt-BR")} · método {PLAN_METHOD_VERSION}</p>
      </header>
      <div className="space-y-10 px-8 py-10 sm:px-12">
        {sections.map((section, index) => (
          <section key={section.title} className="break-inside-avoid-page">
            <h2 className="font-serif text-2xl tracking-[-0.02em]"><span className="mr-3 text-[#a65e3f]">{String(index + 1).padStart(2, "0")}</span>{section.title}</h2>
            <div className="mt-4">{section.body}</div>
          </section>
        ))}
        <section className="rounded-2xl bg-[#faf8f5] p-6 text-sm leading-6 text-[#6b625c]">
          <p className="font-semibold text-[#2a2622]">Como acompanhar e limitações</p>
          <p className="mt-2">Este plano foi construído a partir do Diagnóstico 360º, da sessão de clareza e das informações fornecidas pela empresa. Estimativas de mercado, receita e custo dependem da qualidade desses dados. Nenhuma etapa garante resultado: a eficácia depende da execução, do acompanhamento dos indicadores e das decisões de correção ao longo do caminho.</p>
          <p className="mt-2">Para manter o plano vivo (comparar planejado e realizado, registrar decisões e atualizar metas), o próximo passo recomendado é o Acompanhamento Estratégico.</p>
        </section>
      </div>
    </article>
  );
}

function Table({ head, rows, small }: { head: string[]; rows: Array<Array<ReactNode>>; small?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-left ${small ? "text-xs" : "text-sm"}`}>
        <thead className="border-b border-[#2a2622]/15 text-[10px] uppercase tracking-wider text-[#776e68]"><tr>{head.map(h => <th key={h} className="py-2 pr-3 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i} className="border-b border-[#2a2622]/5 align-top">{row.map((cell, j) => <td key={j} className="py-2 pr-3 leading-5">{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
