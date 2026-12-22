import {
  ANSOFF_LABELS, BCG_LABELS, CONTENT_QUADRANTS, FUNNEL_STAGES, GE_ATTRACTIVENESS_FACTORS, GE_LABELS, GE_STRENGTH_FACTORS, ISHIKAWA_CATEGORIES, RFM_SEGMENTS,
  ansoffStrategy, bcgQuadrant, computeRfm, contentCoverage, formatBRL, geEvaluation, newId, parseRfmCsv, rankProblems,
  type AnsoffMove, type AnsoffStrategy, type BcgQuadrant, type Cause, type ContentItem, type GeStrategy, type Offering, type PlanData, type RfmSegmentId, type SwotItem,
} from "@shared/planning";
import { AlertTriangle, ArrowRight, ChevronDown, Lightbulb, Plus, Target, Upload, X } from "lucide-react";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { AddButton, AreaField, DeleteButton, Empty, GhostButton, NumberField, OriginBadge, ScorePicker, Section, SelectField, TextField, TitleField, patchItem, removeItem, type TabProps } from "./ui";

/* Base visual comum ------------------------------------------------------------------------ */

const C = {
  green: { color: "#2F6B4F", bg: "#EAF4EE" },
  accent: { color: "#A65E3F", bg: "#F8EEE8" },
  blue: { color: "#4F6A86", bg: "#EEF2F6" },
  amber: { color: "#A8701A", bg: "#FBF3E4" },
  red: { color: "#B3443A", bg: "#FBEDEB" },
  gray: { color: "#8A817B", bg: "#F3F1EF" },
};
type Tone = keyof typeof C;

/** Cartão escuro “Leitura rápida”: o que a matriz está dizendo, em uma ou duas frases. */
function Reading({ title, children, aside }: { title: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="grid gap-5 rounded-[1.5rem] bg-[#2a2622] p-5 text-white sm:p-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center">
      <div>
        <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#E8B9A0]"><Lightbulb className="h-3.5 w-3.5" /> Leitura rápida</p>
        <p className="mt-2 font-serif text-xl leading-snug sm:text-2xl">{title}</p>
        {children && <div className="mt-2 space-y-1 text-sm leading-6 text-white/75">{children}</div>}
      </div>
      {aside && <div>{aside}</div>}
    </div>
  );
}

function Tile({ label, value, hint, tone = "gray" }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className="rounded-2xl p-3.5" style={{ background: C[tone].bg }}>
      <p className="text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: C[tone].color }}>{label}</p>
      <p className="mt-1 font-serif text-3xl leading-none" style={{ color: C[tone].color }}>{value}</p>
      {hint && <p className="mt-1.5 text-xs leading-5 text-[#4a433e]">{hint}</p>}
    </div>
  );
}

function Meter({ value, max = 5, color, label }: { value: number; max?: number; color: string; label?: string }) {
  return (
    <span className="flex flex-col gap-1" title={label ? `${label}: ${value} de ${max}` : undefined}>
      {label && <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#776e68]">{label}</span>}
      <span className="flex gap-0.5">{Array.from({ length: max }, (_, i) => <span key={i} className="h-2 w-3 rounded-sm" style={{ background: i < value ? color : "#ece4dd" }} />)}</span>
    </span>
  );
}

/** Barra de comparação lado a lado (ex.: forças × fraquezas). */
function Balance({ left, right, leftLabel, rightLabel, leftTone, rightTone }: { left: number; right: number; leftLabel: string; rightLabel: string; leftTone: Tone; rightTone: Tone }) {
  const total = left + right || 1;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs font-semibold"><span style={{ color: "#fff" }}>{leftLabel} · {left}</span><span className="text-white/80">{rightLabel} · {right}</span></div>
      <div className="flex h-3 overflow-hidden rounded-full bg-white/10">
        <span style={{ width: `${(left / total) * 100}%`, background: C[leftTone].color }} />
        <span className="border-l-2 border-[#2a2622]" style={{ width: `${(right / total) * 100}%`, background: C[rightTone].color }} />
      </div>
    </div>
  );
}

/** Matriz 2×2 com rótulos dos eixos alinhados a cada linha. */
function Matrix2x2({ cols, rows, cells }: { cols: [string, string]; rows: [string, string]; cells: ReactNode[] }) {
  const axis = "text-[10px] font-bold uppercase tracking-[0.14em] text-[#776e68]";
  return (
    <div className="grid grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-3">
      <span />{cols.map(c => <span key={c} className={`text-center ${axis}`}>{c}</span>)}
      {rows.map((r, i) => <Fragment key={r}><span className={`flex items-center justify-center ${axis}`}><span className="rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">{r}</span></span>{cells[i * 2]}{cells[i * 2 + 1]}</Fragment>)}
    </div>
  );
}

const SOURCE_SHORT: Record<string, string> = { diagnostico: "Diagnóstico", sessao: "Sessão", manual: "Manual", swot: "SWOT", gut: "GUT" };

/* SWOT / FOFA ------------------------------------------------------------------------------ */

const SWOT: Record<SwotItem["quadrant"], { title: string; sub: string; tone: Tone; placeholder: string }> = {
  S: { title: "Forças", sub: "Interno · ajuda", tone: "green", placeholder: "Nova força…" },
  W: { title: "Fraquezas", sub: "Interno · atrapalha", tone: "amber", placeholder: "Nova fraqueza…" },
  O: { title: "Oportunidades", sub: "Externo · ajuda", tone: "blue", placeholder: "Nova oportunidade…" },
  T: { title: "Ameaças", sub: "Externo · atrapalha", tone: "red", placeholder: "Nova ameaça…" },
};

export function swotStrategy(s: number, w: number, o: number, t: number) {
  if (s >= w && o >= t) return { label: "Ofensiva", text: "Use as forças para aproveitar as oportunidades." };
  if (s >= w) return { label: "Proteção", text: "Use as forças para se defender das ameaças." };
  if (o >= t) return { label: "Reforço", text: "Corrija as fraquezas para conseguir aproveitar as oportunidades." };
  return { label: "Sobrevivência", text: "Reduza as fraquezas e proteja o que já funciona antes de crescer." };
}

