import {
  reviewSummary, companyDisplayName, ANSOFF_LABELS, BCG_LABELS, PLAN_TIERS, PHASE3_VISIBLE_TO_CLIENT, TOOL_GUIDE, executionLabel, tierAllows, CONTENT_QUADRANTS, FUNNEL_STAGES, GE_LABELS, INSIGHT_LABELS, ISHIKAWA_CATEGORIES, OPPORTUNITY_QUADRANTS, PRODUCT2_NAME, SERVICE_MENU,
  ansoffStrategy, bcgQuadrant, planEndDate, computeRfm, contentCoverage, formatBRL, geEvaluation, opportunityQuadrant, rankProblems, riskLevel,
  type Action, type AnsoffStrategy, type BcgQuadrant, type DiagnosticInput, type GeStrategy, type GuideKey, type OpportunityQuadrant, type PlanData, type PlanPeriod, type PlanTool, type RfmSegmentId, type SwotItem,
} from "@shared/planning";
import { useState, type ReactNode } from "react";
import { approvedProjects, attackOrder, dimensionFocus, kpiTrajectory, type ProjectView } from "@shared/planDecisions";
import { goalProgress, GOAL_STAGES, todayIso } from "@shared/planProgress";
import { ChevronDown, Target } from "lucide-react";
import { GOAL_COLORS, GoalsRoadmap, TrajectoryChart } from "./dashboard";
import { GutChart, swotStrategy } from "./analysis";
import { PROJECT_COLORS, PlanCalendar, STEP_STATUS } from "./execution";

/* Paleta e peças comuns -------------------------------------------------------------------- */

const C = {
  green: { color: "#2F6B4F", bg: "#EAF4EE" }, accent: { color: "#A65E3F", bg: "#F8EEE8" }, blue: { color: "#4F6A86", bg: "#EEF2F6" },
  amber: { color: "#A8701A", bg: "#FBF3E4" }, red: { color: "#B3443A", bg: "#FBEDEB" }, gray: { color: "#8A817B", bg: "#F3F1EF" },
};
type Tone = keyof typeof C;
const fmtDate = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR") : "—");
const shortDate = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "") : "—");
const pct = (v: number) => `${Math.round(v * 100)}%`;

function Chapter({ id, n, title, lead, children }: { id: string; n: number; title: string; lead: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-8 print:break-before-page">
      <div className="flex items-end gap-4 border-b-2 border-[#2a2622] pb-3 break-after-avoid">
        <span className="font-serif text-6xl leading-none text-[#a65e3f]">{n}</span>
        <div><h2 className="font-serif text-3xl tracking-[-0.02em]">{title}</h2><p className="text-sm text-[#6b625c]">{lead}</p></div>
      </div>
      {children}
    </section>
  );
}

/** Cada ferramenta: o passo no fluxo, a pergunta, como ler, o desenho e o que ele diz. */
function Block({ step, guide, title, takeaway, children }: { step?: string; guide?: GuideKey; title?: string; takeaway?: ReactNode; children: ReactNode }) {
  const g = guide ? TOOL_GUIDE[guide] : null;
  return (
    <div className="break-inside-avoid-page space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {step && <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#a65e3f]">{step}</p>}
          <h3 className="mt-0.5 font-serif text-2xl leading-tight">{title ?? g?.name}</h3>
          {g && <p className="mt-1 text-sm leading-6 text-[#4a433e]"><strong>{g.question}</strong> <span className="text-[#6b625c]">{g.howToRead}</span></p>}
        </div>
        {g && <span className="shrink-0 rounded-full border border-[#2a2622]/12 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#776e68]">{g.technical}</span>}
      </div>
      {children}
      {takeaway && <p className="flex items-start gap-2.5 rounded-2xl bg-[#2a2622] px-4 py-3 text-sm leading-6 text-white print:bg-[#f1e8e1] print:text-[#2a2622]"><Target className="mt-0.5 h-4 w-4 shrink-0 text-[#E8B9A0]" /><span>{takeaway}</span></p>}
    </div>
  );
}

function Quad({ tone, title, sub, children, count }: { tone: Tone; title: string; sub?: string; children: ReactNode; count?: number }) {
  return (
    <div className="flex flex-col rounded-2xl p-4" style={{ background: C[tone].bg }}>
      <div className="flex items-baseline justify-between gap-2"><p className="font-serif text-xl" style={{ color: C[tone].color }}>{title}</p>{count !== undefined && <span className="font-serif text-2xl" style={{ color: C[tone].color }}>{count}</span>}</div>
      {sub && <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6b625c]">{sub}</p>}
      <div className="mt-2 flex-1">{children}</div>
    </div>
  );
}

function Axis2x2({ cols, rows, cells }: { cols: [string, string]; rows: [string, string]; cells: ReactNode[] }) {
  const axis = "text-[10px] font-bold uppercase tracking-[0.14em] text-[#776e68]";
  return (
    <div className="grid grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,1fr)] gap-2.5">
      <span />{cols.map(c => <span key={c} className={`text-center ${axis}`}>{c}</span>)}
      {rows.map((r, i) => <div key={r} className="contents"><span className={`flex items-center justify-center ${axis}`}><span className="rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">{r}</span></span>{cells[i * 2]}{cells[i * 2 + 1]}</div>)}
    </div>
  );
}

/* Relatório -------------------------------------------------------------------------------- */

