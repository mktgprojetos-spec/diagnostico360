import {
  ORIGIN_LABELS, OPPORTUNITY_QUADRANTS, PLAN_TIERS, SERVICE_MENU, EXECUTION_LABELS, approveInitiative, collectOpportunitySuggestions, formatBRL, inheritedUrgency,
  newId, opportunityQuadrant, rankInitiatives, suggestionKey, unapproveInitiative,
  type Initiative, type Opportunity, type OpportunityQuadrant, type OpportunitySuggestion, type Origin, type PlanData,
} from "@shared/planning";
import { ArrowRight, Check, ChevronDown, Eye, Plus, RotateCcw, Sparkles, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AddButton, DeleteButton, Empty, NumberField, OriginBadge, ScorePicker, Section, SelectField, TextField, TitleField, patchItem, removeItem, type TabProps } from "./ui";

/* Cores e rótulos ------------------------------------------------------------------------ */

const QUAD: Record<OpportunityQuadrant, { color: string; bg: string; short: string }> = {
  ganho_rapido: { color: "#2F6B4F", bg: "#EAF4EE", short: "Fazer já" },
  grande_aposta: { color: "#A65E3F", bg: "#F8EEE8", short: "Planejar" },
  complementar: { color: "#4F6A86", bg: "#EEF2F6", short: "Se sobrar tempo" },
  evitar: { color: "#8A817B", bg: "#F3F1EF", short: "Adiar" },
};
const QUAD_ORDER: OpportunityQuadrant[] = ["ganho_rapido", "grande_aposta", "complementar", "evitar"];

const SOURCE_SHORT: Record<Origin["kind"], string> = {
  diagnostico: "Diagnóstico", sessao: "Sessão", swot: "SWOT", gut: "GUT", ishikawa: "Causas", bcg: "Produtos",
  ge: "Investir", ansoff: "Crescimento", rfm: "Clientes", conteudo: "Conteúdo", oportunidade: "Mapa", manual: "Manual",
};

function initiativeFromOpportunity(plan: PlanData, opportunity: Opportunity): Initiative {
  return { id: newId(), title: opportunity.title, description: opportunity.description, objectiveId: "", impact: opportunity.impact, urgency: inheritedUrgency(plan, opportunity), effort: opportunity.effort, costEstimate: 0, status: "proposta", execution: "interna", serviceId: "", partner: "", origin: { kind: "oportunidade", refId: opportunity.id, label: opportunity.origin.kind === "manual" ? undefined : `${ORIGIN_LABELS[opportunity.origin.kind]}${opportunity.origin.label ? ` · ${opportunity.origin.label}` : ""}`.slice(0, 200) } };
}

const toOpportunity = (s: OpportunitySuggestion): Opportunity => ({ id: newId(), title: s.title, description: s.description, impact: s.impact, effort: s.effort, origin: s.origin });

function QuadrantChip({ quadrant, prefix }: { quadrant: OpportunityQuadrant; prefix?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ background: QUAD[quadrant].bg, color: QUAD[quadrant].color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: QUAD[quadrant].color }} />{prefix}{OPPORTUNITY_QUADRANTS[quadrant].label}
    </span>
  );
}

/* Oportunidades: caixa de sugestões + mapa ------------------------------------------------- */

