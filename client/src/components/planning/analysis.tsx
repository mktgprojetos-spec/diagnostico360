import {
  ANSOFF_LABELS, BCG_LABELS, CONTENT_QUADRANTS, FUNNEL_STAGES, GE_ATTRACTIVENESS_FACTORS, GE_LABELS, GE_STRENGTH_FACTORS, ISHIKAWA_CATEGORIES, RFM_SEGMENTS,
  ansoffStrategy, bcgQuadrant, computeRfm, contentCoverage, formatBRL, geEvaluation, gutScore, newId, parseRfmCsv, rankProblems,
  type AnsoffMove, type BcgQuadrant, type Cause, type ContentItem, type GeStrategy, type Offering, type PlanData, type SwotItem,
} from "@shared/planning";
import { AlertTriangle, ArrowRight, Check, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { AddButton, AreaField, DeleteButton, Empty, GhostButton, Label, NumberField, OriginBadge, Pill, ScorePicker, Section, SelectField, TextField, patchItem, removeItem, type TabProps } from "./ui";

/* SWOT / FOFA ------------------------------------------------------- */

const SWOT_QUADRANTS: Array<{ id: SwotItem["quadrant"]; title: string; subtitle: string; tone: string }> = [
  { id: "S", title: "Forças", subtitle: "Interno · ajuda", tone: "border-emerald-200 bg-emerald-50/40" },
  { id: "W", title: "Fraquezas", subtitle: "Interno · atrapalha", tone: "border-amber-200 bg-amber-50/40" },
  { id: "O", title: "Oportunidades", subtitle: "Externo · ajuda", tone: "border-sky-200 bg-sky-50/40" },
  { id: "T", title: "Ameaças", subtitle: "Externo · atrapalha", tone: "border-red-200 bg-red-50/40" },
];

export function SwotTab({ data, update, readOnly }: TabProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const add = (quadrant: SwotItem["quadrant"]) => {
    const text = (drafts[quadrant] ?? "").trim();
    if (!text) return;
    update(d => ({ ...d, swot: [...d.swot, { id: newId(), quadrant, text, weight: 2, origin: { kind: "manual" } }] }));
    setDrafts(prev => ({ ...prev, [quadrant]: "" }));
  };
  const toProblem = (item: SwotItem) => update(d => ({ ...d, problems: [...d.problems, { id: newId(), title: item.text.slice(0, 120), description: "", g: item.weight + 2, u: 3, t: 3, validated: false, origin: { kind: "swot", refId: item.id, label: "Fraqueza" } }] }));
  return (
    <Section eyebrow="Análise" title="Matriz SWOT / FOFA" description="Forças e fraquezas vieram das notas do diagnóstico; complete com o que a sessão de clareza revelou. Peso 3 = muito relevante. Oportunidades alimentam o mapa de oportunidades e fraquezas podem virar problemas na GUT.">
      <div className="grid gap-4 md:grid-cols-2">
        {SWOT_QUADRANTS.map(quadrant => {
          const items = data.swot.filter(item => item.quadrant === quadrant.id).sort((a, b) => b.weight - a.weight);
          return (
            <div key={quadrant.id} className={`rounded-2xl border p-4 ${quadrant.tone}`}>
              <div className="flex items-baseline justify-between"><h3 className="font-serif text-xl">{quadrant.title}</h3><span className="text-[11px] uppercase tracking-wider text-[#776e68]">{quadrant.subtitle}</span></div>
              <ul className="mt-3 space-y-2">
                {items.map(item => (
                  <li key={item.id} className="rounded-xl bg-white p-3 shadow-[0_1px_0_rgba(42,38,34,0.06)]">
                    <AreaField value={item.text} onChange={text => update(patchItem("swot", item.id, { text }))} readOnly={readOnly} rows={2} />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2"><span className="text-[11px] text-[#776e68]">Peso</span><ScorePicker max={3} value={item.weight} onChange={weight => update(patchItem("swot", item.id, { weight }))} readOnly={readOnly} /></div>
                      <div className="flex items-center gap-1"><OriginBadge origin={item.origin} />
                        {!readOnly && quadrant.id === "W" && !data.problems.some(p => p.origin.refId === item.id) && <GhostButton onClick={() => toProblem(item)} title="Levar para a Matriz GUT">GUT <ArrowRight className="h-3 w-3" /></GhostButton>}
                        <DeleteButton readOnly={readOnly} onClick={() => update(removeItem("swot", item.id))} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {!readOnly && (
                <form className="mt-3 flex gap-2" onSubmit={event => { event.preventDefault(); add(quadrant.id); }}>
                  <TextField value={drafts[quadrant.id] ?? ""} onChange={value => setDrafts(prev => ({ ...prev, [quadrant.id]: value }))} placeholder={`Nova ${quadrant.title.toLowerCase().slice(0, -1)}…`} />
                  <button type="submit" className="rounded-xl bg-[#2a2622] px-3 text-xs font-semibold text-white">Adicionar</button>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/* GUT --------------------------------------------------------------- */

const G_LABELS = ["Sem gravidade", "Pouco grave", "Grave", "Muito grave", "Extremamente grave"];
const U_LABELS = ["Pode esperar", "Pouco urgente", "Urgente, merece atenção breve", "Muito urgente", "Ação imediata"];
const T_LABELS = ["Não vai piorar", "Piora a longo prazo", "Piora a médio prazo", "Piora a curto prazo", "Piora rapidamente"];

export function GutTab({ data, update, readOnly }: TabProps) {
  const ranked = rankProblems(data.problems);
  return (
    <Section eyebrow="Priorização de problemas" title="Matriz GUT" description="Gravidade × Urgência × Tendência (1 a 5). Os problemas iniciais vieram das prioridades do diagnóstico, com gravidade calculada pela nota; urgência e tendência precisam ser validadas na sessão. O mais crítico segue para o Diagrama de Ishikawa."
      actions={!readOnly && <AddButton onClick={() => update(d => ({ ...d, problems: [...d.problems, { id: newId(), title: "Novo problema", description: "", g: 3, u: 3, t: 3, validated: true, origin: { kind: "manual" } }] }))}>Problema</AddButton>}>
      {!ranked.length ? <Empty>Nenhum problema registrado.</Empty> : (
        <div className="space-y-3">
          {ranked.map((problem, index) => (
            <div key={problem.id} className={`grid gap-4 rounded-2xl border p-4 lg:grid-cols-[2.2rem_1fr_auto] ${index === 0 ? "border-[#a65e3f]/40 bg-[#f8eee8]" : "border-[#2a2622]/10"}`}>
              <span className="font-serif text-2xl text-[#a65e3f]">{index + 1}º</span>
              <div className="space-y-2">
                <TextField value={problem.title} onChange={title => update(patchItem("problems", problem.id, { title }))} readOnly={readOnly} className="font-semibold" />
                <AreaField value={problem.description} onChange={description => update(patchItem("problems", problem.id, { description }))} readOnly={readOnly} rows={2} placeholder="Como o problema aparece no dia a dia" />
                <div className="flex flex-wrap items-center gap-2"><OriginBadge origin={problem.origin} />
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#6b625c]"><input type="checkbox" checked={problem.validated} disabled={readOnly} onChange={event => update(patchItem("problems", problem.id, { validated: event.target.checked }))} /> Validado com o cliente</label>
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-4 lg:flex-col lg:items-end">
                <div><Label>Gravidade</Label><ScorePicker value={problem.g} labels={G_LABELS} onChange={g => update(patchItem("problems", problem.id, { g }))} readOnly={readOnly} /></div>
                <div><Label>Urgência</Label><ScorePicker value={problem.u} labels={U_LABELS} onChange={u => update(patchItem("problems", problem.id, { u }))} readOnly={readOnly} /></div>
                <div><Label>Tendência</Label><ScorePicker value={problem.t} labels={T_LABELS} onChange={t => update(patchItem("problems", problem.id, { t }))} readOnly={readOnly} /></div>
                <div className="flex items-center gap-2"><span className="rounded-xl bg-[#2a2622] px-3 py-1.5 font-mono text-sm font-semibold text-white" title="G × U × T">{gutScore(problem)}</span><DeleteButton readOnly={readOnly} onClick={() => update(d => ({ ...removeItem("problems", problem.id)(d), ishikawa: d.ishikawa.filter(i => i.problemId !== problem.id) }))} /></div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/* Ishikawa ---------------------------------------------------------- */

export function IshikawaTab({ data, update, readOnly }: TabProps) {
  const ranked = rankProblems(data.problems);
  const [selected, setSelected] = useState<string>(ranked[0]?.id ?? "");
  const problemId = ranked.some(p => p.id === selected) ? selected : ranked[0]?.id ?? "";
  const problem = ranked.find(p => p.id === problemId);
  const diagram = data.ishikawa.find(d => d.problemId === problemId);
  const causes = diagram?.causes ?? [];
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const setCauses = (fn: (list: Cause[]) => Cause[]) => update(d => {
    const exists = d.ishikawa.some(i => i.problemId === problemId);
    const ishikawa = exists ? d.ishikawa.map(i => i.problemId === problemId ? { ...i, causes: fn(i.causes) } : i) : [...d.ishikawa, { problemId, causes: fn([]) }];
    return { ...d, ishikawa };
  });
  const addCause = (category: Cause["category"]) => {
    const text = (drafts[category] ?? "").trim();
    if (!text) return;
    setCauses(list => [...list, { id: newId(), category, text, isRoot: false }]);
    setDrafts(prev => ({ ...prev, [category]: "" }));
  };

  if (!problem) return <Section eyebrow="Causa e efeito" title="Diagrama de Ishikawa"><Empty>Cadastre problemas na Matriz GUT para analisar as causas.</Empty></Section>;
  const top = ISHIKAWA_CATEGORIES.slice(0, 3);
  const bottom = ISHIKAWA_CATEGORIES.slice(3);
  const column = (category: (typeof ISHIKAWA_CATEGORIES)[number]) => (
    <div key={category.id} className="rounded-2xl border border-[#2a2622]/10 bg-white p-3">
      <p className="text-sm font-semibold">{category.label}</p>
      <p className="text-[11px] text-[#776e68]">{category.hint}</p>
      <ul className="mt-2 space-y-1.5">
        {causes.filter(c => c.category === category.id).map(cause => (
          <li key={cause.id} className={`flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm ${cause.isRoot ? "bg-[#f8eee8] font-semibold text-[#86472f]" : "bg-[#faf8f5]"}`}>
            <button type="button" disabled={readOnly} onClick={() => setCauses(list => list.map(c => c.id === cause.id ? { ...c, isRoot: !c.isRoot } : c))} title="Marcar como causa-raiz"
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${cause.isRoot ? "border-[#a65e3f] bg-[#a65e3f] text-white" : "border-[#2a2622]/25 bg-white"}`}>{cause.isRoot && <Check className="h-3 w-3" />}</button>
            <span className="flex-1 leading-5">{cause.text}</span>
            <DeleteButton readOnly={readOnly} onClick={() => setCauses(list => list.filter(c => c.id !== cause.id))} />
          </li>
        ))}
      </ul>
      {!readOnly && <form className="mt-2" onSubmit={event => { event.preventDefault(); addCause(category.id); }}><TextField value={drafts[category.id] ?? ""} onChange={value => setDrafts(prev => ({ ...prev, [category.id]: value }))} placeholder="Nova causa + Enter" className="text-xs" /></form>}
    </div>
  );
  const roots = causes.filter(c => c.isRoot).length;
  return (
    <Section eyebrow="Causa e efeito" title="Diagrama de Ishikawa" description="Distribua as causas nos 6M e marque as causas-raiz (pergunte “por quê?” até chegar a algo sobre o qual a empresa pode agir). Causas-raiz aparecem como sugestão no mapa de oportunidades."
      actions={<SelectField value={problemId} onChange={setSelected} options={ranked.map((p, i) => ({ value: p.id, label: `${i + 1}º · ${p.title} (GUT ${p.score})` }))} className="max-w-xs" />}>
      <div className="grid gap-3 md:grid-cols-3">{top.map(column)}</div>
      <div className="my-3 flex items-center gap-3" aria-hidden>
        <div className="h-[3px] flex-1 rounded-full bg-[#2a2622]" />
        <div className="max-w-sm rounded-2xl bg-[#2a2622] px-4 py-3 text-sm font-semibold text-white" aria-hidden={false}>Efeito: {problem.title}</div>
      </div>
      <div className="grid gap-3 md:grid-cols-3">{bottom.map(column)}</div>
      <p className="mt-4 text-xs text-[#776e68]">{causes.length} causa(s) registradas · {roots} causa(s)-raiz marcada(s).</p>
    </Section>
  );
}

/* Portfólio: BCG + GE-McKinsey ------------------------------------- */

function newOffering(): Offering {
  return { id: newId(), name: "Novo produto/serviço", revenue: 0, marketGrowth: 0, relativeShare: 1, attractiveness: {}, strength: {}, notes: "" };
}

export function OfferingsEditor({ data, update, readOnly }: TabProps) {
  return (
    <Section eyebrow="Portfólio" title="Produtos e serviços" description="Cadastro único que alimenta a BCG e a GE-McKinsey. Use estimativas da sessão e registre a fonte nas observações. Participação relativa = sua participação ÷ a do maior concorrente (1,0 = empate)."
      actions={!readOnly && <AddButton onClick={() => update(d => ({ ...d, offerings: [...d.offerings, newOffering()] }))}>Produto/serviço</AddButton>}>
      {!data.offerings.length ? <Empty>Cadastre as linhas de produto ou serviço que a sessão revelou.</Empty> : (
        <div className="space-y-3">
          {data.offerings.map(offering => (
            <div key={offering.id} className="grid gap-3 rounded-2xl border border-[#2a2622]/10 p-4 md:grid-cols-[1.4fr_repeat(3,minmax(0,1fr))_auto]">
              <div><Label>Nome</Label><TextField value={offering.name} onChange={name => update(patchItem("offerings", offering.id, { name }))} readOnly={readOnly} /></div>
              <div><Label>Receita anual (R$)</Label><NumberField value={offering.revenue} min={0} onChange={revenue => update(patchItem("offerings", offering.id, { revenue }))} readOnly={readOnly} /></div>
              <div><Label>Crescimento do mercado (% a.a.)</Label><NumberField value={offering.marketGrowth} onChange={marketGrowth => update(patchItem("offerings", offering.id, { marketGrowth }))} readOnly={readOnly} /></div>
              <div><Label>Participação relativa</Label><NumberField value={offering.relativeShare} min={0} step="0.1" onChange={relativeShare => update(patchItem("offerings", offering.id, { relativeShare }))} readOnly={readOnly} /></div>
              <div className="flex items-end"><DeleteButton readOnly={readOnly} onClick={() => update(removeItem("offerings", offering.id))} /></div>
              <div className="md:col-span-5"><AreaField value={offering.notes} onChange={notes => update(patchItem("offerings", offering.id, { notes }))} readOnly={readOnly} rows={1} placeholder="Observações e fonte das estimativas" /></div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

const BCG_TONE: Record<BcgQuadrant, string> = { estrela: "#a65e3f", vaca: "#2a2622", interrogacao: "#c48a6c", abacaxi: "#9b8f87" };

export function BcgTab(props: TabProps) {
  const { data, update, readOnly } = props;
  const w = 640, h = 380, pad = { l: 56, r: 20, t: 20, b: 44 };
  const maxGrowth = Math.max(30, ...data.offerings.map(o => o.marketGrowth + 5));
  const minGrowth = Math.min(-5, ...data.offerings.map(o => o.marketGrowth - 5));
  const x = (share: number) => { const v = Math.log10(Math.min(10, Math.max(0.1, share || 0.1))); return pad.l + ((1 - v) / 2) * (w - pad.l - pad.r); }; // alta participação à esquerda
  const y = (growth: number) => pad.t + ((maxGrowth - growth) / (maxGrowth - minGrowth)) * (h - pad.t - pad.b);
  const maxRevenue = Math.max(1, ...data.offerings.map(o => o.revenue));
  const r = (revenue: number) => 10 + Math.sqrt(revenue / maxRevenue) * 26;
  const threshold = data.bcgGrowthThreshold;
  return (
    <div className="space-y-5">
      <OfferingsEditor {...props} />
      <Section eyebrow="Portfólio" title="Matriz BCG" description={<>Crescimento do mercado × participação relativa (escala logarítmica, liderança à esquerda). Tamanho da bolha = receita. Limite de crescimento alto:{" "}
        <input type="number" value={threshold} disabled={readOnly} onChange={e => update(d => ({ ...d, bcgGrowthThreshold: Number(e.target.value) || 0 }))} className="mx-1 w-16 rounded-lg border border-[#2a2622]/15 px-2 py-0.5 text-sm" />% a.a.</>}>
        {!data.offerings.length ? <Empty>Cadastre produtos e serviços acima.</Empty> : (
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Matriz BCG">
              <rect x={pad.l} y={pad.t} width={w - pad.l - pad.r} height={h - pad.t - pad.b} fill="#faf8f5" />
              <line x1={x(1)} x2={x(1)} y1={pad.t} y2={h - pad.b} stroke="#2a2622" strokeOpacity={0.25} strokeDasharray="4 4" />
              <line x1={pad.l} x2={w - pad.r} y1={y(threshold)} y2={y(threshold)} stroke="#2a2622" strokeOpacity={0.25} strokeDasharray="4 4" />
              {([["Estrela", pad.l + 8, pad.t + 16], ["Interrogação", w - pad.r - 8, pad.t + 16], ["Vaca leiteira", pad.l + 8, h - pad.b - 8], ["Abacaxi", w - pad.r - 8, h - pad.b - 8]] as const).map(([label, lx, ly], i) => (
                <text key={label} x={lx} y={ly} textAnchor={i % 2 ? "end" : "start"} fontSize={11} fontWeight={700} fill="#776e68" letterSpacing={1.2}>{label.toUpperCase()}</text>
              ))}
              {[0.1, 0.3, 1, 3, 10].map(tick => <text key={tick} x={x(tick)} y={h - pad.b + 16} textAnchor="middle" fontSize={11} fill="#776e68">{String(tick).replace(".", ",")}×</text>)}
              <text x={(pad.l + w - pad.r) / 2} y={h - 6} textAnchor="middle" fontSize={11} fill="#776e68">Participação relativa</text>
              {[minGrowth, threshold, maxGrowth].map(tick => <text key={tick} x={pad.l - 8} y={y(tick) + 4} textAnchor="end" fontSize={11} fill="#776e68">{Math.round(tick)}%</text>)}
              <text transform={`translate(14 ${(pad.t + h - pad.b) / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fill="#776e68">Crescimento do mercado</text>
              {[...data.offerings].sort((a, b) => b.revenue - a.revenue).map(offering => {
                const q = bcgQuadrant(offering, threshold);
                return (
                  <g key={offering.id}>
                    <title>{`${offering.name} — ${BCG_LABELS[q].label}\nCrescimento ${offering.marketGrowth}% · participação ${offering.relativeShare}× · receita ${formatBRL(offering.revenue)}`}</title>
                    <circle cx={x(offering.relativeShare)} cy={y(offering.marketGrowth)} r={r(offering.revenue)} fill={BCG_TONE[q]} fillOpacity={0.85} stroke="#fff" strokeWidth={2} />
                    <text x={x(offering.relativeShare)} y={y(offering.marketGrowth) - r(offering.revenue) - 5} textAnchor="middle" fontSize={11} fontWeight={600} fill="#2a2622">{offering.name.length > 30 ? `${offering.name.slice(0, 29)}…` : offering.name}</text>
                  </g>
                );
              })}
            </svg>
            <ul className="space-y-2">
              {data.offerings.map(offering => { const q = bcgQuadrant(offering, threshold); return (
                <li key={offering.id} className="rounded-xl border border-[#2a2622]/10 p-3"><div className="flex items-center justify-between gap-2"><span className="font-semibold">{offering.name}</span><Pill tone={q === "estrela" ? "accent" : "neutral"}>{BCG_LABELS[q].label}</Pill></div><p className="mt-1 text-xs leading-5 text-[#776e68]">{BCG_LABELS[q].action}</p></li>
              ); })}
            </ul>
          </div>
        )}
      </Section>
    </div>
  );
}

const GE_CELL: Record<GeStrategy, string> = { investir: "bg-[#a65e3f] text-white", seletividade: "bg-[#eadfd6] text-[#2a2622]", colher: "bg-[#faf8f5] text-[#6b625c]" };

export function GeTab(props: TabProps) {
  const { data, update, readOnly } = props;
  const bands = ["alta", "media", "baixa"] as const;
  const bandLabel = { alta: "Alta", media: "Média", baixa: "Baixa" };
  const evaluations = data.offerings.map(offering => ({ offering, ge: geEvaluation(offering) }));
  const strategyFor = (a: string, s: string): GeStrategy => { const p = { baixa: 0, media: 1, alta: 2 } as Record<string, number>; const t = p[a] + p[s]; return t >= 3 ? "investir" : t === 2 ? "seletividade" : "colher"; };
  const setFactor = (offeringId: string, axis: "attractiveness" | "strength", factor: string, value: number) => update(d => ({ ...d, offerings: d.offerings.map(o => o.id === offeringId ? { ...o, [axis]: { ...o[axis], [factor]: value } } : o) }));
  return (
    <div className="space-y-5">
      {!data.offerings.length && <OfferingsEditor {...props} />}
      <Section eyebrow="Portfólio" title="Matriz GE-McKinsey" description="Atratividade do mercado × força competitiva, pela média de quatro fatores de 1 a 5 cada. Usa os mesmos produtos e serviços da BCG e indica onde investir, ser seletivo ou colher.">
        {!data.offerings.length ? <Empty>Cadastre produtos e serviços para avaliar.</Empty> : (
          <div className="grid gap-6 xl:grid-cols-[1fr_1.1fr]">
            <div>
              <div className="grid grid-cols-[4.5rem_repeat(3,minmax(0,1fr))] gap-1.5 text-xs">
                <span />
                {bands.map(s => <span key={s} className="pb-1 text-center font-semibold text-[#776e68]">Força {bandLabel[s].toLowerCase()}</span>)}
                {bands.map(a => (
                  <div key={a} className="contents">
                    <span className="flex items-center font-semibold text-[#776e68]">Atrat. {bandLabel[a].toLowerCase()}</span>
                    {bands.map(s => { const strategy = strategyFor(a, s); const inCell = evaluations.filter(e => e.ge.attractivenessBand === a && e.ge.strengthBand === s); return (
                      <div key={s} className={`min-h-24 rounded-xl p-2 ${GE_CELL[strategy]}`} title={GE_LABELS[strategy].label}>
                        <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">{GE_LABELS[strategy].label}</p>
                        <div className="mt-1 space-y-1">{inCell.map(e => <span key={e.offering.id} className="block rounded-md bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-[#2a2622]">{e.offering.name}</span>)}</div>
                      </div>
                    ); })}
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-[#776e68]">Estratégias: {Object.values(GE_LABELS).map(g => `${g.label} — ${g.action}`).join(" ")}</p>
            </div>
            <div className="space-y-3">
              {evaluations.map(({ offering, ge }) => (
                <div key={offering.id} className="rounded-2xl border border-[#2a2622]/10 p-4">
                  <div className="flex items-center justify-between"><p className="font-semibold">{offering.name}</p>{ge.strategy ? <Pill tone={ge.strategy === "investir" ? "accent" : "neutral"}>{GE_LABELS[ge.strategy].label}</Pill> : <Pill>Avaliação incompleta</Pill>}</div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div><Label>Atratividade {ge.attractiveness ? `· ${ge.attractiveness.toFixed(1).replace(".", ",")}` : ""}</Label>{GE_ATTRACTIVENESS_FACTORS.map(f => <div key={f.id} className="mb-1.5 flex items-center justify-between gap-2 text-xs"><span className="text-[#6b625c]">{f.label}</span><ScorePicker value={offering.attractiveness[f.id] ?? 0} onChange={v => setFactor(offering.id, "attractiveness", f.id, v)} readOnly={readOnly} /></div>)}</div>
                    <div><Label>Força competitiva {ge.strength ? `· ${ge.strength.toFixed(1).replace(".", ",")}` : ""}</Label>{GE_STRENGTH_FACTORS.map(f => <div key={f.id} className="mb-1.5 flex items-center justify-between gap-2 text-xs"><span className="text-[#6b625c]">{f.label}</span><ScorePicker value={offering.strength[f.id] ?? 0} onChange={v => setFactor(offering.id, "strength", f.id, v)} readOnly={readOnly} /></div>)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Section>
    </div>
  );
}

/* Ansoff ------------------------------------------------------------ */

export function AnsoffTab({ data, update, readOnly }: TabProps) {
  const cells: Array<{ product: AnsoffMove["product"]; market: AnsoffMove["market"] }> = [{ product: "atual", market: "atual" }, { product: "novo", market: "atual" }, { product: "atual", market: "novo" }, { product: "novo", market: "novo" }];
  const add = (product: AnsoffMove["product"], market: AnsoffMove["market"]) => update(d => ({ ...d, ansoff: [...d.ansoff, { id: newId(), title: "Novo movimento de crescimento", product, market, notes: "" }] }));
  return (
    <Section eyebrow="Crescimento" title="Matriz Ansoff" description="Onde crescer: com quais produtos e para quais mercados. Quanto mais distante de “produto atual + mercado atual”, maior o risco. Cada movimento aparece como sugestão no mapa de oportunidades.">
      <div className="grid grid-cols-[2.5rem_1fr_1fr] gap-2 text-xs">
        <span /><span className="text-center font-semibold uppercase tracking-wider text-[#776e68]">Produto atual</span><span className="text-center font-semibold uppercase tracking-wider text-[#776e68]">Produto novo</span>
        {(["atual", "novo"] as const).map(market => (
          <div key={market} className="contents">
            <span className="flex items-center justify-center font-semibold uppercase tracking-wider text-[#776e68] [writing-mode:vertical-rl] rotate-180">Mercado {market}</span>
            {cells.filter(c => c.market === market).map(cell => { const strategy = ansoffStrategy(cell); const moves = data.ansoff.filter(m => m.product === cell.product && m.market === cell.market); return (
              <div key={cell.product} className="rounded-2xl border border-[#2a2622]/10 bg-[#faf8f5] p-3">
                <div className="flex items-center justify-between gap-2"><p className="font-serif text-lg">{ANSOFF_LABELS[strategy].label}</p><Pill tone={ANSOFF_LABELS[strategy].riskLevel === 3 ? "bad" : ANSOFF_LABELS[strategy].riskLevel === 2 ? "warn" : "good"}>{ANSOFF_LABELS[strategy].risk}</Pill></div>
                <div className="mt-2 space-y-2">
                  {moves.map(move => (
                    <div key={move.id} className="rounded-xl bg-white p-2.5">
                      <div className="flex gap-1"><TextField value={move.title} onChange={title => update(patchItem("ansoff", move.id, { title }))} readOnly={readOnly} className="font-semibold" /><DeleteButton readOnly={readOnly} onClick={() => update(removeItem("ansoff", move.id))} /></div>
                      <div className="mt-1.5"><AreaField value={move.notes} onChange={notes => update(patchItem("ansoff", move.id, { notes }))} readOnly={readOnly} rows={1} placeholder="Como, para quem, com que evidência" /></div>
                    </div>
                  ))}
                  {!readOnly && <AddButton onClick={() => add(cell.product, cell.market)}>Movimento</AddButton>}
                </div>
              </div>
            ); })}
          </div>
        ))}
      </div>
    </Section>
  );
}

/* RFM ---------------------------------------------------------------- */

export function RfmTab({ data, update, readOnly }: TabProps) {
  const [raw, setRaw] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const rfm = useMemo(() => computeRfm(data.rfmCustomers), [data.rfmCustomers]);
  const importText = (text: string) => {
    const parsed = parseRfmCsv(text);
    setErrors(parsed.errors.slice(0, 5));
    if (parsed.customers.length) update(d => ({ ...d, rfmCustomers: parsed.customers }));
    setRaw("");
  };
  return (
    <Section eyebrow="Clientes" title="Matriz RFM" description="Recência (dias desde a última compra), Frequência (nº de compras) e Valor (total gasto) recebem nota de 1 a 5 por quintis da própria base e formam segmentos com ação recomendada. Use códigos de cliente, nunca nomes, CPF ou e-mail (LGPD).">
      {!readOnly && (
        <div className="rounded-2xl border border-[#2a2622]/10 bg-[#faf8f5] p-4">
          <Label>Cole da planilha ou envie um CSV · colunas: código ; dias desde a última compra ; nº de compras ; valor total</Label>
          <AreaField value={raw} onChange={setRaw} rows={4} placeholder={"C001;12;8;4.850,00\nC002;190;1;320,00"} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => importText(raw)} disabled={!raw.trim()} className="rounded-full bg-[#2a2622] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">Calcular RFM</button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#2a2622]/15 bg-white px-3 py-2 text-xs font-semibold"><Upload className="h-3.5 w-3.5" /> Enviar CSV<input type="file" accept=".csv,.txt,.tsv" className="hidden" onChange={async event => { const file = event.target.files?.[0]; if (file) importText(await file.text()); event.target.value = ""; }} /></label>
            {data.rfmCustomers.length > 0 && <GhostButton onClick={() => update(d => ({ ...d, rfmCustomers: [] }))}>Limpar base</GhostButton>}
          </div>
          {errors.length > 0 && <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-800"><AlertTriangle className="mt-0.5 h-3.5 w-3.5" /> {errors.join(" ")}</p>}
        </div>
      )}
      {!rfm.segments.length ? <div className="mt-4"><Empty>Nenhuma base de clientes analisada ainda. Sem dados, deixe esta matriz em branco: ela não é estimada.</Empty></div> : (
        <div className="mt-5">
          <p className="text-sm text-[#776e68]">{data.rfmCustomers.length} clientes · {formatBRL(rfm.totalRevenue)} em receita analisada.</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[#2a2622]/10 text-[11px] uppercase tracking-wider text-[#776e68]"><tr><th className="pb-2">Segmento</th><th className="pb-2 text-right">Clientes</th><th className="pb-2 text-right">% base</th><th className="pb-2 text-right">% receita</th><th className="pb-2 pl-4">Ação recomendada</th></tr></thead>
              <tbody>
                {[...rfm.segments].sort((a, b) => b.revenue - a.revenue).map(segment => (
                  <tr key={segment.id} className="border-b border-[#2a2622]/5 align-top">
                    <td className="py-2.5 font-semibold">{segment.label}</td>
                    <td className="py-2.5 text-right font-mono">{segment.count}</td>
                    <td className="py-2.5 text-right font-mono">{(segment.customerShare * 100).toFixed(0)}%</td>
                    <td className="py-2.5 text-right"><span className="inline-flex items-center gap-2 font-mono"><span className="inline-block h-1.5 rounded-full bg-[#a65e3f]" style={{ width: `${Math.max(4, segment.revenueShare * 80)}px` }} />{(segment.revenueShare * 100).toFixed(0)}%</span></td>
                    <td className="py-2.5 pl-4 text-xs leading-5 text-[#6b625c]">{segment.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Section>
  );
}

/* Matriz de conteúdo ------------------------------------------------ */

export function ContentTab({ data, update, readOnly }: TabProps) {
  const coverage = contentCoverage(data.content);
  const segments = computeRfm(data.rfmCustomers).segments;
  const add = (quadrant: ContentItem["quadrant"]) => update(d => ({ ...d, content: [...d.content, { id: newId(), title: "Nova pauta ou formato", quadrant, funnel: quadrant === "convencer" ? "decisao" : quadrant === "inspirar" ? "fidelizacao" : quadrant === "educar" ? "consideracao" : "descoberta", channel: "", frequency: "", objectiveId: "", rfmSegment: "" }] }));
  const objectiveOptions = [{ value: "", label: "Sem objetivo" }, ...data.objectives.map(o => ({ value: o.id, label: o.title }))];
  const segmentOptions = [{ value: "", label: "Todos os clientes" }, ...(segments.length ? segments.map(s => ({ value: s.id, label: s.label })) : Object.entries(RFM_SEGMENTS).map(([id, s]) => ({ value: id, label: s.label })))];
  return (
    <Section eyebrow="Marketing" title="Matriz de marketing de conteúdo" description="Equilibra conteúdos emocionais e racionais, de atração e de conversão. Cada formato deve servir a um objetivo e, quando houver base RFM, a um segmento de clientes."
      actions={<>{coverage.missingQuadrants.length > 0 && <Pill tone="warn">Sem conteúdo em: {coverage.missingQuadrants.join(", ")}</Pill>}{coverage.missingStages.length > 0 && data.content.length > 0 && <Pill tone="warn">Funil sem: {coverage.missingStages.join(", ")}</Pill>}</>}>
      <div className="grid gap-3 md:grid-cols-2">
        {CONTENT_QUADRANTS.map(quadrant => (
          <div key={quadrant.id} className="rounded-2xl border border-[#2a2622]/10 bg-[#faf8f5] p-4">
            <div className="flex items-baseline justify-between"><h3 className="font-serif text-xl">{quadrant.label}</h3><span className="text-[11px] uppercase tracking-wider text-[#776e68]">{quadrant.axis}</span></div>
            <p className="text-xs text-[#776e68]">{quadrant.hint}</p>
            <div className="mt-3 space-y-2">
              {data.content.filter(item => item.quadrant === quadrant.id).map(item => (
                <div key={item.id} className="space-y-1.5 rounded-xl bg-white p-3">
                  <div className="flex gap-1"><TextField value={item.title} onChange={title => update(patchItem("content", item.id, { title }))} readOnly={readOnly} className="font-semibold" /><DeleteButton readOnly={readOnly} onClick={() => update(removeItem("content", item.id))} /></div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    <SelectField value={item.funnel} onChange={funnel => update(patchItem("content", item.id, { funnel }))} options={FUNNEL_STAGES.map(s => ({ value: s.id, label: `Funil: ${s.label}` }))} readOnly={readOnly} />
                    <TextField value={item.channel} onChange={channel => update(patchItem("content", item.id, { channel }))} placeholder="Canal" readOnly={readOnly} />
                    <TextField value={item.frequency} onChange={frequency => update(patchItem("content", item.id, { frequency }))} placeholder="Frequência" readOnly={readOnly} />
                    <SelectField value={item.rfmSegment} onChange={rfmSegment => update(patchItem("content", item.id, { rfmSegment }))} options={segmentOptions} readOnly={readOnly} />
                    <SelectField value={item.objectiveId} onChange={objectiveId => update(patchItem("content", item.id, { objectiveId }))} options={objectiveOptions} readOnly={readOnly} className="sm:col-span-2" />
                  </div>
                </div>
              ))}
              {!readOnly && <AddButton onClick={() => add(quadrant.id)}>Formato</AddButton>}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {FUNNEL_STAGES.map(stage => <div key={stage.id} className="rounded-xl border border-[#2a2622]/10 p-3 text-center"><p className="text-[11px] uppercase tracking-wider text-[#776e68]">{stage.label}</p><p className="font-serif text-2xl">{coverage.byFunnel[stage.id]}</p></div>)}
      </div>
    </Section>
  );
}

export type { PlanData };