export function SwotTab({ data, update, readOnly }: TabProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const weight = (q: SwotItem["quadrant"]) => data.swot.filter(i => i.quadrant === q).reduce((sum, i) => sum + i.weight, 0);
  const [s, w, o, t] = (["S", "W", "O", "T"] as const).map(weight);
  const strategy = swotStrategy(s, w, o, t);
  const add = (quadrant: SwotItem["quadrant"]) => {
    const text = (drafts[quadrant] ?? "").trim();
    if (!text) return;
    update(d => ({ ...d, swot: [...d.swot, { id: newId(), quadrant, text, weight: 2, origin: { kind: "manual" } }] }));
    setDrafts(prev => ({ ...prev, [quadrant]: "" }));
  };
  const toProblem = (item: SwotItem) => update(d => ({ ...d, problems: [...d.problems, { id: newId(), title: item.text.slice(0, 120), description: "", g: item.weight + 2, u: 3, t: 3, validated: false, origin: { kind: "swot", refId: item.id, label: "Fraqueza" } }] }));

  const quadrant = (q: SwotItem["quadrant"]) => {
    const meta = SWOT[q];
    const items = data.swot.filter(item => item.quadrant === q).sort((a, b) => b.weight - a.weight);
    return (
      <div className="flex flex-col rounded-2xl p-3.5" style={{ background: C[meta.tone].bg }}>
        <div className="flex items-baseline justify-between gap-2 px-1">
          <h3 className="font-serif text-xl" style={{ color: C[meta.tone].color }}>{meta.title}</h3>
          <span className="text-xs font-semibold text-[#4a433e]">{items.length} · peso {weight(q)}</span>
        </div>
        <ul className="mt-2.5 space-y-1.5">
          {items.map(item => {
            const isEditing = editing === item.id && !readOnly;
            return (
              <li key={item.id} className="rounded-xl bg-white shadow-[0_1px_0_rgba(42,38,34,0.06)]">
                <button type="button" onClick={() => setEditing(isEditing ? null : item.id)} className="flex w-full items-start gap-2.5 p-2.5 text-left" aria-expanded={isEditing}>
                  <span className="mt-1 flex shrink-0 gap-0.5" title={`Peso ${item.weight} de 3`}>{[1, 2, 3].map(i => <span key={i} className="h-3 w-1.5 rounded-sm" style={{ background: i <= item.weight ? C[meta.tone].color : "#ece4dd" }} />)}</span>
                  <span className={`flex-1 text-sm leading-5 ${item.weight === 3 ? "font-semibold" : ""}`}>{item.text}</span>
                  <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[#9b8f87]">{SOURCE_SHORT[item.origin.kind] ?? ""}</span>
                </button>
                {isEditing && (
                  <div className="space-y-2 border-t border-[#2a2622]/8 p-2.5">
                    <AreaField value={item.text} onChange={text => update(patchItem("swot", item.id, { text }))} rows={2} />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[11px] text-[#776e68]">Peso <ScorePicker max={3} value={item.weight} onChange={weight => update(patchItem("swot", item.id, { weight }))} /></span>
                      <span className="flex items-center gap-1">
                        {q === "W" && !data.problems.some(p => p.origin.refId === item.id) && <GhostButton onClick={() => toProblem(item)} title="Levar para a prioridade dos problemas (GUT)">Virar problema <ArrowRight className="h-3 w-3" /></GhostButton>}
                        <DeleteButton onClick={() => update(removeItem("swot", item.id))} />
                      </span>
                    </div>
                    <OriginBadge origin={item.origin} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {!readOnly && (
          <form className="mt-2.5 flex gap-1.5" onSubmit={event => { event.preventDefault(); add(q); }}>
            <TextField value={drafts[q] ?? ""} onChange={value => setDrafts(prev => ({ ...prev, [q]: value }))} placeholder={meta.placeholder} className="text-xs" />
            <button type="submit" aria-label="Adicionar" className="rounded-xl px-3 text-white" style={{ background: C[meta.tone].color }}><Plus className="h-4 w-4" /></button>
          </form>
        )}
      </div>
    );
  };

  return (
    <Section guide="swot" description="Clique num item para editar. Peso 3 = muito relevante.">
      <div className="space-y-5">
        <Reading title={<>Estratégia sugerida: <span className="text-[#E8B9A0]">{strategy.label}</span>. {strategy.text}</>}
          aside={<div className="space-y-3"><Balance left={s} right={w} leftLabel="Forças" rightLabel="Fraquezas" leftTone="green" rightTone="amber" /><Balance left={o} right={t} leftLabel="Oportunidades" rightLabel="Ameaças" leftTone="blue" rightTone="red" /></div>}>
          <p>{s >= w ? `Por dentro, as forças pesam mais (${s} × ${w}).` : `Por dentro, as fraquezas pesam mais (${w} × ${s}): corrigir a base vem antes de acelerar.`} {o + t === 0 ? "Por fora, ainda não há oportunidades nem ameaças registradas: complete para fechar a leitura." : o >= t ? `Por fora, há mais oportunidades que ameaças (${o} × ${t}).` : `Por fora, as ameaças pesam mais (${t} × ${o}).`}</p>
        </Reading>
        <Matrix2x2 cols={["Ajuda", "Atrapalha"]} rows={["Interno", "Externo"]} cells={[quadrant("S"), quadrant("W"), quadrant("O"), quadrant("T")]} />
      </div>
    </Section>
  );
}

/* GUT -------------------------------------------------------------------------------------- */

const G_LABELS = ["Sem gravidade", "Pouco grave", "Grave", "Muito grave", "Extremamente grave"];
const U_LABELS = ["Pode esperar", "Pouco urgente", "Urgente, merece atenção em breve", "Muito urgente", "Ação imediata"];
const T_LABELS = ["Não vai piorar", "Piora a longo prazo", "Piora a médio prazo", "Piora a curto prazo", "Piora rapidamente"];
const severity = (score: number): { label: string; tone: Tone } => score >= 64 ? { label: "Crítico", tone: "red" } : score >= 27 ? { label: "Alto", tone: "amber" } : { label: "Moderado", tone: "gray" };

export function GutTab({ data, update, readOnly }: TabProps) {
  const ranked = rankProblems(data.problems);
  const [open, setOpen] = useState<string | null>(null);
  const top = ranked[0];
  const toValidate = ranked.filter(p => !p.validated).length;
  const critical = ranked.filter(p => p.score >= 64).length;
  const add = () => { const id = newId(); update(d => ({ ...d, problems: [...d.problems, { id, title: "Novo problema", description: "", g: 3, u: 3, t: 3, validated: true, origin: { kind: "manual" } }] })); setOpen(id); };
  return (
    <Section guide="gut" description="Nota = gravidade × urgência × tendência (até 125). O primeiro da lista segue para as causas (Ishikawa)." actions={!readOnly && <AddButton onClick={add}>Problema</AddButton>}>
      {!top ? <Empty>Nenhum problema registrado.</Empty> : (
        <div className="space-y-5">
          <Reading title={<>Atacar primeiro: <span className="text-[#E8B9A0]">{top.title}</span></>}
            aside={<div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-white/10 p-3"><p className="font-serif text-3xl">{top.score}</p><p className="text-[11px] text-white/70">nota de 125</p></div>
              <div className="rounded-2xl bg-white/10 p-3"><p className="font-serif text-3xl">{critical}</p><p className="text-[11px] text-white/70">crítico(s)</p></div>
              <div className="rounded-2xl bg-white/10 p-3"><p className="font-serif text-3xl">{toValidate}</p><p className="text-[11px] text-white/70">a validar</p></div>
            </div>}>
            <p>{G_LABELS[top.g - 1]}, {U_LABELS[top.u - 1].toLowerCase()} e {T_LABELS[top.t - 1].toLowerCase()}.</p>
          </Reading>
          <GutChart ranked={ranked} open={open} onPick={id => setOpen(id)} />
          <div className="flex flex-wrap gap-3 px-1 text-xs text-[#6b625c]">{(["red", "amber", "gray"] as const).map((tone, i) => <span key={tone} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: C[tone].color }} />{["Crítico (64+)", "Alto (27 a 63)", "Moderado (até 26)"][i]}</span>)}</div>
          <ol className="space-y-2">
            {ranked.map((problem, index) => {
              const sev = severity(problem.score);
              const isOpen = open === problem.id;
              return (
                <li key={problem.id} className={`rounded-2xl border bg-white transition ${isOpen ? "border-[#2a2622]/25 shadow-sm" : "border-[#2a2622]/10"}`}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : problem.id)} aria-expanded={isOpen} className="grid w-full items-center gap-x-4 gap-y-2 p-3.5 text-left md:grid-cols-[2.25rem_minmax(0,1fr)_auto_minmax(9rem,14rem)]">
                    <span className="font-serif text-2xl leading-none" style={{ color: C[sev.tone].color }}>{index + 1}º</span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold leading-snug">{problem.title}</span>
                      <span className="mt-1 flex flex-wrap gap-1.5">
                        <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: C[sev.tone].bg, color: C[sev.tone].color }}>{sev.label}</span>
                        {!problem.validated && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">A validar com o cliente</span>}
                      </span>
                    </span>
                    <span className="flex gap-3"><Meter label="Gravidade" value={problem.g} color={C[sev.tone].color} /><Meter label="Urgência" value={problem.u} color={C[sev.tone].color} /><Meter label="Tendência" value={problem.t} color={C[sev.tone].color} /></span>
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#f1e8e1]"><span className="block h-full rounded-full" style={{ width: `${(problem.score / 125) * 100}%`, background: C[sev.tone].color }} /></span>
                      <span className="w-10 rounded-lg py-0.5 text-center font-mono text-sm font-bold text-white" style={{ background: C[sev.tone].color }}>{problem.score}</span>
                    </span>
                  </button>
                  {isOpen && (
                    <div className="space-y-3 border-t border-[#2a2622]/10 bg-[#faf8f5]/60 p-4 md:pl-[4.25rem]">
                      <TitleField value={problem.title} onChange={title => update(patchItem("problems", problem.id, { title }))} readOnly={readOnly} className="font-semibold" />
                      <AreaField value={problem.description} onChange={description => update(patchItem("problems", problem.id, { description }))} readOnly={readOnly} rows={2} placeholder="Como o problema aparece no dia a dia" />
                      <div className="grid gap-3 sm:grid-cols-3">
                        {([["g", "Gravidade", G_LABELS], ["u", "Urgência", U_LABELS], ["t", "Tendência", T_LABELS]] as const).map(([key, label, labels]) => (
                          <div key={key}><p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">{label}</p><ScorePicker value={problem[key]} labels={[...labels]} onChange={value => update(patchItem("problems", problem.id, { [key]: value }))} readOnly={readOnly} /><p className="mt-1 text-xs text-[#6b625c]">{labels[problem[key] - 1]}</p></div>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex flex-wrap items-center gap-3"><OriginBadge origin={problem.origin} /><label className="inline-flex items-center gap-1.5 text-xs text-[#4a433e]"><input type="checkbox" checked={problem.validated} disabled={readOnly} onChange={event => update(patchItem("problems", problem.id, { validated: event.target.checked }))} /> Validado com o cliente</label></span>
                        <DeleteButton readOnly={readOnly} onClick={() => update(d => ({ ...removeItem("problems", problem.id)(d), ishikawa: d.ishikawa.filter(i => i.problemId !== problem.id) }))} />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Section>
  );
}

/** Gráfico da GUT: gravidade × urgência, com o tamanho da bolha pela tendência. */
export function GutChart({ ranked, open, onPick }: { ranked: ReturnType<typeof rankProblems>; open: string | null; onPick: (id: string) => void }) {
  const W = 560, H = 360, pad = { l: 46, r: 14, t: 14, b: 40 };
  const cell = { w: (W - pad.l - pad.r) / 5, h: (H - pad.t - pad.b) / 5 };
  const cx = (u: number) => pad.l + (u - 0.5) * cell.w;
  const cy = (g: number) => pad.t + (5.5 - g) * cell.h;
  const seen = new Map<string, number>();
  const zones: Array<{ label: string; hint: string; tone: Tone; x: number; y: number; w: number; h: number }> = [
    // "Atacar já" só para gravidade e urgência altas (4 ou 5); nota 3 em tudo (27) fica em "Acompanhar".
    { label: "Atacar já", hint: "muito grave e muito urgente", tone: "red", x: pad.l + 3 * cell.w, y: pad.t, w: 2 * cell.w, h: 2 * cell.h },
    { label: "Planejar", hint: "muito grave, pode esperar um pouco", tone: "amber", x: pad.l, y: pad.t, w: 3 * cell.w, h: 2 * cell.h },
    { label: "Resolver rápido", hint: "muito urgente, menos grave", tone: "blue", x: pad.l + 3 * cell.w, y: pad.t + 2 * cell.h, w: 2 * cell.w, h: 3 * cell.h },
    { label: "Acompanhar", hint: "gravidade e urgência moderadas", tone: "gray", x: pad.l, y: pad.t + 2 * cell.h, w: 3 * cell.w, h: 3 * cell.h },
  ];
  const zoneOf = (g: number, u: number) => zones[g >= 4 ? (u >= 4 ? 0 : 1) : (u >= 4 ? 2 : 3)];
  return (
    <div className="grid items-center gap-5 rounded-[1.5rem] border border-[#2a2622]/10 p-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Gráfico da GUT: gravidade por urgência; bolhas maiores pioram mais rápido">
        {zones.map(z => <rect key={z.label} x={z.x} y={z.y} width={z.w} height={z.h} fill={C[z.tone].bg} />)}
        {zones.map(z => <text key={`${z.label}-t`} x={z.x + (z.label === "Atacar já" || z.label === "Resolver rápido" ? z.w - 8 : 8)} y={z.y + (z.y === pad.t ? 16 : z.h - 8)} textAnchor={z.label === "Atacar já" || z.label === "Resolver rápido" ? "end" : "start"} fontSize={11} fontWeight={700} letterSpacing={1} fill={C[z.tone].color}>{z.label.toUpperCase()}</text>)}
        {[1, 2, 3, 4, 5].map(v => <text key={`u${v}`} x={cx(v)} y={H - pad.b + 16} textAnchor="middle" fontSize={11} fill="#776e68">{v}</text>)}
        {[1, 2, 3, 4, 5].map(v => <text key={`g${v}`} x={pad.l - 10} y={cy(v) + 4} textAnchor="end" fontSize={11} fill="#776e68">{v}</text>)}
        <text x={(pad.l + W - pad.r) / 2} y={H - 6} textAnchor="middle" fontSize={11} fontWeight={600} fill="#776e68">Urgência →</text>
        <text transform={`translate(12 ${(pad.t + H - pad.b) / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fontWeight={600} fill="#776e68">Gravidade →</text>
        {[...ranked].reverse().map(problem => {
          const index = ranked.indexOf(problem);
          const key = `${problem.g}-${problem.u}`;
          const k = seen.get(key) ?? 0; seen.set(key, k + 1);
          const x = cx(problem.u) + (k % 3 - (k > 0 ? 1 : 0)) * 18, y = cy(problem.g) - Math.floor(k / 3) * 18;
          const sev = severity(problem.score);
          const r = 9 + problem.t * 3;
          const on = open === problem.id;
          return (
            <g key={problem.id} role="button" tabIndex={0} onClick={() => onPick(problem.id)} onKeyDown={e => { if (e.key === "Enter") onPick(problem.id); }} className="cursor-pointer outline-none">
              <title>{`${index + 1}º ${problem.title}\nGravidade ${problem.g} · Urgência ${problem.u} · Tendência ${problem.t} · nota ${problem.score}`}</title>
              <circle cx={x} cy={y} r={r} fill={C[sev.tone].color} fillOpacity={0.88} stroke={on ? "#2a2622" : "#fff"} strokeWidth={on ? 3.5 : 2} />
              <text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff">{index + 1}</text>
            </g>
          );
        })}
      </svg>
      <div className="space-y-3">
        <p className="text-sm leading-6 text-[#4a433e]">Cada bolha é um problema, numerada pela ordem da nota. <strong>Quanto maior a bolha, mais rápido ele piora</strong> se nada for feito.</p>
        <ul className="space-y-1.5">
          {ranked.slice(0, 5).map((p, i) => { const z = zoneOf(p.g, p.u); return (
            <li key={p.id}><button type="button" onClick={() => onPick(p.id)} className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-sm hover:bg-[#faf8f5] ${open === p.id ? "bg-[#faf8f5]" : ""}`}>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: C[severity(p.score).tone].color }}>{i + 1}</span>
              <span className="min-w-0 flex-1 truncate">{p.title}</span>
              <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide" style={{ background: C[z.tone].bg, color: C[z.tone].color }}>{z.label}</span>
            </button></li>
          ); })}
        </ul>
      </div>
    </div>
  );
}

/* Ishikawa --------------------------------------------------------------------------------- */

export function IshikawaTab({ data, update, readOnly }: TabProps) {
  const ranked = rankProblems(data.problems);
  const [selected, setSelected] = useState<string>(ranked[0]?.id ?? "");
  const problemId = ranked.some(p => p.id === selected) ? selected : ranked[0]?.id ?? "";
  const problem = ranked.find(p => p.id === problemId);
  const causes = data.ishikawa.find(d => d.problemId === problemId)?.causes ?? [];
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

  if (!problem) return <Section guide="ishikawa"><Empty>Cadastre problemas na prioridade dos problemas (GUT) para analisar as causas.</Empty></Section>;
  const roots = causes.filter(c => c.isRoot);
  const busiest = [...ISHIKAWA_CATEGORIES].map(c => ({ ...c, n: causes.filter(x => x.category === c.id).length })).sort((a, b) => b.n - a.n)[0];

  const bone = (category: (typeof ISHIKAWA_CATEGORIES)[number], position: "top" | "bottom") => {
    const list = causes.filter(c => c.category === category.id);
    return (
      <div key={category.id} className={`flex flex-col ${position === "top" ? "" : "flex-col-reverse"}`}>
        <div className="flex-1 rounded-2xl border border-[#2a2622]/10 bg-white p-3">
          <div className="flex items-center justify-between gap-2" title={category.hint}>
            <p className="text-sm font-semibold">{category.label}</p>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${list.length ? "bg-[#2a2622] text-white" : "bg-[#f1e8e1] text-[#9b8f87]"}`}>{list.length}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {list.map(cause => (
              <span key={cause.id} className={`group inline-flex max-w-full items-start gap-1 rounded-xl px-2.5 py-1.5 text-xs leading-4 ${cause.isRoot ? "bg-[#a65e3f] font-semibold text-white" : "bg-[#f3efeb] text-[#2a2622]"}`}>
                <button type="button" disabled={readOnly} onClick={() => setCauses(l => l.map(c => c.id === cause.id ? { ...c, isRoot: !c.isRoot } : c))} title={cause.isRoot ? "Causa-raiz (clique para desmarcar)" : "Marcar como causa-raiz"} className="flex items-start gap-1 text-left disabled:cursor-default">
                  {cause.isRoot && <Target className="mt-px h-3.5 w-3.5 shrink-0" />}<span>{cause.text}</span>
                </button>
                {!readOnly && <button type="button" aria-label="Remover causa" onClick={() => setCauses(l => l.filter(c => c.id !== cause.id))} className="opacity-40 hover:opacity-100"><X className="h-3 w-3" /></button>}
              </span>
            ))}
          </div>
          {!readOnly && <form className="mt-2" onSubmit={event => { event.preventDefault(); addCause(category.id); }}><input value={drafts[category.id] ?? ""} onChange={e => setDrafts(prev => ({ ...prev, [category.id]: e.target.value }))} placeholder="+ causa (Enter)" className="w-full rounded-lg border border-dashed border-[#2a2622]/15 bg-transparent px-2 py-1 text-xs outline-none focus:border-[#a65e3f]" /></form>}
        </div>
        <span className="mx-auto h-4 w-[3px] bg-[#2a2622]/70" aria-hidden />
      </div>
    );
  };

  return (
    <Section guide="ishikawa" description="Clique numa causa para marcá-la como causa-raiz: é nela que a empresa consegue agir. Causas-raiz viram sugestões no mapa de oportunidades.">
      <div className="space-y-5">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Problema analisado">
          {ranked.map((p, i) => (
            <button key={p.id} type="button" role="tab" aria-selected={p.id === problemId} onClick={() => setSelected(p.id)} title={p.title}
              className={`max-w-[18rem] truncate rounded-full px-3.5 py-2 text-xs font-semibold transition ${p.id === problemId ? "bg-[#2a2622] text-white" : "bg-[#f1e8e1] text-[#4a433e] hover:bg-[#eadfd6]"}`}>{i + 1}º {p.title} · {p.score}</button>
          ))}
        </div>
        <Reading title={roots.length ? <>Resolver primeiro: <span className="text-[#E8B9A0]">{roots.map(r => r.text).join(" · ")}</span></> : causes.length ? "Marque as causas-raiz: são elas que viram projeto." : "Comece listando por que o problema acontece, em cada área."}
          aside={<div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-white/10 p-3"><p className="font-serif text-3xl">{causes.length}</p><p className="text-[11px] text-white/70">causas</p></div>
            <div className="rounded-2xl bg-white/10 p-3"><p className="font-serif text-3xl text-[#E8B9A0]">{roots.length}</p><p className="text-[11px] text-white/70">causa(s)-raiz</p></div>
            <div className="rounded-2xl bg-white/10 p-3"><p className="truncate pt-1.5 text-sm font-semibold">{busiest.n ? busiest.label : "—"}</p><p className="mt-1 text-[11px] text-white/70">área com mais causas</p></div>
          </div>} />
        <div className="grid items-center gap-3 lg:grid-cols-[minmax(0,1fr)_13rem]">
          <div>
            <div className="grid gap-3 md:grid-cols-3">{ISHIKAWA_CATEGORIES.slice(0, 3).map(c => bone(c, "top"))}</div>
            <div className="flex items-center" aria-hidden><span className="h-[4px] flex-1 rounded-full bg-[#2a2622]" /><span className="h-0 w-0 border-y-[9px] border-l-[14px] border-y-transparent border-l-[#2a2622]" /></div>
            <div className="grid gap-3 md:grid-cols-3">{ISHIKAWA_CATEGORIES.slice(3).map(c => bone(c, "bottom"))}</div>
          </div>
          <div className="rounded-[1.5rem] p-4 text-white" style={{ background: C.red.color }}>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/75">Efeito</p>
            <p className="mt-1 font-serif text-lg leading-snug">{problem.title}</p>
            <p className="mt-2 text-xs text-white/75">Nota GUT {problem.score}</p>
          </div>
        </div>
      </div>
    </Section>
  );
}

/* Produtos e serviços (base da BCG e da GE) ------------------------------------------------- */

function newOffering(): Offering {
  return { id: newId(), name: "Novo produto/serviço", revenue: 0, marketGrowth: 0, relativeShare: 1, attractiveness: {}, strength: {}, notes: "" };
}

/** Lista compacta para cadastrar quando ainda não há produtos (usada pela GE). */
export function OfferingsEditor({ data, update, readOnly }: TabProps) {
  return (
    <Section eyebrow="Base para produtos e investimentos" title="Seus produtos e serviços" description="Cadastro único que alimenta a BCG e a GE-McKinsey."
      actions={!readOnly && <AddButton onClick={() => update(d => ({ ...d, offerings: [...d.offerings, newOffering()] }))}>Produto/serviço</AddButton>}>
      {!data.offerings.length ? <Empty>Cadastre as linhas de produto ou serviço que a sessão revelou.</Empty> : (
        <ul className="space-y-2">{data.offerings.map(o => <li key={o.id} className="flex gap-2"><TextField value={o.name} onChange={name => update(patchItem("offerings", o.id, { name }))} readOnly={readOnly} /><DeleteButton readOnly={readOnly} onClick={() => update(removeItem("offerings", o.id))} /></li>)}</ul>
      )}
    </Section>
  );
}

const BCG: Record<BcgQuadrant, { tone: Tone; short: string }> = {
  estrela: { tone: "accent", short: "Crescer" },
  vaca: { tone: "green", short: "Gera caixa" },
  interrogacao: { tone: "blue", short: "Decidir" },
  abacaxi: { tone: "gray", short: "Rever" },
};
const BCG_ORDER: BcgQuadrant[] = ["estrela", "interrogacao", "vaca", "abacaxi"];

export function BcgTab({ data, update, readOnly }: TabProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const threshold = data.bcgGrowthThreshold;
  const items = data.offerings.map(o => ({ ...o, q: bcgQuadrant(o, threshold) }));
  const selected = items.find(o => o.id === picked) ?? null;
  const total = items.reduce((sum, o) => sum + o.revenue, 0);
  const byQ = Object.fromEntries(BCG_ORDER.map(q => { const list = items.filter(o => o.q === q); const rev = list.reduce((s, o) => s + o.revenue, 0); return [q, { count: list.length, rev, share: total ? rev / total : 0 }]; })) as Record<BcgQuadrant, { count: number; rev: number; share: number }>;
  const lead = [...BCG_ORDER].sort((a, b) => byQ[b].rev - byQ[a].rev)[0];
  const add = () => { const o = newOffering(); update(d => ({ ...d, offerings: [...d.offerings, o] })); setPicked(o.id); };

  const w = 640, h = 400, pad = { l: 52, r: 16, t: 16, b: 42 };
  const maxGrowth = Math.max(30, ...items.map(o => o.marketGrowth + 5));
  const minGrowth = Math.min(-5, ...items.map(o => o.marketGrowth - 5));
  const x = (share: number) => { const v = Math.log10(Math.min(10, Math.max(0.1, share || 0.1))); return pad.l + ((1 - v) / 2) * (w - pad.l - pad.r); };
  const y = (growth: number) => pad.t + ((maxGrowth - growth) / (maxGrowth - minGrowth)) * (h - pad.t - pad.b);
  const maxRevenue = Math.max(1, ...items.map(o => o.revenue));
  const r = (revenue: number) => 12 + Math.sqrt(revenue / maxRevenue) * 26;
  const midX = x(1), midY = y(threshold);
  const areas: Array<[BcgQuadrant, number, number, number, number]> = [
    ["estrela", pad.l, pad.t, midX - pad.l, midY - pad.t], ["interrogacao", midX, pad.t, w - pad.r - midX, midY - pad.t],
    ["vaca", pad.l, midY, midX - pad.l, h - pad.b - midY], ["abacaxi", midX, midY, w - pad.r - midX, h - pad.b - midY],
  ];
  const warnings = [
    !byQ.estrela.count && !byQ.interrogacao.count && items.length > 0 ? "Nenhum produto em mercado que cresce: o portfólio precisa de renovação." : "",
    byQ.abacaxi.share >= 0.2 ? `${Math.round(byQ.abacaxi.share * 100)}% da receita está em produtos para rever.` : "",
    byQ.vaca.share >= 0.6 ? "A empresa depende muito de produtos maduros: use o caixa deles para financiar o próximo crescimento." : "",
  ].filter(Boolean);

  return (
    <Section guide="bcg" description="Cada bolha é um produto ou serviço; o tamanho é a receita. Clique numa bolha para editar." actions={!readOnly && <AddButton onClick={add}>Produto/serviço</AddButton>}>
      {!items.length ? <Empty>Cadastre os produtos e serviços para ver onde cada um está.</Empty> : (
        <div className="space-y-5">
          <Reading title={total ? <>{Math.round(byQ[lead].share * 100)}% da receita vem de <span className="text-[#E8B9A0]">{BCG_LABELS[lead].label.toLowerCase()}{byQ[lead].count > 1 ? "s" : ""}</span>.</> : "Informe a receita de cada produto para ver de onde vem o dinheiro."}
            aside={total > 0 && <div>
              <div className="flex h-4 overflow-hidden rounded-full">{BCG_ORDER.filter(q => byQ[q].share > 0).map(q => <span key={q} title={`${BCG_LABELS[q].label}: ${Math.round(byQ[q].share * 100)}%`} className="border-r-2 border-[#2a2622] last:border-0" style={{ width: `${byQ[q].share * 100}%`, background: C[BCG[q].tone].color }} />)}</div>
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">{BCG_ORDER.map(q => <span key={q} className="flex items-center gap-1.5 text-white/80"><span className="h-2 w-2 rounded-full" style={{ background: C[BCG[q].tone].color }} />{BCG_LABELS[q].label} · {Math.round(byQ[q].share * 100)}%</span>)}</div>
            </div>}>
            {warnings.length ? warnings.map(text => <p key={text}>{text}</p>) : total > 0 && <p>{BCG_LABELS[lead].action}</p>}
          </Reading>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div>
              <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Matriz BCG">
                {areas.map(([q, ax, ay, aw, ah]) => aw > 0 && ah > 0 && <rect key={q} x={ax} y={ay} width={aw} height={ah} fill={C[BCG[q].tone].bg} />)}
                <line x1={midX} x2={midX} y1={pad.t} y2={h - pad.b} stroke="#fff" strokeWidth={3} />
                <line x1={pad.l} x2={w - pad.r} y1={midY} y2={midY} stroke="#fff" strokeWidth={3} />
                {areas.map(([q, ax, ay, aw, ah], i) => aw > 60 && ah > 24 && (
                  <text key={q} x={i % 2 ? ax + aw - 10 : ax + 10} y={i < 2 ? ay + 18 : ay + ah - 10} textAnchor={i % 2 ? "end" : "start"} fontSize={11} fontWeight={700} fill={C[BCG[q].tone].color} letterSpacing={1.2}>{`${BCG_LABELS[q].label.toUpperCase()} · ${byQ[q].count}`}</text>
                ))}
                {[0.1, 0.3, 1, 3, 10].map(tick => <text key={tick} x={x(tick)} y={h - pad.b + 16} textAnchor="middle" fontSize={11} fill="#776e68">{String(tick).replace(".", ",")}×</text>)}
                <text x={(pad.l + w - pad.r) / 2} y={h - 6} textAnchor="middle" fontSize={11} fontWeight={600} fill="#776e68">← líder · Participação relativa · seguidor →</text>
                {[minGrowth, threshold, maxGrowth].map(tick => <text key={tick} x={pad.l - 8} y={y(tick) + 4} textAnchor="end" fontSize={11} fill="#776e68">{Math.round(tick)}%</text>)}
                <text transform={`translate(13 ${(pad.t + h - pad.b) / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fontWeight={600} fill="#776e68">Crescimento do mercado</text>
                {[...items].sort((a, b) => b.revenue - a.revenue).map(o => {
                  const cx = x(o.relativeShare), cy = y(o.marketGrowth), rr = r(o.revenue), on = o.id === selected?.id;
                  return (
                    <g key={o.id} role="button" tabIndex={0} onClick={() => setPicked(o.id)} onKeyDown={e => { if (e.key === "Enter") setPicked(o.id); }} className="cursor-pointer outline-none">
                      <title>{`${o.name} — ${BCG_LABELS[o.q].label}\nCrescimento ${o.marketGrowth}% · participação ${o.relativeShare}× · receita ${formatBRL(o.revenue)}`}</title>
                      <circle cx={cx} cy={cy} r={rr} fill={C[BCG[o.q].tone].color} fillOpacity={0.9} stroke={on ? "#2a2622" : "#fff"} strokeWidth={on ? 4 : 2} />
                      <text x={cx} y={cy - rr - 6} textAnchor="middle" fontSize={12} fontWeight={700} fill="#2a2622">{o.name.length > 28 ? `${o.name.slice(0, 27)}…` : o.name}</text>
                    </g>
                  );
                })}
              </svg>
              <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-[#776e68]">Mercado de crescimento alto a partir de
                <input type="number" value={threshold} disabled={readOnly} onChange={e => update(d => ({ ...d, bcgGrowthThreshold: Number(e.target.value) || 0 }))} className="w-14 rounded-lg border border-[#2a2622]/15 bg-white px-2 py-0.5 text-xs" />% ao ano.</p>
            </div>
            <div className="space-y-3">
              {selected ? (
                <aside className="space-y-3 rounded-[1.5rem] border-2 p-4" style={{ borderColor: C[BCG[selected.q].tone].color }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ background: C[BCG[selected.q].tone].bg, color: C[BCG[selected.q].tone].color }}>{BCG_LABELS[selected.q].label} · {BCG[selected.q].short}</span>
                    <DeleteButton readOnly={readOnly} onClick={() => { update(removeItem("offerings", selected.id)); setPicked(null); }} />
                  </div>
                  <TextField value={selected.name} onChange={name => update(patchItem("offerings", selected.id, { name }))} readOnly={readOnly} className="font-semibold" />
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.1em] text-[#776e68]">Receita/ano R$</span><NumberField value={selected.revenue} min={0} onChange={revenue => update(patchItem("offerings", selected.id, { revenue }))} readOnly={readOnly} /></label>
                    <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.1em] text-[#776e68]">Crescimento %</span><NumberField value={selected.marketGrowth} onChange={marketGrowth => update(patchItem("offerings", selected.id, { marketGrowth }))} readOnly={readOnly} /></label>
                    <label className="block" title="Sua participação ÷ a do maior concorrente (1,0 = empate)"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.1em] text-[#776e68]">Participação ×</span><NumberField value={selected.relativeShare} min={0} step="0.1" onChange={relativeShare => update(patchItem("offerings", selected.id, { relativeShare }))} readOnly={readOnly} /></label>
                  </div>
                  <p className="rounded-2xl p-3 text-sm leading-6" style={{ background: C[BCG[selected.q].tone].bg }}><span className="font-semibold" style={{ color: C[BCG[selected.q].tone].color }}>O que fazer: </span>{BCG_LABELS[selected.q].action}</p>
                  <AreaField value={selected.notes} onChange={notes => update(patchItem("offerings", selected.id, { notes }))} readOnly={readOnly} rows={1} placeholder="Fonte das estimativas" />
                </aside>
              ) : <p className="rounded-2xl border border-dashed border-[#2a2622]/15 bg-[#faf8f5] p-4 text-center text-sm text-[#776e68]">Clique numa bolha ou num item da lista para ver o que fazer com ele.</p>}
              <ul className="space-y-1.5">
                {[...items].sort((a, b) => b.revenue - a.revenue).map(o => (
                  <li key={o.id}><button type="button" onClick={() => setPicked(o.id)} className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition ${o.id === selected?.id ? "bg-[#2a2622] text-white" : "hover:bg-[#faf8f5]"}`}>
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: C[BCG[o.q].tone].color }} /><span className="min-w-0 flex-1 truncate font-medium">{o.name}</span>
                    <span className={`text-xs ${o.id === selected?.id ? "text-white/70" : "text-[#776e68]"}`}>{total ? `${Math.round((o.revenue / total) * 100)}%` : ""}</span>
                  </button></li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}

const GE: Record<GeStrategy, { tone: Tone; short: string }> = { investir: { tone: "green", short: "Investir" }, seletividade: { tone: "amber", short: "Seletividade" }, colher: { tone: "gray", short: "Colher" } };
/** Afasta bolinhas que cairiam umas sobre as outras (posições em %). */
function spread<T extends { x: number; y: number }>(points: T[]) {
  const placed: T[] = [];
  for (const p of points) {
    let { x, y } = p, tries = 0;
    while (placed.some(q => Math.hypot(q.x - x, q.y - y) < 7) && tries < 8) { x = Math.min(95, x + 6); tries++; if (x >= 95) { x = p.x; y = Math.min(95, y + 6); } }
    placed.push({ ...p, x, y });
  }
  return placed;
}
const geCell = (a: number, s: number): GeStrategy => { const t = a + s; return t >= 3 ? "investir" : t === 2 ? "seletividade" : "colher"; };

export function GeTab(props: TabProps) {
  const { data, update, readOnly } = props;
  const [open, setOpen] = useState<string | null>(null);
  const evaluations = data.offerings.map((offering, i) => ({ offering, ge: geEvaluation(offering), n: i + 1 }));
  const setFactor = (offeringId: string, axis: "attractiveness" | "strength", factor: string, value: number) => update(d => ({ ...d, offerings: d.offerings.map(o => o.id === offeringId ? { ...o, [axis]: { ...o[axis], [factor]: value } } : o) }));
  const of = (strategy: GeStrategy) => evaluations.filter(e => e.ge.strategy === strategy);
  const incomplete = evaluations.filter(e => !e.ge.strategy).length;
  /** Posição em % dentro da faixa certa (alta, média, baixa), sem cair na divisa entre casas. */
  const pos = (v: number) => {
    const bands: Array<[number, number]> = [[3.67, 5], [2.34, 3.67], [1, 2.34]];
    const idx = v >= 3.67 ? 0 : v >= 2.34 ? 1 : 2;
    const [lo, hi] = bands[idx];
    const f = Math.min(0.8, Math.max(0.2, (hi - v) / (hi - lo)));
    return ((idx + f) / 3) * 100;
  };
  if (!data.offerings.length) return <div className="space-y-5"><OfferingsEditor {...props} /><Section guide="ge"><Empty>Cadastre produtos e serviços para avaliar.</Empty></Section></div>;
  return (
    <Section guide="ge" description="Dê notas de 1 a 5 ao mercado e à força da empresa em cada produto. A posição mostra onde colocar dinheiro.">
      <div className="space-y-5">
        <Reading title={of("investir").length ? <>Coloque recursos em <span className="text-[#E8B9A0]">{of("investir").map(e => e.offering.name).join(", ")}</span>.</> : "Nenhum produto pede investimento forte ainda."}
          aside={<div className="grid grid-cols-3 gap-2">{(["investir", "seletividade", "colher"] as const).map(s => <div key={s} className="rounded-2xl bg-white/10 p-3 text-center"><p className="font-serif text-3xl" style={{ color: s === "investir" ? "#8FD1AE" : s === "seletividade" ? "#F2C98A" : "#fff" }}>{of(s).length}</p><p className="text-[11px] text-white/70">{GE[s].short}</p></div>)}</div>}>
          {of("colher").length > 0 && <p>Tirar o pé (só manter o caixa): {of("colher").map(e => e.offering.name).join(", ")}.</p>}
          {incomplete > 0 && <p>{incomplete} produto(s) com notas incompletas.</p>}
        </Reading>
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div>
            <div className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-2">
              <span className="flex items-center justify-center text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]"><span className="rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">menos ← Mercado atrativo → mais</span></span>
              <div className="relative aspect-square">
                <div className="grid h-full grid-cols-3 grid-rows-3 gap-1">
                  {[2, 1, 0].flatMap(a => [2, 1, 0].map(s => { const st = geCell(a, s); return <div key={`${a}-${s}`} className="rounded-xl" style={{ background: C[GE[st].tone].bg }}><span className="block p-1.5 text-[9px] font-bold uppercase tracking-wider" style={{ color: C[GE[st].tone].color }}>{GE[st].short}</span></div>; }))}
                </div>
                {spread(evaluations.filter(e => e.ge.attractiveness !== null && e.ge.strength !== null).map(e => ({ e, x: Math.min(94, Math.max(6, pos(e.ge.strength!))), y: Math.min(94, Math.max(6, pos(e.ge.attractiveness!))) }))).map(({ e, x, y }) => (
                  <button key={e.offering.id} type="button" onClick={() => setOpen(e.offering.id)} title={`${e.offering.name}: mercado ${e.ge.attractiveness!.toFixed(1)}, força ${e.ge.strength!.toFixed(1)}`}
                    className={`absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-xs font-bold text-white shadow ${open === e.offering.id ? "ring-[3px] ring-[#2a2622] ring-offset-2" : ""}`}
                    style={{ left: `${x}%`, top: `${y}%`, background: C[GE[e.ge.strategy!].tone].color }}>{e.n}</button>
                ))}
              </div>
            </div>
            <p className="ml-[1.75rem] mt-1.5 text-center text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">forte ← Força da empresa → fraca</p>
          </div>
          <ul className="space-y-2">
            {evaluations.map(({ offering, ge, n }) => {
              const tone = ge.strategy ? GE[ge.strategy].tone : "gray";
              const isOpen = open === offering.id;
              return (
                <li key={offering.id} className={`rounded-2xl border bg-white ${isOpen ? "border-[#2a2622]/25 shadow-sm" : "border-[#2a2622]/10"}`}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : offering.id)} aria-expanded={isOpen} className="flex w-full items-center gap-3 p-3 text-left">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: C[tone].color }}>{n}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2"><span className="truncate font-semibold">{offering.name}</span><span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: C[tone].bg, color: C[tone].color }}>{ge.strategy ? GE_LABELS[ge.strategy].label : "Notas incompletas"}</span></span>
                      <span className="mt-2 grid grid-cols-2 gap-3 text-[11px] text-[#6b625c]">
                        {([["Mercado", ge.attractiveness], ["Força", ge.strength]] as const).map(([label, v]) => <span key={label}><span className="flex justify-between"><span>{label}</span><span className="font-semibold">{v ? v.toFixed(1).replace(".", ",") : "—"}</span></span><span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-[#f1e8e1]"><span className="block h-full rounded-full" style={{ width: `${((v ?? 0) / 5) * 100}%`, background: C[tone].color }} /></span></span>)}
                      </span>
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-[#6b625c] transition ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                  {isOpen && (
                    <div className="grid gap-4 border-t border-[#2a2622]/10 bg-[#faf8f5]/60 p-4 sm:grid-cols-2">
                      {([["attractiveness", "Mercado atrativo", GE_ATTRACTIVENESS_FACTORS], ["strength", "Força da empresa", GE_STRENGTH_FACTORS]] as const).map(([axis, label, factors]) => (
                        <div key={axis}><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">{label}</p>{factors.map(f => <div key={f.id} className="mb-1.5 flex items-center justify-between gap-2 text-xs"><span className="text-[#4a433e]">{f.label}</span><ScorePicker value={offering[axis][f.id] ?? 0} onChange={v => setFactor(offering.id, axis, f.id, v)} readOnly={readOnly} /></div>)}</div>
                      ))}
                      {ge.strategy && <p className="text-sm leading-6 sm:col-span-2"><span className="font-semibold" style={{ color: C[tone].color }}>O que fazer: </span>{GE_LABELS[ge.strategy].action}</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/* Ansoff ----------------------------------------------------------------------------------- */

const ANSOFF_TONE: Record<AnsoffStrategy, Tone> = { penetracao: "green", desenvolvimento_produto: "amber", desenvolvimento_mercado: "amber", diversificacao: "red" };

export function AnsoffTab({ data, update, readOnly }: TabProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const cells: Array<{ product: AnsoffMove["product"]; market: AnsoffMove["market"] }> = [{ product: "atual", market: "novo" }, { product: "novo", market: "novo" }, { product: "atual", market: "atual" }, { product: "novo", market: "atual" }];
  const add = (product: AnsoffMove["product"], market: AnsoffMove["market"]) => { const id = newId(); update(d => ({ ...d, ansoff: [...d.ansoff, { id, title: "Novo caminho de crescimento", product, market, notes: "" }] })); setEditing(id); };
  const byRisk = [1, 2, 3].map(level => data.ansoff.filter(m => ANSOFF_LABELS[ansoffStrategy(m)].riskLevel === level).length);
  const avg = data.ansoff.length ? data.ansoff.reduce((s, m) => s + ANSOFF_LABELS[ansoffStrategy(m)].riskLevel, 0) / data.ansoff.length : 0;
  const reading = !data.ansoff.length ? "Registre por onde a empresa pode crescer: mais do mesmo, produto novo, público novo ou os dois."
    : byRisk[2] > byRisk[0] ? "A maior parte dos caminhos é de risco alto: teste em pequena escala antes de investir."
    : !byRisk[0] ? "Nenhum caminho para vender mais do mesmo ao mesmo público: costuma ser o crescimento mais barato."
    : "Bom equilíbrio: comece pelo caminho de menor risco e use o resultado para financiar os outros.";
  return (
    <Section guide="ansoff" description="Quanto mais longe do canto “produto atual + mercado atual”, maior o risco. Cada caminho vira sugestão no mapa de oportunidades.">
      <div className="space-y-5">
        <Reading title={reading}
          aside={data.ansoff.length > 0 && <div>
            <div className="flex items-end justify-between text-xs text-white/75"><span>Risco médio</span><span className="font-serif text-2xl text-white">{avg <= 1.5 ? "Baixo" : avg <= 2.3 ? "Moderado" : "Alto"}</span></div>
            <div className="relative mt-2 h-3 rounded-full" style={{ background: `linear-gradient(90deg, ${C.green.color}, ${C.amber.color}, ${C.red.color})` }}><span className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#2a2622]" style={{ left: `${((avg - 1) / 2) * 100}%` }} /></div>
            <div className="mt-2 flex justify-between text-[11px] text-white/70"><span>{byRisk[0]} baixo</span><span>{byRisk[1]} moderado</span><span>{byRisk[2]} alto</span></div>
          </div>} />
        <Matrix2x2 cols={["Produto atual", "Produto novo"]} rows={["Mercado novo", "Mercado atual"]} cells={cells.map(cell => {
              const strategy = ansoffStrategy(cell);
              const tone = ANSOFF_TONE[strategy];
              const moves = data.ansoff.filter(m => m.product === cell.product && m.market === cell.market);
              return (
                <div key={`${cell.product}-${cell.market}`} className="flex flex-col rounded-2xl p-3.5" style={{ background: C[tone].bg }}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-serif text-lg leading-tight" style={{ color: C[tone].color }}>{ANSOFF_LABELS[strategy].label}</p>
                    <Meter value={ANSOFF_LABELS[strategy].riskLevel} max={3} color={C[tone].color} label="Risco" />
                  </div>
                  <ul className="mt-2.5 space-y-1.5">
                    {moves.map(move => (
                      <li key={move.id} className="rounded-xl bg-white">
                        {editing === move.id && !readOnly ? (
                          <div className="space-y-1.5 p-2.5">
                            <div className="flex gap-1"><TitleField value={move.title} onChange={title => update(patchItem("ansoff", move.id, { title }))} className="font-semibold" /><DeleteButton onClick={() => update(removeItem("ansoff", move.id))} /></div>
                            <AreaField value={move.notes} onChange={notes => update(patchItem("ansoff", move.id, { notes }))} rows={2} placeholder="Como, para quem, com que evidência" />
                            <button type="button" onClick={() => setEditing(null)} className="text-xs font-semibold text-[#a65e3f]">Pronto</button>
                          </div>
                        ) : (
                          <button type="button" onClick={() => setEditing(move.id)} className="block w-full p-2.5 text-left">
                            <span className="block text-sm font-semibold leading-5">{move.title}</span>
                            {move.notes && <span className="mt-0.5 line-clamp-2 block text-xs leading-5 text-[#6b625c]">{move.notes}</span>}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {!readOnly && <button type="button" onClick={() => add(cell.product, cell.market)} className="mt-2 inline-flex items-center gap-1 self-start rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-white/70" style={{ color: C[tone].color }}><Plus className="h-3.5 w-3.5" /> Caminho</button>}
                </div>
              );
            })} />
      </div>
    </Section>
  );
}

/* RFM -------------------------------------------------------------------------------------- */

const RFM_TONE: Record<RfmSegmentId, Tone> = { campeoes: "green", leais: "green", potenciais: "blue", novos: "blue", nao_perder: "red", em_risco: "red", atencao: "amber", hibernando: "gray", perdidos: "gray" };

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
  const segments = [...rfm.segments].sort((a, b) => b.revenue - a.revenue);
  const top = segments[0];
  const atRisk = rfm.segments.filter(s => s.id === "em_risco" || s.id === "nao_perder");
  const atRiskShare = atRisk.reduce((sum, s) => sum + s.revenueShare, 0);
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  const importer = !readOnly && (
    <div className="rounded-2xl border border-[#2a2622]/10 bg-[#faf8f5] p-4">
      <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Cole da planilha ou envie um CSV · código ; dias desde a última compra ; nº de compras ; valor total</p>
      <AreaField value={raw} onChange={setRaw} rows={3} placeholder={"C001;12;8;4.850,00\nC002;190;1;320,00"} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => importText(raw)} disabled={!raw.trim()} className="rounded-full bg-[#2a2622] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">Calcular</button>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#2a2622]/15 bg-white px-3 py-2 text-xs font-semibold"><Upload className="h-3.5 w-3.5" /> Enviar CSV<input type="file" accept=".csv,.txt,.tsv" className="hidden" onChange={async event => { const file = event.target.files?.[0]; if (file) importText(await file.text()); event.target.value = ""; }} /></label>
        {data.rfmCustomers.length > 0 && <GhostButton onClick={() => update(d => ({ ...d, rfmCustomers: [] }))}>Limpar base</GhostButton>}
      </div>
      {errors.length > 0 && <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-800"><AlertTriangle className="mt-0.5 h-3.5 w-3.5" /> {errors.join(" ")}</p>}
      <p className="mt-2 text-[11px] text-[#776e68]">Use só códigos de cliente, nunca nome, CPF ou e-mail (LGPD).</p>
    </div>
  );

  return (
    <Section guide="rfm" description="Agrupa os clientes por quão recente, quão frequente e quanto compram, com a ação certa para cada grupo.">
      {!top ? <div className="space-y-4">{importer}<Empty>Nenhuma base de clientes analisada. Sem dados, esta matriz fica em branco: ela não é estimada.</Empty></div> : (
        <div className="space-y-5">
          <Reading title={<>O grupo <span className="text-[#E8B9A0]">{top.label}</span> reúne {pct(top.customerShare)} dos clientes e traz {pct(top.revenueShare)} da receita.</>}
            aside={<div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-white/10 p-3"><p className="font-serif text-2xl">{data.rfmCustomers.length}</p><p className="text-[11px] text-white/70">clientes</p></div>
              <div className="rounded-2xl bg-white/10 p-3"><p className="font-serif text-2xl">{formatBRL(rfm.totalRevenue / data.rfmCustomers.length).replace(/,\d+$/, "")}</p><p className="text-[11px] text-white/70">por cliente</p></div>
              <div className="rounded-2xl p-3" style={{ background: atRiskShare >= 0.15 ? "rgba(179,68,58,.35)" : "rgba(255,255,255,.1)" }}><p className="font-serif text-2xl">{pct(atRiskShare)}</p><p className="text-[11px] text-white/70">da receita em risco</p></div>
            </div>}>
            {atRiskShare >= 0.15 && <p>{pct(atRiskShare)} da receita está em clientes que estão se afastando: recuperar custa menos que conquistar.</p>}
          </Reading>
          <div className="flex flex-wrap gap-4 px-1 text-xs text-[#6b625c]"><span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-sm bg-[#d9cfc7]" />% dos clientes</span><span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-sm bg-[#2a2622]" />% da receita</span></div>
          <ul className="grid gap-2 md:grid-cols-2">
            {segments.map(segment => {
              const tone = RFM_TONE[segment.id];
              return (
                <li key={segment.id} className="rounded-2xl border-l-4 bg-white p-3.5 shadow-[0_0_0_1px_rgba(42,38,34,0.08)]" style={{ borderLeftColor: C[tone].color }}>
                  <div className="flex items-baseline justify-between gap-2"><p className="font-semibold" style={{ color: C[tone].color }}>{segment.label}</p><span className="text-xs text-[#776e68]">{segment.count} cliente(s) · {formatBRL(segment.revenue)}</span></div>
                  <div className="mt-2 space-y-1">
                    {([["clientes", segment.customerShare, "#d9cfc7"], ["receita", segment.revenueShare, C[tone].color]] as const).map(([label, v, color]) => (
                      <div key={label} className="flex items-center gap-2 text-[11px]"><span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#f5f0eb]"><span className="block h-full rounded-full" style={{ width: `${Math.max(2, v * 100)}%`, background: color }} /></span><span className="w-20 text-right text-[#4a433e]">{pct(v)} {label}</span></div>
                    ))}
                  </div>
                  <p className="mt-2 text-xs leading-5 text-[#4a433e]"><span className="font-semibold">Ação: </span>{segment.action}</p>
                </li>
              );
            })}
          </ul>
          {importer && <details className="group"><summary className="flex cursor-pointer list-none items-center gap-2 px-1 text-sm font-semibold text-[#6b625c]"><ChevronDown className="h-4 w-4 transition group-open:rotate-180" /> Atualizar a base de clientes</summary><div className="mt-3">{importer}</div></details>}
        </div>
      )}
    </Section>
  );
}

/* Plano de conteúdo ------------------------------------------------------------------------ */

const CONTENT_TONE: Record<ContentItem["quadrant"], Tone> = { entreter: "blue", inspirar: "accent", educar: "green", convencer: "amber" };

export function ContentTab({ data, update, readOnly }: TabProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const coverage = contentCoverage(data.content);
  const segments = computeRfm(data.rfmCustomers).segments;
  const add = (quadrant: ContentItem["quadrant"]) => { const id = newId(); update(d => ({ ...d, content: [...d.content, { id, title: "Nova pauta ou formato", quadrant, funnel: quadrant === "convencer" ? "decisao" : quadrant === "inspirar" ? "fidelizacao" : quadrant === "educar" ? "consideracao" : "descoberta", channel: "", frequency: "", objectiveId: "", rfmSegment: "" }] })); setEditing(id); };
  const objectiveOptions = [{ value: "", label: "Sem meta ligada" }, ...data.objectives.map((o, i) => ({ value: o.id, label: `O${i + 1} · ${o.title}` }))];
  const segmentOptions = [{ value: "", label: "Todos os clientes" }, ...(segments.length ? segments.map(s => ({ value: s.id, label: s.label })) : Object.entries(RFM_SEGMENTS).map(([id, s]) => ({ value: id, label: s.label })))];
  const maxStage = Math.max(1, ...FUNNEL_STAGES.map(s => coverage.byFunnel[s.id]));
  const gaps = [
    coverage.missingQuadrants.length ? `Falta conteúdo para ${coverage.missingQuadrants.join(", ").toLowerCase()}.` : "",
    data.content.length && coverage.missingStages.length ? `O funil está sem: ${coverage.missingStages.join(", ").toLowerCase()}.` : "",
    coverage.withoutObjective ? `${coverage.withoutObjective} conteúdo(s) sem meta ligada.` : "",
  ].filter(Boolean);
  const stageLabel = (id: string) => FUNNEL_STAGES.find(s => s.id === id)?.label ?? id;
  const byId = (id: string) => CONTENT_QUADRANTS.find(q => q.id === id)!;

  const quadrant = (id: ContentItem["quadrant"]) => {
    const q = byId(id), tone = CONTENT_TONE[id];
    const items = data.content.filter(item => item.quadrant === id);
    return (
      <div className="flex flex-col rounded-2xl p-3.5" style={{ background: C[tone].bg }}>
        <div className="flex items-baseline justify-between gap-2"><h3 className="font-serif text-xl" style={{ color: C[tone].color }}>{q.label}</h3><span className="font-serif text-2xl" style={{ color: C[tone].color }}>{items.length}</span></div>
        <p className="text-xs text-[#6b625c]">{q.hint}</p>
        <ul className="mt-2.5 space-y-1.5">
          {items.map(item => (
            <li key={item.id} className="rounded-xl bg-white">
              {editing === item.id && !readOnly ? (
                <div className="space-y-1.5 p-2.5">
                  <div className="flex gap-1"><TitleField value={item.title} onChange={title => update(patchItem("content", item.id, { title }))} className="font-semibold" /><DeleteButton onClick={() => update(removeItem("content", item.id))} /></div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    <SelectField value={item.funnel} onChange={funnel => update(patchItem("content", item.id, { funnel }))} options={FUNNEL_STAGES.map(s => ({ value: s.id, label: `Funil: ${s.label}` }))} />
                    <TextField value={item.channel} onChange={channel => update(patchItem("content", item.id, { channel }))} placeholder="Canal" />
                    <TextField value={item.frequency} onChange={frequency => update(patchItem("content", item.id, { frequency }))} placeholder="Frequência" />
                    <SelectField value={item.rfmSegment} onChange={rfmSegment => update(patchItem("content", item.id, { rfmSegment }))} options={segmentOptions} />
                    <SelectField value={item.objectiveId} onChange={objectiveId => update(patchItem("content", item.id, { objectiveId }))} options={objectiveOptions} className="sm:col-span-2" />
                  </div>
                  <button type="button" onClick={() => setEditing(null)} className="text-xs font-semibold text-[#a65e3f]">Pronto</button>
                </div>
              ) : (
                <button type="button" onClick={() => setEditing(item.id)} className="block w-full p-2.5 text-left">
                  <span className="block text-sm font-semibold leading-5">{item.title}</span>
                  <span className="mt-1 flex flex-wrap gap-1 text-[10px] font-semibold">
                    <span className="rounded-full px-2 py-0.5" style={{ background: C[tone].bg, color: C[tone].color }}>{stageLabel(item.funnel)}</span>
                    {item.channel && <span className="rounded-full bg-[#f3efeb] px-2 py-0.5 text-[#4a433e]">{item.channel}{item.frequency ? ` · ${item.frequency}` : ""}</span>}
                    {!item.objectiveId && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-900">sem meta</span>}
                  </span>
                </button>
              )}
            </li>
          ))}
        </ul>
        {!readOnly && <button type="button" onClick={() => add(id)} className="mt-2 inline-flex items-center gap-1 self-start rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-white/70" style={{ color: C[tone].color }}><Plus className="h-3.5 w-3.5" /> Formato</button>}
      </div>
    );
  };

  return (
    <Section guide="conteudo" description="Equilibre conteúdo que emociona e que explica, que atrai e que vende. Clique num conteúdo para editar.">
      <div className="space-y-5">
        <Reading title={!data.content.length ? "Ainda não há conteúdos planejados." : gaps.length ? gaps[0] : "Conteúdo equilibrado em todas as frentes e etapas do funil."}
          aside={<div className="space-y-1.5">
            {FUNNEL_STAGES.map((stage, i) => { const n = coverage.byFunnel[stage.id]; return (
              <div key={stage.id} className="mx-auto flex items-center justify-between rounded-lg px-3 py-1.5 text-xs" style={{ width: `${100 - i * 12}%`, background: n ? `rgba(232,185,160,${0.25 + (n / maxStage) * 0.6})` : "rgba(255,255,255,.08)", color: n ? "#2a2622" : "rgba(255,255,255,.6)" }}>
                <span className="font-semibold">{stage.label}</span><span className="font-serif text-base">{n || "vazio"}</span>
              </div>
            ); })}
          </div>}>
          {gaps.slice(1).map(text => <p key={text}>{text}</p>)}
        </Reading>
        <Matrix2x2 cols={["Atrai", "Converte"]} rows={["Emocional", "Racional"]} cells={[quadrant("entreter"), quadrant("inspirar"), quadrant("educar"), quadrant("convencer")]} />
      </div>
    </Section>
  );
}

export type { PlanData };
