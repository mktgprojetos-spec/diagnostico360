import {
  reviewSummary, ANSOFF_LABELS, BCG_LABELS, PLAN_TIERS, TOOL_GUIDE, tierAllows, CONTENT_QUADRANTS, FUNNEL_STAGES, GE_LABELS, INSIGHT_LABELS, ISHIKAWA_CATEGORIES, OPPORTUNITY_QUADRANTS, PLAN_METHOD_VERSION, PRODUCT2_NAME, SERVICE_MENU,
  ansoffStrategy, bcgQuadrant, planEndDate, computeRfm, formatBRL, geEvaluation, initiativePriority, opportunityQuadrant, planSummary, rankInitiatives, rankProblems, riskLevel, roadmapMonths, actionSpan,
  type DiagnosticInput, type OpportunityQuadrant, type PlanData, type GuideKey, type PlanPeriod, type PlanTool,
} from "@shared/planning";
import type { ReactNode } from "react";
import { approvedProjects, attackOrder, dimensionFocus, kpiTrajectory } from "@shared/planDecisions";
import { TrajectoryChart } from "./dashboard";

const INVEST_COLORS = ["#a65e3f", "#2f6b4f", "#5e8fb0", "#c9885f", "#7a9e8b", "#8c6ba8"];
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
  const sections: Array<{ title: string; body: ReactNode; guide?: GuideKey[] }> = [];
  // Cada seção mostra a pergunta que responde e como ler, com o método como selo.
  const guideByTitle: Record<string, GuideKey[]> = {
    [TOOL_GUIDE.diagnostico.name]: ["diagnostico"],
    "O que a sessão de clareza revelou": ["sessao"],
    "Aonde queremos chegar": ["objetivos"],
    [TOOL_GUIDE.swot.name]: ["swot"],
    "O que resolver primeiro e por quê": ["gut", "ishikawa"],
    "Produtos, serviços e onde investir": ["bcg", "ge"],
    [TOOL_GUIDE.bcg.name]: ["bcg"],
    [TOOL_GUIDE.ansoff.name]: ["ansoff"],
    [TOOL_GUIDE.rfm.name]: ["rfm"],
    [TOOL_GUIDE.conteudo.name]: ["conteudo"],
    [TOOL_GUIDE.oportunidades.name]: ["oportunidades"],
    [TOOL_GUIDE.iniciativas.name]: ["iniciativas"],
    [TOOL_GUIDE.acao.name]: ["acao"],
    [TOOL_GUIDE.roadmap.name]: ["roadmap"],
    [TOOL_GUIDE.riscos.name]: ["riscos"],
  };
  const add = (title: string, condition: boolean, body: ReactNode, guide?: GuideKey[]) => { if (condition) sections.push({ title, body, guide: guide ?? guideByTitle[title] }); };

  add("Resumo executivo", Boolean(data.context.executiveSummary), <div className="space-y-3 whitespace-pre-line text-[15px] leading-7">{data.context.executiveSummary}</div>);

  add(TOOL_GUIDE.diagnostico.name, Boolean(diagnostic), diagnostic && (
    <div>
      <p className="text-sm leading-6 text-[#6b625c]">Nota geral {diagnostic.overallScore ?? "—"}/100 · confiança {diagnostic.confidenceLabel.toLowerCase()}. As dimensões mais frágeis foram levadas como fraquezas e problemas prioritários para a sessão de clareza.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {diagnostic.dimensions.map(d => <div key={d.id} className="text-sm"><div className="flex justify-between"><span>{d.title}</span><span className="font-mono text-xs">{d.score ?? "—"}</span></div><div className="mt-1 h-1.5 rounded-full bg-[#f1e8e1]"><div className="h-full rounded-full bg-[#a65e3f]" style={{ width: `${d.score ?? 0}%` }} /></div></div>)}
      </div>
    </div>
  ));

  const review = reviewSummary(data);
  const reviewNotes = review.findingNotes;
  add("O que mudou desde o diagnóstico", review.started, (
    <div className="space-y-4 text-sm leading-6">
      <p className="text-[15px] leading-7">Na sessão de clareza, o diagnóstico foi repassado item a item: <strong>{review.confirmed} de {review.findings}</strong> leituras, pontos de atenção e observações da revisão se confirmaram, <strong>{review.done} de {review.suggestions}</strong> recomendações já tinham sido colocadas em prática{review.signals.total ? <> e <strong>{review.signals.checked} de {review.signals.total}</strong> sinais de avanço já aparecem no dia a dia</> : null}.</p>
      {review.effective.length > 0 && <div><p className="font-semibold">Já feito</p><ul className="mt-1 list-disc space-y-1 pl-5">{review.effective.map((e, i) => <li key={i}>{e.text}{e.note.trim() && <span className="text-[#6b625c]"> — {e.note.trim()}</span>}</li>)}</ul></div>}
      {reviewNotes.length > 0 && <div><p className="font-semibold">Complementos e ajustes à leitura do diagnóstico</p><ul className="mt-1 list-disc space-y-1 pl-5">{reviewNotes.map((e, i) => <li key={i}><span className="text-[#6b625c]">{e.dimensionTitle}:</span> {e.note.trim()}</li>)}</ul></div>}
      {data.diagnosticReview.generalNote.trim() && <p className="whitespace-pre-line rounded-xl bg-[#faf8f5] p-3">{data.diagnosticReview.generalNote.trim()}</p>}
    </div>
  ));

  add("O que a sessão de clareza revelou", Boolean(data.context.consultantNotes || revealed.length), (
    <div className="space-y-4">
      {data.context.consultantNotes && <p className="whitespace-pre-line text-[15px] leading-7">{data.context.consultantNotes}</p>}
      {revealed.length > 0 && <ul className="space-y-2">{revealed.map(i => <li key={i.id} className="rounded-xl bg-[#faf8f5] p-3 text-sm"><span className="text-[11px] font-bold uppercase tracking-wider text-[#a65e3f]">{INSIGHT_LABELS[i.type]}</span><p className="mt-1">{i.text}</p>{i.evidence && <p className="mt-1 text-xs italic text-[#6b625c]">“{i.evidence}”</p>}</li>)}</ul>}
    </div>
  ));

  add("Aonde queremos chegar", Boolean(data.context.mission || data.context.vision || data.objectives.length), (
    <div className="space-y-5">
      {(data.context.mission || data.context.vision) && <div className="grid gap-4 sm:grid-cols-2">{data.context.mission && <div><p className="text-[11px] font-bold uppercase tracking-wider text-[#a65e3f]">Missão</p><p className="mt-1 text-sm leading-6">{data.context.mission}</p></div>}{data.context.vision && <div><p className="text-[11px] font-bold uppercase tracking-wider text-[#a65e3f]">Visão</p><p className="mt-1 text-sm leading-6">{data.context.vision}</p></div>}</div>}
      <Table head={["Objetivo", "Como medir", "Hoje", "Meta", "Prazo", "Acompanhamento"]} rows={data.objectives.flatMap((o, index) => (o.kpis.length ? o.kpis : [null]).map((k, ki) => [ki === 0 ? `O${index + 1} · ${o.title}` : "", k?.name || "—", k ? `${k.baseline}${k.unit ? ` ${k.unit}` : ""}` : "—", k ? `${k.target}${k.unit ? ` ${k.unit}` : ""}` : "—", k ? fmtDate(k.deadline) : "—", k?.frequency ?? "—"]))} />
    </div>
  ));

  add(TOOL_GUIDE.swot.name, allowed("swot") && data.swot.length > 0, (
    <div className="grid gap-3 sm:grid-cols-2">
      {([["S", "Forças"], ["W", "Fraquezas"], ["O", "Oportunidades"], ["T", "Ameaças"]] as const).map(([q, label]) => <div key={q} className="rounded-xl border border-[#2a2622]/10 p-3"><p className="font-serif text-lg">{label}</p><ul className="mt-1 list-disc space-y-1 pl-4 text-sm">{data.swot.filter(s => s.quadrant === q).sort((a, b) => b.weight - a.weight).map(s => <li key={s.id}>{s.text}</li>)}</ul></div>)}
    </div>
  ));

  add("O que resolver primeiro e por quê", allowed("gut") && problems.length > 0, (
    <div className="space-y-4">
      <Table head={["#", "Problema", "Gravidade", "Urgência", "Tendência", "Prioridade"]} rows={problems.map((p, i) => [`${i + 1}º`, p.title, p.g, p.u, p.t, p.score])} />
      {data.ishikawa.filter(d => d.causes.length).map(diagram => { const problem = problems.find(p => p.id === diagram.problemId); if (!problem) return null; return (
        <div key={diagram.problemId} className="rounded-xl bg-[#faf8f5] p-4">
          <p className="font-semibold">Causas de: {problem.title}</p>
          <div className="mt-2 grid gap-2 text-sm sm:grid-cols-3">{ISHIKAWA_CATEGORIES.map(c => { const causes = diagram.causes.filter(x => x.category === c.id); return causes.length ? <div key={c.id}><p className="text-[11px] font-bold uppercase tracking-wider text-[#776e68]">{c.label}</p><ul className="mt-1 space-y-0.5">{causes.map(x => <li key={x.id} className={x.isRoot ? "font-semibold text-[#86472f]" : ""}>{x.isRoot ? "● " : "· "}{x.text}</li>)}</ul></div> : null; })}</div>
          <p className="mt-2 text-[11px] text-[#776e68]">● causa-raiz</p>
        </div>
      ); })}
    </div>
  ));

  add(allowed("ge") ? "Produtos, serviços e onde investir" : TOOL_GUIDE.bcg.name, allowed("bcg") && data.offerings.length > 0, (
    <Table head={["Produto/serviço", "Receita anual", "Crescimento mercado", "Part. relativa", "BCG", ...(allowed("ge") ? ["GE-McKinsey"] : [])]} rows={data.offerings.map(o => { const ge = geEvaluation(o); return [o.name, formatBRL(o.revenue), `${o.marketGrowth}%`, `${String(o.relativeShare).replace(".", ",")}×`, BCG_LABELS[bcgQuadrant(o, data.bcgGrowthThreshold)].label, ...(allowed("ge") ? [ge.strategy ? GE_LABELS[ge.strategy].label : "—"] : [])]; })} />
  ));

  add(TOOL_GUIDE.ansoff.name, allowed("ansoff") && data.ansoff.length > 0, <Table head={["Movimento", "Estratégia", "Risco", "Observações"]} rows={data.ansoff.map(m => { const s = ansoffStrategy(m); return [m.title, ANSOFF_LABELS[s].label, ANSOFF_LABELS[s].risk, m.notes]; })} />);

  add(TOOL_GUIDE.rfm.name, rfm.segments.length > 0, (
    <div><p className="mb-3 text-sm text-[#6b625c]">{data.rfmCustomers.length} clientes analisados por recência, frequência e valor.</p>
      <Table head={["Segmento", "Clientes", "% receita", "Ação"]} rows={[...rfm.segments].sort((a, b) => b.revenue - a.revenue).map(s => [s.label, s.count, `${(s.revenueShare * 100).toFixed(0)}%`, s.action])} /></div>
  ));

  add(TOOL_GUIDE.conteudo.name, allowed("conteudo") && data.content.length > 0, (
    <Table head={["Quadrante", "Formato", "Funil", "Canal", "Frequência", "Objetivo"]} rows={data.content.map(c => [CONTENT_QUADRANTS.find(q => q.id === c.quadrant)?.label ?? "", c.title, FUNNEL_STAGES.find(s => s.id === c.funnel)?.label ?? "", c.channel, c.frequency, data.objectives.find(o => o.id === c.objectiveId)?.title ?? "—"])} />
  ));

  add(TOOL_GUIDE.oportunidades.name, data.opportunities.length > 0, (
    <div className="grid gap-3 sm:grid-cols-2">{(Object.keys(OPPORTUNITY_QUADRANTS) as OpportunityQuadrant[]).map(q => { const items = data.opportunities.filter(o => opportunityQuadrant(o) === q); return items.length ? <div key={q} className="rounded-xl border border-[#2a2622]/10 p-3"><p className="font-serif text-lg">{OPPORTUNITY_QUADRANTS[q].label}</p><ul className="mt-1 list-disc space-y-1 pl-4 text-sm">{items.map(o => <li key={o.id}>{o.title}</li>)}</ul></div> : null; })}</div>
  ));

  add(TOOL_GUIDE.iniciativas.name, approved.length > 0, <Table head={["#", "Projeto", "Meta atendida", "Prioridade", "Execução", "Custo estimado"]} rows={approved.map((i, index) => [`${index + 1}º`, i.title, data.objectives.find(o => o.id === i.objectiveId)?.title ?? "—", initiativePriority(i), i.execution === "apoio" ? `Apoio: ${SERVICE_MENU.find(s => s.id === i.serviceId)?.name ?? "a definir"}` : "Interna", formatBRL(i.costEstimate)])} />);

  const actions = data.actions.filter(a => approved.some(i => i.id === a.initiativeId));
  add(TOOL_GUIDE.acao.name, actions.length > 0, <Table small head={["O quê", "Por quê", "Onde", "Quem", "Quando", "Como", "Quanto"]} rows={actions.map(a => [a.what, a.why, a.where, a.who || "—", `${fmtDate(a.start)} a ${fmtDate(a.end)}`, a.how, formatBRL(a.howMuch)])} />);

  const buckets = byMonth
    ? months.map((m, index) => ({ key: m.key, title: m.label, subtitle: "", indexes: [index] }))
    : quarters.map(q => { const qMonths = months.filter(m => m.quarter === q); return { key: `T${q}`, title: `T${q}`, subtitle: `${qMonths[0]?.label} a ${qMonths[qMonths.length - 1]?.label}`, indexes: qMonths.map(m => months.indexOf(m)) }; });
  add(TOOL_GUIDE.roadmap.name, actions.some(a => a.start), (
    <div className="grid gap-3 sm:grid-cols-2">{buckets.map(bucket => { const list = actions.filter(a => { const span = actionSpan(a, months); return span && bucket.indexes.some(i => i >= span.from && i <= span.to); }); return <div key={bucket.key} className="rounded-xl border border-[#2a2622]/10 p-3"><p className="font-serif text-lg">{bucket.title} {bucket.subtitle && <span className="text-sm text-[#776e68]">· {bucket.subtitle}</span>}</p>{list.length ? <ul className="mt-1 space-y-1 text-sm">{list.map(a => <li key={a.id}>{a.what} <span className="text-xs text-[#776e68]">({a.who || "sem responsável"})</span></li>)}</ul> : <p className="mt-1 text-xs text-[#776e68]">Sem ações previstas.</p>}</div>; })}</div>
  ));

  add(TOOL_GUIDE.riscos.name, allowed("riscos") && data.risks.length > 0, <Table head={["Risco", "Nível", "Mitigação", "Responsável"]} rows={[...data.risks].sort((a, b) => riskLevel(b).value - riskLevel(a).value).map(r => { const l = riskLevel(r); return [r.text, `${l.level === "alto" ? "Alto" : l.level === "medio" ? "Médio" : "Baixo"} (${l.value})`, r.mitigation || "—", r.owner || "—"]; })} />);

  add("Recursos e investimento", actions.length > 0, <p className="text-[15px] leading-7">Investimento total estimado: <strong>{formatBRL(summary.totalCost)}</strong>, distribuído em {summary.approvedInitiatives} projeto(s) e {summary.actions} ação(ões). {approved.filter(i => i.execution === "apoio").length > 0 ? `${approved.filter(i => i.execution === "apoio").length} projeto(s) preveem apoio especializado.` : ""} Os valores são estimativas para orientar decisão e devem ser confirmados com orçamentos.</p>);

  const usedMethods = Array.from(new Set(sections.flatMap(section => section.guide ?? [])));
  const projects = attackOrder(approvedProjects(data));
  const invest = projects.reduce((sum, p) => sum + p.cost, 0);
  const paid = projects.filter(p => p.cost > 0).sort((a, b) => b.cost - a.cost);
  const focus = diagnostic ? dimensionFocus(data, diagnostic.dimensions) : {};
  const scored = (diagnostic?.dimensions ?? []).filter((d): d is typeof d & { score: number } => d.score !== null);
  const focusDims = [...scored].sort((a, b) => a.score - b.score);
  const weakest = focusDims.slice(0, 2).map(d => d.title);
  const strongest = focusDims.length > 2 ? focusDims[focusDims.length - 1].title : "";
  const goals = data.objectives.map(objective => ({ objective, kpi: objective.kpis.find(k => k.target) })).filter((g): g is { objective: typeof g.objective; kpi: NonNullable<typeof g.kpi> } => Boolean(g.kpi)).filter(g => kpiTrajectory(g.kpi, data));
  const lead = data.context.executiveSummary.split(/\n\s*\n/)[0]?.trim() ?? "";

  return (
    <article className="mx-auto max-w-4xl overflow-hidden bg-white text-[#2a2622] print:max-w-none">
      <header className="bg-[#2a2622] px-8 py-12 text-[#faf8f5] sm:px-12 print:bg-white print:text-[#2a2622]">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#e8b9a3] print:text-[#a65e3f]">{PRODUCT2_NAME}{period ? ` · Plano ${PLAN_TIERS[period].label}` : ""}{data.context.startDate ? ` · ${fmtDate(data.context.startDate)} a ${fmtDate(planEndDate(data.context))}` : ""}</p>
        <h1 className="mt-4 font-serif text-5xl tracking-[-0.04em]">{companyName ?? "Empresa"}</h1>
        {lead && <p className="mt-4 max-w-2xl text-lg leading-8 opacity-90">{lead}</p>}
        <p className="mt-3 text-sm opacity-70">{sector ? `${sector} · ` : ""}Horizonte de {data.context.horizonMonths} meses · emitido em {new Date().toLocaleDateString("pt-BR")}</p>
        <nav aria-label="Índice do relatório" className="mt-6 flex flex-wrap gap-2 print:hidden">
          {[["visao", "Em 30 segundos"], ...(focusDims.length ? [["atua", "Onde o plano atua"]] : []), ...(projects.length ? [["primeiro", "O que fazer primeiro"]] : []), ...(paid.length || goals.length ? [["investir", "Onde investir e metas"]] : []), ["detalhes", "Detalhamento"]].map(([id, label]) => <a key={id} href={`#${id}`} className="rounded-full border border-white/30 px-3.5 py-1.5 text-xs font-semibold text-[#faf8f5] no-underline hover:bg-white/10">{label}</a>)}
        </nav>
      </header>
      <div className="space-y-10 px-8 py-10 sm:px-12">
        <section id="visao" className="scroll-mt-6 break-inside-avoid-page space-y-4">
          <h2 className="font-serif text-3xl tracking-[-0.02em]">O plano em 30 segundos</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-[#faf8f5] p-5"><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">Onde estamos</p><p className="mt-2 text-3xl font-semibold">{diagnostic?.overallScore ?? "—"}<span className="text-base font-normal text-[#6b625c]">/100</span></p><p className="mt-1 text-sm leading-6">{weakest.length ? `Mais frágil: ${weakest.join(" e ")}.` : "Nota do Diagnóstico 360º."}{strongest ? ` Mais forte: ${strongest}.` : ""}</p></div>
            <div className="rounded-2xl bg-[#faf8f5] p-5"><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">Aonde vamos</p><p className="mt-2 text-3xl font-semibold">{data.objectives.length} meta{data.objectives.length === 1 ? "" : "s"}</p><p className="mt-1 line-clamp-3 text-sm leading-6">{data.objectives.map(o => o.title).join(" · ") || "A definir."}</p></div>
            <div className="rounded-2xl bg-[#faf8f5] p-5"><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">Como chegamos</p><p className="mt-2 text-3xl font-semibold">{projects.length} projeto{projects.length === 1 ? "" : "s"}</p><p className="mt-1 text-sm leading-6">{invest ? `${formatBRL(invest)} de investimento no período.` : "Sem custo além do tempo da equipe."}</p></div>
          </div>
          {review.started && <p className="rounded-2xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-950">Desde o diagnóstico: {review.confirmed} de {review.findings} leituras se confirmaram e {review.done} de {review.suggestions} recomendações já estavam em prática.</p>}
        </section>

        {focusDims.length > 0 && (
          <section id="atua" className="scroll-mt-6 break-inside-avoid-page space-y-4">
            <div><h2 className="font-serif text-3xl tracking-[-0.02em]">Onde o plano atua</h2><p className="mt-1 text-sm text-[#6b625c]">Nota de cada dimensão no Diagnóstico 360º (0 a 100). Em terracota, as que os projetos deste plano atacam.</p></div>
            <div className="space-y-2.5">
              {focusDims.map(dimension => { const projectsHere = focus[dimension.id] ?? []; return (
                <div key={dimension.id} className="grid items-center gap-3 sm:grid-cols-[13rem_1fr_8rem]">
                  <span className={`text-sm ${projectsHere.length ? "font-semibold" : ""}`}>{dimension.title}</span>
                  <span className="relative h-3.5 rounded-full bg-[#f4efe9]"><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${dimension.score}%`, background: projectsHere.length ? "#a65e3f" : "#d9cfc6" }} /><span className="absolute -top-0.5 text-xs font-bold" style={{ left: `calc(${dimension.score}% + 8px)` }}>{dimension.score}</span></span>
                  {projectsHere.length ? <span className="justify-self-start rounded-full bg-[#f8eee8] px-2.5 py-0.5 text-xs font-bold text-[#86472f]">Projeto{projectsHere.length > 1 ? "s" : ""} {projectsHere.join(" e ")}</span> : <span className="text-xs text-[#6b625c]">fora do foco</span>}
                </div>
              ); })}
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-[#4a433e]"><span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[#a65e3f]" />Atacada pelo plano</span><span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[#d9cfc6]" />Fora do foco agora</span></div>
          </section>
        )}

        {projects.length > 0 && (
          <section id="primeiro" className="scroll-mt-6 space-y-4">
            <div><h2 className="font-serif text-3xl tracking-[-0.02em]">O que fazer primeiro</h2><p className="mt-1 text-sm text-[#6b625c]">Na ordem de prioridade: impacto × urgência × facilidade.</p></div>
            <ol className="space-y-2.5">
              {projects.map((project, index) => (
                <li key={project.id} className="flex break-inside-avoid gap-4 rounded-2xl border border-[#2a2622]/10 p-4">
                  <span className="w-7 shrink-0 font-serif text-3xl leading-none text-[#a65e3f]">{index + 1}</span>
                  <div className="min-w-0"><p className="text-[16px] font-semibold leading-snug">{project.title}</p><p className="mt-1 text-sm leading-6 text-[#6b625c]">{[project.start ? `${fmtDate(project.start)} a ${fmtDate(project.end)}` : "", project.owner, project.cost ? formatBRL(project.cost) : "sem custo"].filter(Boolean).join(" · ")}{project.initiative.description ? `. ${project.initiative.description}` : ""}</p></div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {(paid.length > 0 || goals.length > 0) && (
          <section id="investir" className="scroll-mt-6 break-inside-avoid-page grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <h2 className="font-serif text-3xl tracking-[-0.02em]">Onde investir</h2>
              {paid.length ? (<>
                <div className="flex h-7 overflow-hidden rounded-xl">{paid.map((p, i) => <span key={p.id} style={{ width: `${(p.cost / invest) * 100}%`, background: INVEST_COLORS[i % INVEST_COLORS.length] }} />)}</div>
                <ul className="space-y-1.5 text-sm">{paid.map((p, i) => <li key={p.id} className="flex items-center justify-between gap-3"><span className="flex items-center gap-2"><span className="h-3 w-3 shrink-0 rounded" style={{ background: INVEST_COLORS[i % INVEST_COLORS.length] }} />{p.title}</span><strong className="shrink-0">{formatBRL(p.cost)}</strong></li>)}</ul>
                {projects.length > paid.length && <p className="text-sm text-[#6b625c]">{projects.length - paid.length} projeto(s) não custam nada além de tempo.</p>}
              </>) : <p className="text-sm text-[#6b625c]">Os projetos deste plano não têm custo além do tempo da equipe.</p>}
            </div>
            <div className="space-y-3">
              <h2 className="font-serif text-3xl tracking-[-0.02em]">Como saber que funcionou</h2>
              {goals.length ? goals.map(({ objective, kpi }) => <div key={objective.id} className="rounded-2xl border border-[#2a2622]/10 p-4"><TrajectoryChart kpi={kpi} data={data} /></div>) : <p className="text-sm text-[#6b625c]">As metas aparecem aqui quando tiverem valor de hoje e alvo em número.</p>}
            </div>
          </section>
        )}

        <div id="detalhes" className="scroll-mt-6 border-t border-[#2a2622]/10 pt-8"><p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#a65e3f]">Detalhamento do plano</p><p className="mt-1 text-sm text-[#6b625c]">As análises que sustentam as escolhas acima, uma por seção.</p></div>
        {sections.map((section, index) => (
          <section key={section.title} className="break-inside-avoid-page">
            <h2 className="font-serif text-2xl tracking-[-0.02em]"><span className="mr-3 text-[#a65e3f]">{String(index + 1).padStart(2, "0")}</span>{section.title}</h2>
            {section.guide?.length ? (
              <div className="mt-2 space-y-1">
                {section.guide.map(key => <p key={key} className="text-sm leading-6 text-[#6b625c]"><strong className="text-[#2a2622]">{TOOL_GUIDE[key].question}</strong> {TOOL_GUIDE[key].howToRead} <span className="text-xs uppercase tracking-wider text-[#a65e3f]">· {TOOL_GUIDE[key].technical}</span></p>)}
              </div>
            ) : null}
            <div className="mt-4">{section.body}</div>
          </section>
        ))}
        {usedMethods.length > 0 && (
          <section className="break-inside-avoid-page rounded-2xl border border-[#2a2622]/10 p-6 text-sm leading-6">
            <p className="font-semibold">Métodos usados neste planejamento</p>
            <p className="mt-1 text-[#6b625c]">Cada análise segue um método reconhecido de gestão. Os nomes técnicos ficam aqui para consulta.</p>
            <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {usedMethods.map(key => <div key={key}><dt className="font-semibold text-[#2a2622]">{TOOL_GUIDE[key].technical}</dt><dd className="text-[#6b625c]">{TOOL_GUIDE[key].name}: {TOOL_GUIDE[key].question.charAt(0).toLowerCase() + TOOL_GUIDE[key].question.slice(1)}</dd></div>)}
            </dl>
          </section>
        )}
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