export function PlanReport({ data, diagnostic, companyName, sector, period, planId, internal = false }: { data: PlanData; diagnostic?: DiagnosticInput; companyName: string | null; sector?: string | null; period?: PlanPeriod | null; planId?: number; /** Painel da consultora: mostra a fase 3 (acompanhamento), ainda oculta para o cliente. */ internal?: boolean }) {
  const allowed = (tool: PlanTool) => period === undefined || tierAllows(period, tool);
  const problems = rankProblems(data.problems);
  const rfm = computeRfm(allowed("rfm") ? data.rfmCustomers : []);
  const revealed = data.insights.filter(i => i.status === "aceito" && ["necessidade_oculta", "contradicao", "decisao", "restricao"].includes(i.type));
  const projects = attackOrder(approvedProjects(data));
  const invest = projects.reduce((sum, p) => sum + p.cost, 0);
  const focus = diagnostic ? dimensionFocus(data, diagnostic.dimensions) : {};
  const scored = (diagnostic?.dimensions ?? []).filter((d): d is typeof d & { score: number } => d.score !== null);
  const focusDims = [...scored].sort((a, b) => a.score - b.score);
  const weakest = focusDims.slice(0, 2).map(d => d.title);
  const review = reviewSummary(data);
  const lead = data.context.executiveSummary.split(/\n\s*\n/)[0]?.trim() ?? "";
  const rest = data.context.executiveSummary.split(/\n\s*\n/).slice(1).join("\n\n").trim();
  const goals = goalProgress(data);
  const steps = projects.flatMap(p => p.actions);
  const used: GuideKey[] = [];
  const use = (key: GuideKey) => { if (!used.includes(key)) used.push(key); return key; };

  let analysisStep = 0;
  const next = () => `Passo ${++analysisStep}`;
  const hasAnalysis = (allowed("swot") && data.swot.length > 0) || problems.length > 0 || (allowed("bcg") && data.offerings.length > 0) || (allowed("ansoff") && data.ansoff.length > 0) || rfm.segments.length > 0 || (allowed("conteudo") && data.content.length > 0);
  const chapters = [["visao", "Em 30 segundos"], ["partida", "1 · Ponto de partida"], ...(hasAnalysis ? [["analise", "2 · Análise"]] : []), ["decisao", `${hasAnalysis ? 3 : 2} · Decisão`], ["execucao", `${hasAnalysis ? 4 : 3} · Execução`]];

  return (
    <article className="mx-auto max-w-5xl overflow-hidden bg-white text-[#2a2622] print:max-w-none">
      <header className="bg-[#2a2622] px-8 py-12 text-[#faf8f5] sm:px-12 print:bg-white print:text-[#2a2622]">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#e8b9a3] print:text-[#a65e3f]">{PRODUCT2_NAME}{period ? ` · Plano ${PLAN_TIERS[period].label}` : ""}{data.context.startDate ? ` · ${fmtDate(data.context.startDate)} a ${fmtDate(planEndDate(data.context))}` : ""}</p>
        <h1 className="mt-4 font-serif text-5xl tracking-[-0.04em]">{companyDisplayName(companyName, data.context.displayName) ?? "Empresa"}</h1>
        {lead && <p className="mt-4 max-w-2xl text-lg leading-8 opacity-90">{lead}</p>}
        <p className="mt-3 text-sm opacity-70">{sector ? `${sector} · ` : ""}Horizonte de {data.context.horizonMonths} meses · emitido em {new Date().toLocaleDateString("pt-BR")}</p>
        <nav aria-label="Índice do relatório" className="mt-6 flex flex-wrap gap-2 print:hidden">
          {chapters.map(([id, label]) => <a key={id} href={`#${id}`} className="rounded-full border border-white/30 px-3.5 py-1.5 text-xs font-semibold text-[#faf8f5] no-underline hover:bg-white/10">{label}</a>)}
        </nav>
      </header>

      <div className="space-y-14 px-6 py-10 sm:px-12">
        {/* Em 30 segundos */}
        <section id="visao" className="scroll-mt-6 break-inside-avoid-page space-y-4">
          <h2 className="font-serif text-3xl tracking-[-0.02em]">O plano em 30 segundos</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-[#faf8f5] p-5"><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">Onde estamos</p><p className="mt-2 text-3xl font-semibold">{diagnostic?.overallScore ?? "—"}<span className="text-base font-normal text-[#6b625c]">/100</span></p><p className="mt-1 text-sm leading-6">{weakest.length ? `Mais frágil: ${weakest.join(" e ")}.` : "Nota do Diagnóstico 360º."}</p></div>
            <div className="rounded-2xl bg-[#faf8f5] p-5"><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">Aonde vamos</p><p className="mt-2 text-3xl font-semibold">{data.objectives.length} meta{data.objectives.length === 1 ? "" : "s"}</p><p className="mt-1 line-clamp-3 text-sm leading-6">{data.objectives.map(o => o.title).join(" · ") || "A definir."}</p></div>
            <div className="rounded-2xl bg-[#faf8f5] p-5"><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">Como chegamos</p><p className="mt-2 text-3xl font-semibold">{projects.length} projeto{projects.length === 1 ? "" : "s"}</p><p className="mt-1 text-sm leading-6">{steps.length} etapa{steps.length === 1 ? "" : "s"}{invest ? ` · ${formatBRL(invest)} de investimento` : " · sem custo além do tempo da equipe"}.</p></div>
          </div>
          {rest && <p className="whitespace-pre-line text-[15px] leading-7 text-[#4a433e]">{rest}</p>}
        </section>

        {/* 1. Ponto de partida */}
        <Chapter id="partida" n={1} title="Ponto de partida" lead="Onde a empresa está, o que a conversa revelou e aonde quer chegar.">
          {focusDims.length > 0 && (
            <Block guide={use("diagnostico")} title="Onde estamos e onde o plano atua" takeaway={<>Nota geral <strong>{diagnostic?.overallScore ?? "—"}/100</strong>. O plano concentra os projetos {Object.keys(focus).length ? `em ${focusDims.filter(d => (focus[d.id] ?? []).length).map(d => d.title).join(", ")}` : "nas áreas mais frágeis"}.</>}>
              <div className="space-y-2.5">
                {focusDims.map(dimension => { const here = focus[dimension.id] ?? []; return (
                  <div key={dimension.id} className="grid items-center gap-3 sm:grid-cols-[13rem_1fr_8rem]">
                    <span className={`text-sm ${here.length ? "font-semibold" : ""}`}>{dimension.title}</span>
                    <span className="relative h-3.5 rounded-full bg-[#f4efe9]"><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${dimension.score}%`, background: here.length ? "#a65e3f" : "#d9cfc6" }} /><span className="absolute -top-0.5 text-xs font-bold" style={{ left: `calc(${dimension.score}% + 8px)` }}>{dimension.score}</span></span>
                    {here.length ? <span className="justify-self-start rounded-full bg-[#f8eee8] px-2.5 py-0.5 text-xs font-bold text-[#86472f]">Projeto{here.length > 1 ? "s" : ""} {here.join(" e ")}</span> : <span className="text-xs text-[#6b625c]">fora do foco agora</span>}
                  </div>
                ); })}
              </div>
            </Block>
          )}

          {(review.started || revealed.length > 0 || data.context.consultantNotes) && (
            <Block guide={use("sessao")} title="O que a sessão de clareza mostrou">
              {review.started && (
                <div className="grid gap-3 sm:grid-cols-3">
                  {[["Leituras confirmadas", review.confirmed, review.findings], ["Recomendações já em prática", review.done, review.suggestions], ...(review.signals.total ? [["Sinais de avanço visíveis", review.signals.checked, review.signals.total] as const] : [])].map(([label, n, total]) => (
                    <div key={label as string} className="rounded-2xl bg-[#faf8f5] p-4"><p className="font-serif text-3xl">{n}<span className="text-base text-[#776e68]"> de {total}</span></p><p className="mt-1 text-xs font-semibold text-[#6b625c]">{label}</p><div className="mt-2 h-1.5 rounded-full bg-[#eadfd6]"><div className="h-full rounded-full bg-[#2F6B4F]" style={{ width: `${Number(total) ? (Number(n) / Number(total)) * 100 : 0}%` }} /></div></div>
                  ))}
                </div>
              )}
              {data.context.consultantNotes && <p className="whitespace-pre-line text-[15px] leading-7">{data.context.consultantNotes}</p>}
              {revealed.length > 0 && <ul className="grid gap-2.5 sm:grid-cols-2">{revealed.map(i => <li key={i.id} className="rounded-2xl border-l-4 border-[#a65e3f] bg-[#faf8f5] p-4 text-sm"><span className="text-[11px] font-bold uppercase tracking-wider text-[#a65e3f]">{INSIGHT_LABELS[i.type]}</span><p className="mt-1 leading-6">{i.text}</p>{i.evidence && <p className="mt-1 text-xs italic text-[#6b625c]">“{i.evidence}”</p>}</li>)}</ul>}
              {data.diagnosticReview.generalNote.trim() && <p className="whitespace-pre-line rounded-2xl bg-[#faf8f5] p-4 text-sm leading-6">{data.diagnosticReview.generalNote.trim()}</p>}
            </Block>
          )}

          {data.objectives.length > 0 && (
            <Block guide={use("objetivos")} title="Aonde queremos chegar">
              {(data.context.mission || data.context.vision) && <div className="grid gap-4 sm:grid-cols-2">{data.context.mission && <div className="rounded-2xl bg-[#faf8f5] p-4"><p className="text-[11px] font-bold uppercase tracking-wider text-[#a65e3f]">Missão</p><p className="mt-1 text-sm leading-6">{data.context.mission}</p></div>}{data.context.vision && <div className="rounded-2xl bg-[#faf8f5] p-4"><p className="text-[11px] font-bold uppercase tracking-wider text-[#a65e3f]">Visão</p><p className="mt-1 text-sm leading-6">{data.context.vision}</p></div>}</div>}
              <div className="grid gap-3 md:grid-cols-2">
                {data.objectives.map((objective, index) => {
                  const color = GOAL_COLORS[index % GOAL_COLORS.length];
                  const chartKpi = objective.kpis.find(k => kpiTrajectory(k, data));
                  return (
                    <div key={objective.id} className="break-inside-avoid rounded-2xl border border-[#2a2622]/10 p-4" style={{ borderTop: `4px solid ${color}` }}>
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color }}>Meta {index + 1}</p>
                      <p className="mt-1 font-semibold leading-snug">{objective.title}</p>
                      {objective.kpis.filter(k => k.name || k.target).map(k => (
                        <div key={k.id} className="mt-3 flex items-center gap-2 text-sm">
                          <span className="min-w-0 flex-1 truncate text-[#6b625c]">{k.name}</span>
                          <span className="rounded-lg bg-[#f1e8e1] px-2 py-0.5 font-semibold">{k.baseline || "—"}</span><span className="text-[#9b8f87]">→</span>
                          <span className="rounded-lg px-2 py-0.5 font-semibold text-white" style={{ background: color }}>{k.target || "—"}</span>
                          {k.deadline && <span className="text-xs text-[#776e68]">{shortDate(k.deadline)}</span>}
                        </div>
                      ))}
                      {chartKpi && <div className="mt-3"><TrajectoryChart kpi={chartKpi} data={data} /></div>}
                    </div>
                  );
                })}
              </div>
            </Block>
          )}
        </Chapter>

        {/* 2. Análise */}
        {hasAnalysis && (
          <Chapter id="analise" n={2} title="Análise" lead="As ferramentas na ordem em que foram usadas: cada uma responde uma pergunta e alimenta a próxima.">
            {allowed("swot") && data.swot.length > 0 && <SwotBlock data={data} step={next()} guide={use("swot")} />}
            {allowed("gut") && problems.length > 0 && (
              <Block step={next()} guide={use("gut")} takeaway={<>Resolver primeiro: <strong>{problems[0].title}</strong> (nota {problems[0].score} de 125). Ele segue para a análise de causas.</>}>
                <GutChart ranked={problems} open={null} onPick={() => undefined} />
              </Block>
            )}
            {allowed("ishikawa") && data.ishikawa.some(d => d.causes.length && problems.some(p => p.id === d.problemId)) && <IshikawaBlock data={data} problems={problems} step={next()} guide={use("ishikawa")} />}
            {allowed("bcg") && data.offerings.length > 0 && <PortfolioBlock data={data} step={next()} guide={use("bcg")} withGe={allowed("ge") && Boolean(use("ge"))} />}
            {allowed("ansoff") && data.ansoff.length > 0 && <AnsoffBlock data={data} step={next()} guide={use("ansoff")} />}
            {rfm.segments.length > 0 && <RfmBlock rfm={rfm} customers={data.rfmCustomers.length} step={next()} guide={use("rfm")} />}
            {allowed("conteudo") && data.content.length > 0 && <ContentBlock data={data} step={next()} guide={use("conteudo")} />}
          </Chapter>
        )}

        {/* 3. Decisão */}
        <Chapter id="decisao" n={hasAnalysis ? 3 : 2} title="Decisão" lead="Das ideias levantadas, o que entra no plano, em que ordem e com quanto.">
          {data.opportunities.length > 0 && <OpportunityBlock data={data} guide={use("oportunidades")} />}
          {projects.length > 0 ? <ProjectsBlock data={data} projects={projects} invest={invest} guide={use("iniciativas")} /> : <p className="text-sm text-[#6b625c]">Os projetos aparecem aqui quando forem aprovados.</p>}
        </Chapter>

        {/* 4. Execução */}
        <Chapter id="execucao" n={hasAnalysis ? 4 : 3} title="Execução" lead="Quem faz o quê e quando, com o calendário para levar à agenda.">
          {goals.length > 0 && projects.length > 0 && (
            <Block title="Andamento das metas" takeaway={<>{(["decidida", "em_execucao", "concluida"] as const).map(stage => `${goals.filter(g => g.stage === stage).length} ${GOAL_STAGES[stage].label.toLowerCase()}`).join(" · ")}{goals.some(g => g.stage === "a_decidir") ? ` · ${goals.filter(g => g.stage === "a_decidir").length} a decidir` : ""}.</>}>
              <GoalsRoadmap data={data} bare />
            </Block>
          )}
          {steps.length > 0 && <ActionsBlock data={data} projects={projects} guide={use("acao")} />}
          {steps.some(a => a.end || a.start) && (
            <Block guide={use("roadmap")} title="Calendário">
              <PlanCalendar data={data} planId={planId ?? "plano"} companyName={companyName} />
            </Block>
          )}
          {allowed("riscos") && data.risks.length > 0 && <RiskBlock data={data} guide={use("riscos")} />}
        </Chapter>

        {used.length > 0 && (
          <section className="break-inside-avoid-page rounded-2xl border border-[#2a2622]/10 p-6 text-sm leading-6">
            <p className="font-semibold">Métodos usados neste planejamento</p>
            <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {used.map(key => <div key={key}><dt className="font-semibold text-[#2a2622]">{TOOL_GUIDE[key].technical}</dt><dd className="text-[#6b625c]">{TOOL_GUIDE[key].name}</dd></div>)}
            </dl>
          </section>
        )}
        <section className="rounded-2xl bg-[#faf8f5] p-6 text-sm leading-6 text-[#6b625c]">
          <p className="font-semibold text-[#2a2622]">Como acompanhar e limitações</p>
          <p className="mt-2">Este plano foi construído a partir do Diagnóstico 360º, da sessão de clareza e das informações fornecidas pela empresa. Estimativas de mercado, receita e custo dependem da qualidade desses dados e devem ser confirmadas com orçamentos. Nenhuma etapa garante resultado: a eficácia depende da execução, do acompanhamento dos indicadores e das decisões de correção ao longo do caminho.</p>
          {(internal || PHASE3_VISIBLE_TO_CLIENT) && <p className="mt-2 print:hidden">Para manter o plano vivo (comparar planejado e realizado, registrar decisões e atualizar metas), o próximo passo recomendado é a Gestão Estratégica e Acompanhamento. <span className="text-[#a65e3f]">(Visível só para você enquanto a fase 3 não é liberada.)</span></p>}
        </section>
      </div>
    </article>
  );
}

/* Análise ---------------------------------------------------------------------------------- */

function SwotBlock({ data, step, guide }: { data: PlanData; step: string; guide: GuideKey }) {
  const meta: Record<SwotItem["quadrant"], { title: string; tone: Tone }> = { S: { title: "Forças", tone: "green" }, W: { title: "Fraquezas", tone: "amber" }, O: { title: "Oportunidades", tone: "blue" }, T: { title: "Ameaças", tone: "red" } };
  const weight = (q: SwotItem["quadrant"]) => data.swot.filter(i => i.quadrant === q).reduce((s, i) => s + i.weight, 0);
  const strategy = swotStrategy(weight("S"), weight("W"), weight("O"), weight("T"));
  const cell = (q: SwotItem["quadrant"]) => (
    <Quad tone={meta[q].tone} title={meta[q].title} count={data.swot.filter(i => i.quadrant === q).length}>
      <ul className="space-y-1.5">{data.swot.filter(i => i.quadrant === q).sort((a, b) => b.weight - a.weight).map(i => (
        <li key={i.id} className="flex items-start gap-2 text-sm leading-5"><span className="mt-1 flex shrink-0 gap-0.5">{[1, 2, 3].map(n => <span key={n} className="h-2.5 w-1.5 rounded-sm" style={{ background: n <= i.weight ? C[meta[q].tone].color : "rgba(42,38,34,.12)" }} />)}</span><span className={i.weight === 3 ? "font-semibold" : ""}>{i.text}</span></li>
      ))}</ul>
    </Quad>
  );
  return (
    <Block step={step} guide={guide} takeaway={<>Estratégia sugerida: <strong>{strategy.label}</strong>. {strategy.text}</>}>
      <Axis2x2 cols={["Ajuda", "Atrapalha"]} rows={["Interno", "Externo"]} cells={[cell("S"), cell("W"), cell("O"), cell("T")]} />
      <p className="text-xs text-[#6b625c]">Os tracinhos mostram o peso de cada item (1 a 3).</p>
    </Block>
  );
}

function IshikawaBlock({ data, problems, step, guide }: { data: PlanData; problems: ReturnType<typeof rankProblems>; step: string; guide: GuideKey }) {
  const diagrams = data.ishikawa.filter(d => d.causes.length).map(d => ({ d, problem: problems.find(p => p.id === d.problemId) })).filter(x => x.problem);
  const roots = diagrams.flatMap(x => x.d.causes.filter(c => c.isRoot).map(c => c.text));
  return (
    <Block step={step} guide={guide} takeaway={roots.length ? <>Causas-raiz a atacar: <strong>{roots.join(" · ")}</strong>.</> : undefined}>
      {diagrams.map(({ d, problem }) => {
        const bone = (category: (typeof ISHIKAWA_CATEGORIES)[number], top: boolean) => {
          const list = d.causes.filter(c => c.category === category.id);
          return (
            <div key={category.id} className={`flex ${top ? "flex-col" : "flex-col-reverse"}`}>
              <div className="flex-1 rounded-xl border border-[#2a2622]/10 bg-white p-2.5">
                <p className="text-xs font-bold">{category.label} <span className="text-[#9b8f87]">· {list.length}</span></p>
                <div className="mt-1.5 flex flex-wrap gap-1">{list.map(c => <span key={c.id} className={`rounded-lg px-2 py-1 text-[11px] leading-4 ${c.isRoot ? "bg-[#a65e3f] font-semibold text-white" : "bg-[#f3efeb]"}`}>{c.isRoot && "◎ "}{c.text}</span>)}</div>
              </div>
              <span className="mx-auto h-3 w-[3px] bg-[#2a2622]/70" />
            </div>
          );
        };
        return (
          <div key={d.problemId} className="grid items-center gap-3 rounded-2xl bg-[#faf8f5] p-4 md:grid-cols-[minmax(0,1fr)_11rem]">
            <div>
              <div className="grid gap-2 sm:grid-cols-3">{ISHIKAWA_CATEGORIES.slice(0, 3).map(c => bone(c, true))}</div>
              <div className="flex items-center"><span className="h-[4px] flex-1 rounded-full bg-[#2a2622]" /><span className="h-0 w-0 border-y-[8px] border-l-[12px] border-y-transparent border-l-[#2a2622]" /></div>
              <div className="grid gap-2 sm:grid-cols-3">{ISHIKAWA_CATEGORIES.slice(3).map(c => bone(c, false))}</div>
            </div>
            <div className="rounded-2xl p-4 text-white" style={{ background: C.red.color }}><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/75">Efeito</p><p className="mt-1 font-serif text-lg leading-snug">{problem!.title}</p></div>
          </div>
        );
      })}
      <p className="text-xs text-[#6b625c]">Em terracota (◎), as causas-raiz: é nelas que a empresa consegue agir.</p>
    </Block>
  );
}

const BCG_TONE: Record<BcgQuadrant, Tone> = { estrela: "accent", interrogacao: "blue", vaca: "green", abacaxi: "gray" };
const GE_TONE: Record<GeStrategy, Tone> = { investir: "green", seletividade: "amber", colher: "gray" };

function PortfolioBlock({ data, step, guide, withGe }: { data: PlanData; step: string; guide: GuideKey; withGe: boolean }) {
  const total = data.offerings.reduce((s, o) => s + o.revenue, 0);
  const items = data.offerings.map(o => ({ o, q: bcgQuadrant(o, data.bcgGrowthThreshold), ge: geEvaluation(o).strategy }));
  const share = (q: BcgQuadrant) => (total ? items.filter(i => i.q === q).reduce((s, i) => s + i.o.revenue, 0) / total : 0);
  const lead = (["estrela", "interrogacao", "vaca", "abacaxi"] as const).reduce((a, b) => (share(b) > share(a) ? b : a), "estrela" as BcgQuadrant);
  const cell = (q: BcgQuadrant) => (
    <Quad tone={BCG_TONE[q]} title={BCG_LABELS[q].label} sub={total ? `${pct(share(q))} da receita` : undefined}>
      <ul className="space-y-1.5">{items.filter(i => i.q === q).map(({ o, ge }) => (
        <li key={o.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm">
          <span className="min-w-0 truncate font-semibold">{o.name}</span>
          <span className="flex shrink-0 items-center gap-1.5">{total > 0 && <span className="text-xs text-[#6b625c]">{pct(o.revenue / total)}</span>}{withGe && ge && <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase" style={{ background: C[GE_TONE[ge]].bg, color: C[GE_TONE[ge]].color }}>{GE_LABELS[ge].label}</span>}</span>
        </li>
      ))}</ul>
      <p className="mt-2 text-xs leading-5 text-[#4a433e]">{BCG_LABELS[q].action}</p>
    </Quad>
  );
  return (
    <Block step={step} guide={guide} title={withGe ? "Produtos, serviços e onde investir" : undefined} takeaway={total ? <>{pct(share(lead))} da receita vem de <strong>{BCG_LABELS[lead].label.toLowerCase()}</strong>. {BCG_LABELS[lead].action}</> : undefined}>
      {total > 0 && <div className="flex h-4 overflow-hidden rounded-full">{(["estrela", "interrogacao", "vaca", "abacaxi"] as const).filter(q => share(q) > 0).map(q => <span key={q} className="border-r-2 border-white last:border-0" style={{ width: `${share(q) * 100}%`, background: C[BCG_TONE[q]].color }} />)}</div>}
      <Axis2x2 cols={["Líder no mercado", "Seguidor"]} rows={["Mercado cresce", "Mercado parado"]} cells={[cell("estrela"), cell("interrogacao"), cell("vaca"), cell("abacaxi")]} />
      {withGe && <p className="text-xs text-[#6b625c]">Selos: recomendação da matriz GE-McKinsey (investir, seletividade ou colher) para cada produto.</p>}
    </Block>
  );
}

const ANSOFF_TONE: Record<AnsoffStrategy, Tone> = { penetracao: "green", desenvolvimento_produto: "amber", desenvolvimento_mercado: "amber", diversificacao: "red" };

function AnsoffBlock({ data, step, guide }: { data: PlanData; step: string; guide: GuideKey }) {
  const cell = (product: "atual" | "novo", market: "atual" | "novo") => {
    const s = ansoffStrategy({ product, market });
    const moves = data.ansoff.filter(m => m.product === product && m.market === market);
    return (
      <Quad tone={ANSOFF_TONE[s]} title={ANSOFF_LABELS[s].label} sub={ANSOFF_LABELS[s].risk} count={moves.length}>
        <ul className="space-y-1.5">{moves.map(m => <li key={m.id} className="rounded-xl bg-white px-3 py-2 text-sm"><span className="font-semibold">{m.title}</span>{m.notes && <span className="block text-xs text-[#6b625c]">{m.notes}</span>}</li>)}</ul>
      </Quad>
    );
  };
  const safest = data.ansoff.filter(m => ansoffStrategy(m) === "penetracao");
  return (
    <Block step={step} guide={guide} takeaway={safest.length ? <>Comece pelo caminho de menor risco: <strong>{safest.map(m => m.title).join(", ")}</strong>.</> : <>Nenhum caminho de baixo risco: teste em pequena escala antes de investir.</>}>
      <Axis2x2 cols={["Produto atual", "Produto novo"]} rows={["Mercado novo", "Mercado atual"]} cells={[cell("atual", "novo"), cell("novo", "novo"), cell("atual", "atual"), cell("novo", "atual")]} />
    </Block>
  );
}

const RFM_TONE: Record<RfmSegmentId, Tone> = { campeoes: "green", leais: "green", potenciais: "blue", novos: "blue", nao_perder: "red", em_risco: "red", atencao: "amber", hibernando: "gray", perdidos: "gray" };

function RfmBlock({ rfm, customers, step, guide }: { rfm: ReturnType<typeof computeRfm>; customers: number; step: string; guide: GuideKey }) {
  const segments = [...rfm.segments].sort((a, b) => b.revenue - a.revenue);
  const top = segments[0];
  return (
    <Block step={step} guide={guide} takeaway={<>O grupo <strong>{top.label}</strong> reúne {pct(top.customerShare)} dos {customers} clientes e traz {pct(top.revenueShare)} da receita. Ação: {top.action}</>}>
      <div className="grid gap-2 md:grid-cols-2">
        {segments.map(s => (
          <div key={s.id} className="break-inside-avoid rounded-2xl border-l-4 bg-[#faf8f5] p-3.5" style={{ borderLeftColor: C[RFM_TONE[s.id]].color }}>
            <div className="flex items-baseline justify-between gap-2"><p className="font-semibold" style={{ color: C[RFM_TONE[s.id]].color }}>{s.label}</p><span className="text-xs text-[#776e68]">{s.count} cliente(s)</span></div>
            {([["clientes", s.customerShare, "#d9cfc7"], ["receita", s.revenueShare, C[RFM_TONE[s.id]].color]] as const).map(([label, v, color]) => <div key={label} className="mt-1 flex items-center gap-2 text-[11px]"><span className="h-2 flex-1 overflow-hidden rounded-full bg-white"><span className="block h-full rounded-full" style={{ width: `${Math.max(2, v * 100)}%`, background: color }} /></span><span className="w-20 text-right">{pct(v)} {label}</span></div>)}
            <p className="mt-1.5 text-xs leading-5 text-[#4a433e]">{s.action}</p>
          </div>
        ))}
      </div>
    </Block>
  );
}

function ContentBlock({ data, step, guide }: { data: PlanData; step: string; guide: GuideKey }) {
  const coverage = contentCoverage(data.content);
  const tone: Record<string, Tone> = { entreter: "blue", inspirar: "accent", educar: "green", convencer: "amber" };
  const cell = (id: string) => {
    const q = CONTENT_QUADRANTS.find(x => x.id === id)!;
    const items = data.content.filter(c => c.quadrant === id);
    return <Quad tone={tone[id]} title={q.label} count={items.length}><ul className="space-y-1">{items.map(c => <li key={c.id} className="rounded-xl bg-white px-3 py-1.5 text-sm"><span className="font-semibold">{c.title}</span><span className="block text-[11px] text-[#6b625c]">{[FUNNEL_STAGES.find(s => s.id === c.funnel)?.label, c.channel, c.frequency].filter(Boolean).join(" · ")}</span></li>)}</ul></Quad>;
  };
  const max = Math.max(1, ...FUNNEL_STAGES.map(s => coverage.byFunnel[s.id]));
  const gap = coverage.missingQuadrants.length ? `Falta conteúdo para ${coverage.missingQuadrants.join(", ").toLowerCase()}.` : coverage.missingStages.length ? `O funil está sem: ${coverage.missingStages.join(", ").toLowerCase()}.` : "Conteúdo equilibrado em todas as frentes e etapas do funil.";
  return (
    <Block step={step} guide={guide} takeaway={gap}>
      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Axis2x2 cols={["Atrai", "Converte"]} rows={["Emocional", "Racional"]} cells={[cell("entreter"), cell("inspirar"), cell("educar"), cell("convencer")]} />
        <div className="space-y-1.5"><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Funil</p>{FUNNEL_STAGES.map((s, i) => { const n = coverage.byFunnel[s.id]; return <div key={s.id} className="mx-auto flex items-center justify-between rounded-lg px-3 py-2 text-xs" style={{ width: `${100 - i * 12}%`, background: n ? `rgba(166,94,63,${0.2 + (n / max) * 0.6})` : "#f3efeb", color: n && n / max > 0.6 ? "#fff" : "#2a2622" }}><span className="font-semibold">{s.label}</span><span>{n || "vazio"}</span></div>; })}</div>
      </div>
    </Block>
  );
}

/* Decisão ---------------------------------------------------------------------------------- */

function OpportunityBlock({ data, guide }: { data: PlanData; guide: GuideKey }) {
  const promoted = new Set(data.initiatives.filter(i => i.origin.kind === "oportunidade").map(i => i.origin.refId));
  const tone: Record<OpportunityQuadrant, Tone> = { ganho_rapido: "green", grande_aposta: "accent", complementar: "blue", evitar: "gray" };
  const order: OpportunityQuadrant[] = ["ganho_rapido", "grande_aposta", "complementar", "evitar"];
  const ordered = order.flatMap(q => data.opportunities.filter(o => opportunityQuadrant(o) === q));
  const cell = (q: OpportunityQuadrant) => {
    const items = ordered.filter(o => opportunityQuadrant(o) === q);
    return (
      <Quad tone={tone[q]} title={OPPORTUNITY_QUADRANTS[q].label} count={items.length}>
        <ul className="space-y-1">{items.map(o => <li key={o.id} className="flex items-start gap-2 text-sm leading-5"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: C[tone[q]].color }}>{ordered.indexOf(o) + 1}</span><span>{o.title}{promoted.has(o.id) && <span className="ml-1.5 rounded-full bg-white px-1.5 text-[10px] font-bold uppercase text-[#2F6B4F]">virou projeto</span>}</span></li>)}</ul>
      </Quad>
    );
  };
  return (
    <Block guide={guide} takeaway={<>{promoted.size} de {data.opportunities.length} ideias viraram projeto. Ganhos rápidos primeiro; grandes apostas com recursos planejados.</>}>
      <Axis2x2 cols={["Pouco esforço", "Muito esforço"]} rows={["Muito resultado", "Pouco resultado"]} cells={[cell("ganho_rapido"), cell("grande_aposta"), cell("complementar"), cell("evitar")]} />
    </Block>
  );
}

function Meter({ value, color }: { value: number; color: string }) {
  return <span className="flex gap-0.5">{[1, 2, 3, 4, 5].map(i => <span key={i} className="h-2 w-2.5 rounded-sm" style={{ background: i <= value ? color : "#ece4dd" }} />)}</span>;
}

function ProjectsBlock({ data, projects, invest, guide }: { data: PlanData; projects: ProjectView[]; invest: number; guide: GuideKey }) {
  const [sort, setSort] = useState<"prioridade" | "inicio" | "investimento">("prioridade");
  const [open, setOpen] = useState<string | null>(null);
  const colorOf = (id: string) => PROJECT_COLORS[Math.max(0, projects.findIndex(p => p.id === id)) % PROJECT_COLORS.length];
  const goalIndex = (id: string) => data.objectives.findIndex(o => o.id === id);
  const sorted = sort === "prioridade" ? projects : [...projects].sort((a, b) => sort === "inicio" ? (a.start || "9999").localeCompare(b.start || "9999") : b.cost - a.cost);
  const maxPriority = Math.max(1, ...projects.map(p => p.priority));
  return (
    <Block guide={guide} takeaway={<>Comece por <strong>{projects[0].title}</strong>.{invest ? ` Investimento total previsto: ${formatBRL(invest)}.` : ""}</>}>
      {invest > 0 && (
        <div>
          <div className="flex h-6 overflow-hidden rounded-xl">{projects.filter(p => p.cost > 0).map(p => <span key={p.id} title={`${p.title}: ${formatBRL(p.cost)}`} className="border-r-2 border-white last:border-0" style={{ width: `${(p.cost / invest) * 100}%`, background: colorOf(p.id) }} />)}</div>
          <p className="mt-1 text-xs text-[#6b625c]">Quanto do investimento vai para cada projeto (passe o mouse sobre a barra).</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5 print:hidden">
        <span className="text-xs text-[#776e68]">Ordenar por</span>
        {(["prioridade", "inicio", "investimento"] as const).map(s => <button key={s} type="button" onClick={() => setSort(s)} className={`rounded-full px-3 py-1 text-xs font-semibold ${sort === s ? "bg-[#2a2622] text-white" : "bg-[#f3efeb] text-[#4a433e]"}`}>{s === "inicio" ? "início" : s}</button>)}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-[#2a2622]/10">
        <table className="w-full min-w-[720px] text-sm print:min-w-0 print:text-xs">
          <thead><tr className="bg-[#faf8f5] text-left text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]"><th className="w-10 px-3 py-2.5">#</th><th className="px-3 py-2.5">Projeto</th><th className="w-36 px-3 py-2.5">Prioridade</th><th className="w-36 px-3 py-2.5">Quando</th><th className="w-32 px-3 py-2.5">Etapas</th><th className="w-28 px-3 py-2.5 text-right">Investimento</th></tr></thead>
          <tbody>
            {sorted.map(p => {
              const rank = projects.indexOf(p) + 1;
              const done = p.actions.filter(a => a.status === "concluida").length;
              const gi = goalIndex(p.initiative.objectiveId);
              const isOpen = open === p.id;
              return [
                <tr key={p.id} onClick={() => setOpen(isOpen ? null : p.id)} className="cursor-pointer border-t border-[#2a2622]/8 align-top hover:bg-[#faf8f5]">
                  <td className="px-3 py-3"><span className="flex h-7 w-7 items-center justify-center rounded-full font-serif text-sm text-white" style={{ background: colorOf(p.id) }}>{rank}</span></td>
                  <td className="px-3 py-3"><p className="font-semibold leading-snug">{p.title} <ChevronDown className={`inline h-3.5 w-3.5 text-[#9b8f87] transition print:hidden ${isOpen ? "rotate-180" : ""}`} /></p>{gi >= 0 && <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `${GOAL_COLORS[gi % GOAL_COLORS.length]}1f`, color: GOAL_COLORS[gi % GOAL_COLORS.length] }}>Meta {gi + 1} · {data.objectives[gi].title}</span>}{p.initiative.execution !== "interna" && <span className="ml-1 inline-block rounded-full bg-[#eef2f6] px-2 py-0.5 text-[11px] font-semibold text-[#4f6a86]">{executionLabel(p.initiative)}</span>}</td>
                  <td className="px-3 py-3"><span className="flex items-center gap-2"><span className="h-2 flex-1 overflow-hidden rounded-full bg-[#f1e8e1]"><span className="block h-full rounded-full bg-[#a65e3f]" style={{ width: `${(p.priority / maxPriority) * 100}%` }} /></span><span className="font-mono text-xs font-bold">{p.priority}</span></span><span className="mt-1.5 flex flex-col gap-0.5 text-[10px] text-[#776e68]"><span className="flex items-center justify-between">impacto <Meter value={p.initiative.impact} color="#a65e3f" /></span><span className="flex items-center justify-between">urgência <Meter value={p.initiative.urgency} color="#a65e3f" /></span><span className="flex items-center justify-between">facilidade <Meter value={6 - p.initiative.effort} color="#a65e3f" /></span></span></td>
                  <td className="px-3 py-3 text-xs">{p.start ? `${shortDate(p.start)} → ${shortDate(p.end)}` : "—"}{p.owner && <span className="mt-1 block text-[#6b625c]">{p.owner}</span>}</td>
                  <td className="px-3 py-3"><span className="flex items-center gap-2 text-xs"><span className="h-2 flex-1 overflow-hidden rounded-full bg-[#f1e8e1]"><span className="block h-full rounded-full bg-[#2F6B4F]" style={{ width: `${p.actions.length ? (done / p.actions.length) * 100 : 0}%` }} /></span>{done}/{p.actions.length}</span></td>
                  <td className="px-3 py-3 text-right tabular-nums">{p.cost ? formatBRL(p.cost) : <span className="text-[#9b8f87]">só tempo</span>}</td>
                </tr>,
                isOpen && (
                  <tr key={`${p.id}-x`} className="bg-[#faf8f5]/70"><td /><td colSpan={5} className="px-3 pb-4">
                    {p.initiative.description && <p className="mb-2 text-sm leading-6 text-[#4a433e]">{p.initiative.description}</p>}
                    <ol className="space-y-1">{p.actions.map(a => <li key={a.id} className="flex items-center gap-2 text-sm"><span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: STEP_STATUS[a.status].bg, color: STEP_STATUS[a.status].color }}>{STEP_STATUS[a.status].label}</span>{a.what}<span className="text-xs text-[#776e68]">{[a.who, a.end && `até ${shortDate(a.end)}`].filter(Boolean).join(" · ")}</span></li>)}</ol>
                  </td></tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>
    </Block>
  );
}

/* Execução --------------------------------------------------------------------------------- */

function ActionsBlock({ data, projects, guide }: { data: PlanData; projects: ProjectView[]; guide: GuideKey }) {
  const today = todayIso();
  const [filter, setFilter] = useState<"todas" | Action["status"]>("todas");
  const [projectId, setProjectId] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const colorOf = (id: string) => PROJECT_COLORS[Math.max(0, projects.findIndex(p => p.id === id)) % PROJECT_COLORS.length];
  const rows = projects.filter(p => !projectId || p.id === projectId).flatMap(p => p.actions.map(a => ({ a, p }))).filter(({ a }) => filter === "todas" || a.status === filter);
  const count = (f: "todas" | Action["status"]) => projects.flatMap(p => p.actions).filter(a => f === "todas" || a.status === f).length;
  return (
    <Block guide={guide}>
      <div className="flex flex-wrap items-center gap-1.5 print:hidden">
        {(["todas", "nao_iniciada", "em_andamento", "concluida", "bloqueada"] as const).map(f => count(f) > 0 || f === "todas" ? <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-xs font-semibold ${filter === f ? "bg-[#2a2622] text-white" : "bg-[#f3efeb] text-[#4a433e]"}`}>{f !== "todas" && <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: STEP_STATUS[f].color }} />}{f === "todas" ? "Todas" : STEP_STATUS[f].label} · {count(f)}</button> : null)}
        <select value={projectId} onChange={e => setProjectId(e.target.value)} aria-label="Projeto" className="ml-auto rounded-full border border-[#2a2622]/12 bg-white px-3 py-1 text-xs font-semibold"><option value="">Todos os projetos</option>{projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-[#2a2622]/10">
        <table className="w-full min-w-[720px] text-sm print:min-w-0 print:text-xs">
          <thead><tr className="bg-[#faf8f5] text-left text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]"><th className="w-32 px-3 py-2.5">Situação</th><th className="px-3 py-2.5">O quê</th><th className="w-32 px-3 py-2.5">Quem</th><th className="w-36 px-3 py-2.5">Quando</th><th className="w-28 px-3 py-2.5 text-right">Quanto</th></tr></thead>
          <tbody>
            {rows.map(({ a, p }) => {
              const late = a.status !== "concluida" && a.end && a.end < today;
              const st = late && a.status !== "bloqueada" ? { label: "Atrasada", color: "#B3443A", bg: "#FBEDEB" } : STEP_STATUS[a.status];
              const isOpen = open === a.id;
              const details = [["Por quê", a.why], ["Como", a.how], ["Onde", a.where], ["Recursos", a.resources]].filter(([, v]) => v);
              return [
                <tr key={a.id} onClick={() => details.length && setOpen(isOpen ? null : a.id)} className={`border-t border-[#2a2622]/8 align-top ${details.length ? "cursor-pointer hover:bg-[#faf8f5]" : ""}`}>
                  <td className="px-3 py-2.5"><span className="rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: st.bg, color: st.color }}>{st.label}</span></td>
                  <td className="px-3 py-2.5"><span className="flex items-start gap-2"><span className="mt-1 h-4 w-1 shrink-0 rounded-full" style={{ background: colorOf(p.id) }} /><span><span className={`font-medium ${a.status === "concluida" ? "text-[#776e68] line-through decoration-[#2F6B4F]/50" : ""}`}>{a.what}</span>{details.length > 0 && <ChevronDown className={`ml-1 inline h-3.5 w-3.5 text-[#9b8f87] transition print:hidden ${isOpen ? "rotate-180" : ""}`} />}<span className="block text-[11px] text-[#776e68]">{p.title}</span></span></span></td>
                  <td className="px-3 py-2.5">{a.who || "—"}</td>
                  <td className="px-3 py-2.5 text-xs">{a.start ? `${shortDate(a.start)} → ${shortDate(a.end || a.start)}` : "—"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{a.howMuch ? formatBRL(a.howMuch) : "—"}</td>
                </tr>,
                isOpen && <tr key={`${a.id}-x`} className="bg-[#faf8f5]/70"><td /><td colSpan={4} className="px-3 pb-3"><dl className="grid gap-2 text-sm sm:grid-cols-2">{details.map(([k, v]) => <div key={k}><dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">{k}</dt><dd className="leading-6">{v}</dd></div>)}</dl></td></tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[#6b625c] print:hidden">Clique numa linha para ver por quê, como e onde.</p>
    </Block>
  );
}

function RiskBlock({ data, guide }: { data: PlanData; guide: GuideKey }) {
  const risks = [...data.risks].sort((a, b) => riskLevel(b).value - riskLevel(a).value);
  const number = new Map(risks.map((r, i) => [r.id, i + 1]));
  const cellTone = (p: number, i: number): Tone => (p * i >= 6 ? "red" : p * i >= 3 ? "amber" : "green");
  const high = risks.filter(r => riskLevel(r).level === "alto");
  return (
    <Block guide={guide} takeaway={high.length ? <>{high.length} risco(s) alto(s): <strong>{high.map(r => r.text).join(" · ")}</strong>. {high.every(r => r.mitigation.trim() && r.owner.trim()) ? "Cada um já tem prevenção e responsável." : "Defina prevenção e responsável para cada um antes de começar."}</> : <>Nenhum risco alto. Acompanhe os médios a cada mês.</>}>
      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div>
          <div className="grid grid-cols-[1.5rem_repeat(3,minmax(0,1fr))] gap-1.5">
            {[3, 2, 1].map(p => (
              <div key={p} className="contents">
                <span className="flex items-center justify-center text-[10px] font-bold uppercase text-[#776e68]">{["", "B", "M", "A"][p]}</span>
                {[1, 2, 3].map(i => <div key={i} className="flex min-h-[4.25rem] flex-wrap content-center items-center justify-center gap-1 rounded-xl p-1.5" style={{ background: C[cellTone(p, i)].bg }}>{risks.filter(r => r.probability === p && r.impact === i).map(r => <span key={r.id} title={r.text} className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: C[cellTone(p, i)].color }}>{number.get(r.id)}</span>)}</div>)}
              </div>
            ))}
            <span />{["baixo", "médio", "alto"].map(l => <span key={l} className="text-center text-[10px] font-bold uppercase text-[#776e68]">{l}</span>)}
          </div>
          <div className="ml-6 mt-1 flex justify-between text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]"><span>↑ Chance</span><span>Impacto →</span></div>
        </div>
        <ol className="space-y-2">
          {risks.map(r => { const tone = cellTone(r.probability, r.impact); return (
            <li key={r.id} className="flex items-start gap-3 rounded-xl bg-[#faf8f5] p-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: C[tone].color }}>{number.get(r.id)}</span><span className="text-sm"><span className="font-semibold">{r.text}</span><span className="block text-xs leading-5 text-[#6b625c]">{r.mitigation ? `Prevenção: ${r.mitigation}` : "Prevenção a definir"}{r.owner ? ` · ${r.owner}` : ""}</span></span></li>
          ); })}
        </ol>
      </div>
    </Block>
  );
}