export function OpportunitiesTab({ data, update, readOnly, period }: TabProps) {
  const promoted = new Set(data.initiatives.filter(i => i.origin.kind === "oportunidade").map(i => i.origin.refId));
  const ordered = useMemo(() => QUAD_ORDER.flatMap(q => data.opportunities.filter(o => opportunityQuadrant(o) === q)), [data.opportunities]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = ordered.find(o => o.id === selectedId) ?? null;
  const numberOf = (id: string) => ordered.findIndex(o => o.id === id) + 1;
  const counts = Object.fromEntries(QUAD_ORDER.map(q => [q, ordered.filter(o => opportunityQuadrant(o) === q).length])) as Record<OpportunityQuadrant, number>;

  const addManual = () => {
    const item: Opportunity = { id: newId(), title: "Nova oportunidade", description: "", impact: 4, effort: 2, origin: { kind: "manual" } };
    update(d => ({ ...d, opportunities: [...d.opportunities, item] }));
    setSelectedId(item.id);
  };
  const moveTo = (impact: number, effort: number) => {
    if (!selected || readOnly) return;
    update(patchItem("opportunities", selected.id, { impact, effort }));
  };

  return (
    <div className="space-y-5">
      {!readOnly && <SuggestionInbox data={data} update={update} period={period} onAdded={setSelectedId} />}

      <Section guide="oportunidades" description="Cada bolinha é uma ideia. Quanto mais alto, mais resultado; quanto mais à esquerda, mais fácil de fazer."
        actions={!readOnly && <AddButton onClick={addManual}>Oportunidade</AddButton>}>
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {QUAD_ORDER.map(q => (
            <div key={q} className="rounded-2xl p-3.5" style={{ background: QUAD[q].bg }}>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: QUAD[q].color }}>{QUAD[q].short}</p>
              <p className="mt-1 flex items-baseline gap-2"><span className="font-serif text-3xl leading-none" style={{ color: QUAD[q].color }}>{counts[q]}</span><span className="text-xs font-semibold text-[#4a433e]">{OPPORTUNITY_QUADRANTS[q].label.toLowerCase()}</span></p>
            </div>
          ))}
        </div>

        {!ordered.length ? <Empty>{readOnly ? "Nenhuma oportunidade no mapa." : "Leve sugestões para o mapa ou cadastre uma oportunidade."}</Empty> : (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <div>
              <ImpactEffortMap items={ordered} selectedId={selected?.id ?? null} promoted={promoted} onSelect={setSelectedId} onCell={moveTo} canMove={!!selected && !readOnly} />
              <ol className="mt-4 grid gap-1.5 sm:grid-cols-2">
                {ordered.map(o => {
                  const q = opportunityQuadrant(o);
                  return (
                    <li key={o.id}>
                      <button type="button" onClick={() => setSelectedId(o.id)} aria-pressed={selected?.id === o.id}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] transition ${selected?.id === o.id ? "bg-[#2a2622] text-white" : "hover:bg-[#faf8f5]"}`}>
                        <Dot n={numberOf(o.id)} color={QUAD[q].color} done={promoted.has(o.id)} small />
                        <span className="min-w-0 flex-1 truncate font-medium" title={o.title}>{o.title}</span>
                        {promoted.has(o.id) && <span className={`shrink-0 text-[10px] font-bold uppercase tracking-wide ${selected?.id === o.id ? "text-[#8FD1AE]" : "text-[#2f6b4f]"}`}>projeto</span>}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>

            <OpportunityDetail key={selected?.id ?? "none"} item={selected} n={selected ? numberOf(selected.id) : 0} promoted={!!selected && promoted.has(selected.id)} readOnly={readOnly}
              onPatch={patch => selected && update(patchItem("opportunities", selected.id, patch))}
              onDelete={() => { if (selected) { update(removeItem("opportunities", selected.id)); setSelectedId(null); } }}
              onPromote={() => { if (!selected) return; update(d => ({ ...d, initiatives: [...d.initiatives, initiativeFromOpportunity(d, selected)] })); toast.success("Virou projeto. Ligue-o a uma meta em Projetos prioritários."); }} />
          </div>
        )}
      </Section>
    </div>
  );
}

function Dot({ n, color, done, selected, small }: { n: number; color: string; done?: boolean; selected?: boolean; small?: boolean }) {
  const size = small ? "h-6 w-6 text-[11px]" : "h-8 w-8 text-xs";
  return (
    <span className={`relative inline-flex ${size} shrink-0 items-center justify-center rounded-full font-bold text-white shadow-sm transition ${selected ? "scale-110 ring-[3px] ring-[#2a2622] ring-offset-2" : ""}`} style={{ background: color }}>
      {n}
      {done && <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white"><Check className="h-2.5 w-2.5 text-[#2f6b4f]" strokeWidth={3.5} /></span>}
    </span>
  );
}

/** Matriz 5×5 (impacto × esforço) dividida nos quatro quadrantes. Clicar numa casa move a ideia selecionada. */
function ImpactEffortMap({ items, selectedId, promoted, onSelect, onCell, canMove }: { items: Opportunity[]; selectedId: string | null; promoted: Set<string | undefined>; onSelect: (id: string) => void; onCell: (impact: number, effort: number) => void; canMove: boolean }) {
  const numberOf = (id: string) => items.findIndex(o => o.id === id) + 1;
  const block = (q: OpportunityQuadrant, impacts: number[], efforts: number[], corner: string) => (
    <div className={`relative rounded-2xl p-1.5 ${corner.includes("top") ? "pt-7" : "pb-7"}`} style={{ background: QUAD[q].bg }}>
      <span className={`pointer-events-none absolute ${corner} z-10 text-[10px] font-bold uppercase tracking-[0.12em]`} style={{ color: QUAD[q].color }}>{OPPORTUNITY_QUADRANTS[q].label}</span>
      <div className="grid h-full gap-1" style={{ gridTemplateColumns: `repeat(${efforts.length}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${impacts.length}, minmax(3.25rem, 1fr))` }}>
        {impacts.flatMap(impact => efforts.map(effort => {
          const here = items.filter(o => o.impact === impact && o.effort === effort);
          return (
            <div key={`${impact}-${effort}`} role={canMove ? "button" : undefined} tabIndex={canMove ? 0 : undefined}
              onClick={() => canMove && onCell(impact, effort)} onKeyDown={e => { if (canMove && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onCell(impact, effort); } }}
              title={canMove ? `Mover para impacto ${impact}, esforço ${effort}` : undefined}
              className={`flex flex-wrap content-center items-center justify-center gap-1 rounded-xl p-1 transition ${canMove ? "cursor-pointer bg-white/35 hover:bg-white/90 hover:ring-2 hover:ring-[#2a2622]/20" : ""}`}>
              {here.map(o => (
                <button key={o.id} type="button" title={o.title} onClick={e => { e.stopPropagation(); onSelect(o.id); }} className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2a2622]">
                  <Dot n={numberOf(o.id)} color={QUAD[q].color} done={promoted.has(o.id)} selected={o.id === selectedId} />
                </button>
              ))}
            </div>
          );
        }))}
      </div>
    </div>
  );
  return (
    <div>
      <div className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-2">
        <div className="flex items-center justify-center text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">
          <span className="rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">menos ← Resultado → mais</span>
        </div>
        <div className="grid gap-1.5" style={{ gridTemplateColumns: "2fr 3fr", gridTemplateRows: "3fr 2fr" }}>
          {block("ganho_rapido", [5, 4, 3], [1, 2], "left-3 top-2")}
          {block("grande_aposta", [5, 4, 3], [3, 4, 5], "right-3 top-2")}
          {block("complementar", [2, 1], [1, 2], "left-3 bottom-2")}
          {block("evitar", [2, 1], [3, 4, 5], "right-3 bottom-2")}
        </div>
      </div>
      <div className="ml-[1.75rem] mt-1.5 text-center text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">fácil ← Esforço → difícil</div>
      {canMove && <p className="mt-2 text-center text-xs text-[#776e68]">Clique numa casa do mapa para mover a ideia selecionada.</p>}
    </div>
  );
}

function OpportunityDetail({ item, n, promoted, readOnly, onPatch, onDelete, onPromote }: { item: Opportunity | null; n: number; promoted: boolean; readOnly?: boolean; onPatch: (patch: Partial<Opportunity>) => void; onDelete: () => void; onPromote: () => void }) {
  if (!item) return (
    <aside className="flex min-h-[16rem] flex-col items-center justify-center rounded-[1.5rem] border border-dashed border-[#2a2622]/15 bg-[#faf8f5] p-6 text-center">
      <Eye className="h-6 w-6 text-[#a65e3f]" />
      <p className="mt-3 font-serif text-xl">Escolha uma bolinha</p>
      <p className="mt-1 max-w-xs text-sm leading-6 text-[#776e68]">Veja de onde a ideia veio, ajuste a posição e decida se ela vira projeto.</p>
    </aside>
  );
  const q = opportunityQuadrant(item);
  return (
    <aside className="space-y-4 rounded-[1.5rem] border-2 p-5" style={{ borderColor: QUAD[q].color }}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2"><Dot n={n} color={QUAD[q].color} /><QuadrantChip quadrant={q} /></div>
        <DeleteButton readOnly={readOnly} onClick={onDelete} />
      </div>
      <TitleField value={item.title} onChange={title => onPatch({ title })} readOnly={readOnly} className="font-serif text-lg" />
      <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#faf8f5] p-3">
        <div><p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Resultado</p><ScorePicker value={item.impact} onChange={impact => onPatch({ impact })} readOnly={readOnly} /></div>
        <div><p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Esforço</p><ScorePicker value={item.effort} onChange={effort => onPatch({ effort })} readOnly={readOnly} /></div>
      </div>
      <p className="text-sm leading-6 text-[#4a433e]"><span className="font-semibold" style={{ color: QUAD[q].color }}>{QUAD[q].short}.</span> {OPPORTUNITY_QUADRANTS[q].hint.split(": ")[0]}.</p>
      <div><p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">De onde veio</p><OriginBadge origin={item.origin} /></div>
      {item.description && (
        <details className="group rounded-2xl bg-[#faf8f5] px-3.5 py-2.5 text-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-[#4a433e]">Contexto <ChevronDown className="h-4 w-4 transition group-open:rotate-180" /></summary>
          <p className="mt-2 leading-6 text-[#6b625c]">{item.description}</p>
        </details>
      )}
      {!readOnly && (promoted
        ? <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900"><Check className="h-4 w-4" /> Já é projeto</p>
        : <button type="button" onClick={onPromote} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2a2622] px-4 py-3 text-sm font-semibold text-white transition hover:bg-black">Transformar em projeto <ArrowRight className="h-4 w-4" /></button>)}
    </aside>
  );
}

/** Caixa de sugestões: cartões curtos, filtro por origem, levar ao mapa ou ignorar. */
function SuggestionInbox({ data, update, period, onAdded }: { data: PlanData; update: TabProps["update"]; period?: TabProps["period"]; onAdded: (id: string) => void }) {
  const suggestions = collectOpportunitySuggestions(data, period);
  const [filter, setFilter] = useState<Origin["kind"] | "todas">("todas");
  const [showAll, setShowAll] = useState(false);
  const kinds = Array.from(new Set(suggestions.map(s => s.origin.kind)));
  const visible = suggestions.filter(s => filter === "todas" || s.origin.kind === filter);
  const shown = showAll ? visible : visible.slice(0, 6);
  const dismissed = data.dismissedSuggestions.length;

  const add = (list: OpportunitySuggestion[]) => {
    const items = list.map(toOpportunity);
    update(d => ({ ...d, opportunities: [...d.opportunities, ...items] }));
    if (items.length === 1) onAdded(items[0].id);
    toast.success(items.length === 1 ? "Foi para o mapa." : `${items.length} ideias foram para o mapa.`);
  };
  const dismiss = (s: OpportunitySuggestion) => update(d => ({ ...d, dismissedSuggestions: Array.from(new Set([...d.dismissedSuggestions, s.key ?? suggestionKey(s.origin), ...(s.relatedKeys ?? [])])).slice(-500) }));

  if (!suggestions.length && !dismissed) return null;
  return (
    <section className="rounded-[1.75rem] bg-[#2a2622] p-5 text-white sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#E8B9A0]"><Sparkles className="h-3.5 w-3.5" /> Caixa de sugestões</p>
          <h2 className="mt-1 font-serif text-2xl sm:text-3xl">{suggestions.length ? `${suggestions.length} ideia${suggestions.length > 1 ? "s" : ""} esperando sua decisão` : "Nenhuma sugestão nova"}</h2>
          <p className="mt-1 text-sm text-white/70">Vindas do diagnóstico e das ferramentas. Leve ao mapa o que faz sentido; ignore o resto.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {visible.length > 1 && <button type="button" onClick={() => add(visible)} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#2a2622] hover:bg-[#f1e8e1]"><Plus className="h-3.5 w-3.5" /> Levar {filter === "todas" ? "todas" : "estas"} ({visible.length})</button>}
          {dismissed > 0 && <button type="button" onClick={() => update(d => ({ ...d, dismissedSuggestions: [] }))} className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-3.5 py-2 text-xs font-semibold text-white/80 hover:bg-white/10"><RotateCcw className="h-3.5 w-3.5" /> Rever ignoradas ({dismissed})</button>}
        </div>
      </div>

      {kinds.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar por origem">
          {(["todas", ...kinds] as const).map(kind => {
            const count = kind === "todas" ? suggestions.length : suggestions.filter(s => s.origin.kind === kind).length;
            return <button key={kind} type="button" role="tab" aria-selected={filter === kind} onClick={() => { setFilter(kind); setShowAll(false); }} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${filter === kind ? "bg-white text-[#2a2622]" : "bg-white/10 text-white/80 hover:bg-white/20"}`}>{kind === "todas" ? "Todas" : SOURCE_SHORT[kind]} · {count}</button>;
          })}
        </div>
      )}

      {shown.length > 0 && (
        <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map(s => {
            const q = opportunityQuadrant(s);
            return (
              <li key={s.key} className="flex flex-col rounded-2xl bg-white p-4 text-[#2a2622]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[#f1e8e1] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#86472f]" title={s.origin.label}>{SOURCE_SHORT[s.origin.kind]}{s.origin.kind === "diagnostico" && s.origin.label ? ` · ${s.origin.label.replace(/^Não efetivado:\s*/, "")}` : ""}</span>
                  <QuadrantChip quadrant={q} />
                </div>
                <p className="mt-2.5 line-clamp-3 text-[15px] font-semibold leading-snug" title={s.title}>{s.title}</p>
                {s.note && <p className="mt-2 line-clamp-2 border-l-2 border-[#a65e3f]/40 pl-2.5 text-xs italic leading-5 text-[#6b625c]" title={s.note}>{s.note}</p>}
                {!!s.related?.length && (
                  <details className="group mt-2 text-xs">
                    <summary className="cursor-pointer list-none font-semibold text-[#a65e3f]">+{s.related.length} pendência{s.related.length > 1 ? "s" : ""} do mesmo tema <ChevronDown className="inline h-3 w-3 transition group-open:rotate-180" /></summary>
                    <ul className="mt-1.5 space-y-1 text-[#6b625c]">{s.related.map((text, i) => <li key={i} className="flex gap-1.5 leading-5"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#a65e3f]" />{text}</li>)}</ul>
                  </details>
                )}
                <div className="mt-auto flex items-center gap-2 pt-3">
                  <button type="button" onClick={() => add([s])} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#2a2622] px-3 py-2 text-xs font-semibold text-white hover:bg-black"><Plus className="h-3.5 w-3.5" /> Levar ao mapa</button>
                  <button type="button" onClick={() => dismiss(s)} className="inline-flex items-center gap-1 rounded-full border border-[#2a2622]/12 px-3 py-2 text-xs font-semibold text-[#6b625c] hover:bg-[#f1e8e1]"><X className="h-3.5 w-3.5" /> Ignorar</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {visible.length > 6 && <button type="button" onClick={() => setShowAll(v => !v)} className="mt-3 text-xs font-semibold text-white/80 underline-offset-4 hover:underline">{showAll ? "Mostrar menos" : `Ver todas (${visible.length})`}</button>}
    </section>
  );
}

/* Projetos prioritários -------------------------------------------------------------------- */

function Meter({ label, value, color = "#a65e3f" }: { label: string; value: number; color?: string }) {
  return (
    <span className="flex flex-col gap-1" title={`${label}: ${value} de 5`}>
      <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#776e68]">{label}</span>
      <span className="flex gap-0.5">{[1, 2, 3, 4, 5].map(i => <span key={i} className="h-2 w-3.5 rounded-sm" style={{ background: i <= value ? color : "#ece4dd" }} />)}</span>
    </span>
  );
}

export function InitiativesTab({ data, update, readOnly, period }: TabProps) {
  const tier = period ? PLAN_TIERS[period] : null;
  const ranked = rankInitiatives(data.initiatives);
  const approved = ranked.filter(i => i.status === "aprovada");
  const proposed = ranked.filter(i => i.status === "proposta");
  const discarded = ranked.filter(i => i.status === "descartada");
  const [open, setOpen] = useState<string | null>(null);
  const invest = approved.reduce((sum, i) => sum + i.costEstimate, 0);
  const noGoal = proposed.filter(i => !i.objectiveId).length;
  const maxSlots = tier?.maxApprovedInitiatives ?? Math.max(approved.length, 5);
  const objectiveIndex = (id: string) => data.objectives.findIndex(o => o.id === id);

  const approve = (id: string) => {
    const check = approveInitiative(data, id, period);
    if (check.error) { toast.error(check.error); setOpen(id); return; }
    update(d => approveInitiative(d, id, period).plan);
    toast.success("Aprovado: as ações foram criadas no plano de ação.");
  };
  const addInitiative = () => {
    const item: Initiative = { id: newId(), title: "Novo projeto", description: "", objectiveId: "", impact: 3, urgency: 3, effort: 3, costEstimate: 0, status: "proposta", execution: "interna", serviceId: "", partner: "", origin: { kind: "manual" } };
    update(d => ({ ...d, initiatives: [...d.initiatives, item] }));
    setOpen(item.id);
  };

  const row = (item: (typeof ranked)[number], rank: number | null) => {
    const goal = objectiveIndex(item.objectiveId);
    const isOpen = open === item.id;
    const tone = item.status === "aprovada" ? "#2F6B4F" : item.status === "proposta" ? "#A65E3F" : "#8A817B";
    return (
      <li key={item.id} className={`rounded-2xl border transition ${isOpen ? "border-[#2a2622]/25 shadow-sm" : "border-[#2a2622]/10"} ${item.status === "descartada" ? "opacity-60" : ""} ${item.status === "aprovada" ? "bg-[#f4faf6]" : "bg-white"}`}>
        <div className="grid items-center gap-x-4 gap-y-3 p-3.5 md:grid-cols-[2.5rem_minmax(0,1fr)_auto_auto]">
          <div className="flex items-center gap-3 md:block md:text-center">
            {rank !== null ? <span className="font-serif text-2xl leading-none" style={{ color: tone }}>{rank}º</span> : <Check className="mx-auto h-6 w-6 text-[#2f6b4f]" />}
          </div>
          <button type="button" onClick={() => setOpen(isOpen ? null : item.id)} className="min-w-0 text-left" aria-expanded={isOpen}>
            <span className="block text-[15px] font-semibold leading-snug">{item.title}</span>
            <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {goal >= 0
                ? <span className="max-w-full truncate rounded-full bg-[#f1e8e1] px-2.5 py-0.5 text-[11px] font-semibold text-[#4a433e]" title={data.objectives[goal].title}>Meta O{goal + 1} · {data.objectives[goal].title}</span>
                : <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">Falta ligar a uma meta</span>}
              {item.costEstimate > 0 && <span className="rounded-full bg-[#faf8f5] px-2.5 py-0.5 text-[11px] font-semibold text-[#4a433e]">{formatBRL(item.costEstimate)}</span>}
              {item.execution !== "interna" && <span className="rounded-full bg-[#eef2f6] px-2.5 py-0.5 text-[11px] font-semibold text-[#4f6a86]">{EXECUTION_LABELS[item.execution]}</span>}
            </span>
          </button>
          <div className="flex items-center gap-4">
            <Meter label="Impacto" value={item.impact} color={tone} />
            <Meter label="Urgência" value={item.urgency} color={tone} />
            <Meter label="Facilidade" value={6 - item.effort} color={tone} />
            <span className="flex flex-col items-center" title="Prioridade (1 a 125)">
              <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#776e68]">Nota</span>
              <span className="mt-0.5 rounded-lg px-2 py-0.5 font-mono text-sm font-bold text-white" style={{ background: tone }}>{item.priority}</span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 md:justify-end">
            {!readOnly && item.status === "proposta" && (item.objectiveId
              ? <button type="button" onClick={() => approve(item.id)} className="inline-flex items-center gap-1 rounded-full bg-[#2f6b4f] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#245740]"><Check className="h-3.5 w-3.5" /> Aprovar</button>
              : <button type="button" onClick={() => setOpen(item.id)} className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100">Escolher meta</button>)}
            {!readOnly && item.status === "proposta" && <button type="button" title="Agora não" aria-label="Agora não" onClick={() => update(d => unapproveInitiative(d, item.id, "descartada"))} className="rounded-full border border-[#2a2622]/12 p-2 text-[#6b625c] hover:bg-[#f1e8e1]"><X className="h-3.5 w-3.5" /></button>}
            {!readOnly && item.status !== "proposta" && <button type="button" onClick={() => update(d => unapproveInitiative(d, item.id, "proposta"))} className="inline-flex items-center gap-1 rounded-full border border-[#2a2622]/12 px-3 py-1.5 text-xs font-semibold text-[#6b625c] hover:bg-[#f1e8e1]"><RotateCcw className="h-3 w-3" /> Reabrir</button>}
            <button type="button" onClick={() => setOpen(isOpen ? null : item.id)} aria-label={isOpen ? "Fechar detalhes" : "Editar"} className="rounded-full p-2 text-[#6b625c] hover:bg-[#f1e8e1]"><ChevronDown className={`h-4 w-4 transition ${isOpen ? "rotate-180" : ""}`} /></button>
          </div>
        </div>
        {isOpen && <InitiativeEditor item={item} data={data} update={update} readOnly={readOnly} />}
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <Section guide="iniciativas" description="Ordenados por nota: impacto × urgência × facilidade. Aprovar transforma o projeto em ações no plano."
        actions={!readOnly && <AddButton onClick={addInitiative}>Projeto</AddButton>}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#2a2622] p-4 text-white">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-white/60">Vagas {tier ? `do plano ${tier.label}` : "aprovadas"}</p>
            <p className="mt-1 font-serif text-3xl leading-none">{approved.length}<span className="text-lg text-white/50"> de {maxSlots}</span></p>
            <div className="mt-3 flex gap-1">{Array.from({ length: maxSlots }, (_, i) => <span key={i} className="h-2 flex-1 rounded-full" style={{ background: i < approved.length ? (i >= (tier?.maxApprovedInitiatives ?? 99) ? "#E8A87C" : "#8FD1AE") : "rgba(255,255,255,.15)" }} />)}</div>
          </div>
          <div className="rounded-2xl bg-[#faf8f5] p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Investimento aprovado</p>
            <p className="mt-1 font-serif text-3xl leading-none">{formatBRL(invest)}</p>
            <p className="mt-2 text-xs text-[#776e68]">{approved.filter(i => i.costEstimate > 0).length} projeto(s) com custo</p>
          </div>
          <div className={`rounded-2xl p-4 ${noGoal ? "bg-amber-50" : "bg-[#eaf4ee]"}`}>
            <p className={`text-[11px] font-bold uppercase tracking-[0.12em] ${noGoal ? "text-amber-900" : "text-[#2f6b4f]"}`}>Aguardando decisão</p>
            <p className="mt-1 font-serif text-3xl leading-none">{proposed.length}</p>
            <p className={`mt-2 text-xs ${noGoal ? "text-amber-900" : "text-[#2f6b4f]"}`}>{noGoal ? `${noGoal} sem meta ligada: ligue antes de aprovar` : "todos ligados a uma meta"}</p>
          </div>
        </div>
      </Section>

      {!ranked.length ? <Empty>Transforme oportunidades do mapa em projetos ou cadastre um projeto.</Empty> : (
        <>
          {proposed.length > 0 && <Group title="Para decidir" hint="do mais ao menos prioritário">{proposed.map((item, i) => row(item, i + 1))}</Group>}
          {approved.length > 0 && <Group title="Aprovados" hint="já estão no plano de ação">{approved.map(item => row(item, null))}</Group>}
          {discarded.length > 0 && (
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-1 text-sm font-semibold text-[#6b625c]"><ChevronDown className="h-4 w-4 transition group-open:rotate-180" /> Deixados para depois ({discarded.length})</summary>
              <ul className="mt-3 space-y-2">{discarded.map(item => row(item, null))}</ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2.5 flex items-baseline gap-2 px-1 font-serif text-xl">{title}<span className="font-sans text-xs text-[#776e68]">{hint}</span></h3>
      <ul className="space-y-2">{children}</ul>
    </div>
  );
}

function InitiativeEditor({ item, data, update, readOnly }: { item: Initiative; data: PlanData; update: TabProps["update"]; readOnly?: boolean }) {
  const objectiveOptions = [{ value: "", label: "— escolha a meta —" }, ...data.objectives.map((o, i) => ({ value: o.id, label: `O${i + 1} · ${o.title}` }))];
  const set = (patch: Partial<Initiative>) => update(patchItem("initiatives", item.id, patch));
  return (
    <div className="space-y-4 border-t border-[#2a2622]/10 bg-[#faf8f5]/60 p-4 md:pl-[4.375rem]">
      <TitleField value={item.title} onChange={title => set({ title })} readOnly={readOnly} className="font-semibold" />
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block"><span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Meta que ele move</span><SelectField value={item.objectiveId} onChange={objectiveId => set({ objectiveId })} options={objectiveOptions} readOnly={readOnly || item.status === "aprovada"} /></label>
        <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-3">
          <label className="block"><span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Quem executa</span><SelectField value={item.execution} onChange={execution => set({ execution })} options={(Object.keys(EXECUTION_LABELS) as Array<keyof typeof EXECUTION_LABELS>).map(value => ({ value, label: EXECUTION_LABELS[value] }))} readOnly={readOnly} /></label>
          <label className="block"><span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Custo (R$)</span><NumberField value={item.costEstimate} min={0} onChange={costEstimate => set({ costEstimate })} readOnly={readOnly} /></label>
        </div>
        {item.execution === "apoio" && <label className="block md:col-span-2"><span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Serviço da consultoria</span><SelectField value={item.serviceId} onChange={serviceId => set({ serviceId })} options={[{ value: "", label: "— escolha o serviço —" }, ...SERVICE_MENU.map(s => ({ value: s.id, label: `${s.area} · ${s.name}` }))]} readOnly={readOnly} /></label>}
        {item.execution === "parceiro" && <label className="block md:col-span-2"><span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Parceiro indicado</span><TextField value={item.partner} onChange={partner => set({ partner })} placeholder="Nome do parceiro e especialidade (ex.: Estúdio X · fotografia)" readOnly={readOnly} /></label>}
      </div>
      <div className="flex flex-wrap items-end gap-5">
        {([["impact", "Impacto"], ["urgency", "Urgência"], ["effort", "Esforço"]] as const).map(([key, label]) => (
          <div key={key}><p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">{label}</p><ScorePicker value={item[key]} onChange={value => set({ [key]: value } as Partial<Initiative>)} readOnly={readOnly} /></div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <OriginBadge origin={item.origin} />
        <DeleteButton readOnly={readOnly} label="Excluir projeto" onClick={() => update(d => ({ ...removeItem("initiatives", item.id)(d), actions: d.actions.filter(a => a.initiativeId !== item.id), risks: d.risks.map(r => r.initiativeId === item.id ? { ...r, initiativeId: "" } : r) }))} />
      </div>
    </div>
  );
}
