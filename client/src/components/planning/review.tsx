import { REVIEW_FINDING_KINDS, REVIEW_KIND_INFO, REVIEW_KINDS, REVIEW_SUGGESTION_KINDS, type ReviewItem } from "@shared/diagnosticReview";
import { reviewSummary, type PlanData, type ReviewEntry } from "@shared/planning";
import { ChevronDown, MessageSquarePlus } from "lucide-react";
import { useMemo, useState } from "react";
import { AreaField, Empty, Label, Pill, Section, type TabProps } from "./ui";

const GENERAL_GROUPS = new Set(["geral", "perguntas", "lacunas"]);

/**
 * Questionário de validação do diagnóstico na sessão de clareza: tudo o que o relatório disse,
 * com um check (confere / efetivado) e uma observação por item.
 */
export function DiagnosticReviewSection({ data, update, readOnly, items }: TabProps & { items: ReviewItem[] }) {
  // Abre no que importa para a reunião: visão geral e as três primeiras prioridades. O resto fica em "Todos".
  const [filter, setFilter] = useState<"todos" | "prioridades" | "sem_check">("prioridades");
  const inMeeting = (item: ReviewItem) => item.dimensionId === "geral" || (item.priorityRank !== null && item.priorityRank <= 3);
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  const entries = data.diagnosticReview.entries;
  const summary = reviewSummary(data);
  const count = (kinds: readonly ReviewItem["kind"][]) => items.filter(i => kinds.includes(i.kind)).length;

  /** Grava todos os itens do relatório na primeira interação, preservando o que já foi marcado. */
  const withAll = (d: PlanData): PlanData => {
    const current = d.diagnosticReview.entries;
    const next: Record<string, ReviewEntry> = {};
    for (const item of items) {
      const saved = current[item.key];
      next[item.key] = { checked: saved?.checked ?? false, note: saved?.note ?? "", text: item.text.slice(0, 4000), kind: item.kind, dimensionId: item.dimensionId, dimensionTitle: item.dimensionTitle.slice(0, 120), priority: item.priorityRank !== null };
    }
    return { ...d, diagnosticReview: { ...d.diagnosticReview, entries: next } };
  };
  const setEntry = (key: string, patch: Partial<ReviewEntry>) => update(d => {
    const all = withAll(d);
    return { ...all, diagnosticReview: { ...all.diagnosticReview, entries: { ...all.diagnosticReview.entries, [key]: { ...all.diagnosticReview.entries[key], ...patch } } } };
  });

  const groups = useMemo(() => {
    const map = new Map<string, { title: string; score: number | null; rank: number | null; items: ReviewItem[] }>();
    for (const item of items) {
      if (filter === "prioridades" && !inMeeting(item)) continue;
      if (filter === "sem_check" && entries[item.key]?.checked) continue;
      const group = map.get(item.dimensionId) ?? { title: item.dimensionTitle, score: item.score, rank: item.priorityRank, items: [] };
      group.items.push(item);
      map.set(item.dimensionId, group);
    }
    return [...map.entries()];
  }, [items, filter, entries]);

  return (
    <Section eyebrow="Questionário da sessão" title="Validação do diagnóstico"
      description="O relatório exatamente como este cliente recebeu, com tudo o que foi ajustado na sua revisão: perfil, contexto, padrão central, suas observações, cada dimensão, perguntas estratégicas e lacunas. Marque o que confere e o que já foi feito desde a entrega; use a observação para complementar, corrigir ou registrar o que foi feito em parte. Abre nas prioridades da reunião (visão geral e as três primeiras prioridades); o restante fica em “Todos” para depois. As recomendações das prioridades que ainda não foram feitas aparecem como sugestão no mapa de oportunidades."
      actions={<div className="flex gap-1">{([["prioridades", `Prioridades (${items.filter(inMeeting).length})`], ["todos", `Todos (${items.length})`], ["sem_check", "Sem check"]] as const).map(([value, label]) => <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${filter === value ? "bg-[#2a2622] text-white" : "bg-[#f1e8e1] text-[#6b625c]"}`}>{label}</button>)}</div>}>
      {!items.length ? <Empty>O relatório deste diagnóstico não tem itens para validar.</Empty> : (
        <>
          <div className="mb-4 flex flex-wrap gap-2 text-xs">
            <Pill tone={summary.started ? "good" : "neutral"}>Leituras que conferem: {summary.confirmed} de {count(REVIEW_FINDING_KINDS)}</Pill>
            <Pill tone={summary.started ? "accent" : "neutral"}>Recomendações efetivadas: {summary.done} de {count(REVIEW_SUGGESTION_KINDS)}</Pill>
            <Pill>Sinais de avanço: {summary.signals.checked} de {count(["sinal"])}</Pill>
            <Pill>Perguntas discutidas: {summary.questions.checked} de {count(["pergunta"])}</Pill>
            <Pill>Observações: {summary.notes}</Pill>
          </div>
          {!groups.length ? <Empty>Nada neste filtro.</Empty> : (
            <div className="space-y-3">
              {groups.map(([dimensionId, group]) => (
                <details key={dimensionId} open={group.rank !== null || dimensionId === "geral" || filter !== "todos"} className="group rounded-2xl border border-[#2a2622]/10 bg-white">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-serif text-lg">{group.title}</span>
                      {group.rank !== null && <span className="rounded-full bg-[#2a2622] px-2.5 py-0.5 text-[11px] font-semibold text-white">Prioridade {group.rank}</span>}
                      {!GENERAL_GROUPS.has(dimensionId) && <span className="text-xs text-[#776e68]">{group.score === null ? "sem nota" : `nota ${group.score}/100`}</span>}
                    </span>
                    <span className="flex items-center gap-2 text-xs text-[#776e68]">{group.items.filter(i => entries[i.key]?.checked).length}/{group.items.length} marcados<ChevronDown className="h-4 w-4 transition group-open:rotate-180" /></span>
                  </summary>
                  <div className="space-y-4 border-t border-[#2a2622]/10 px-4 py-4">
                    {REVIEW_KINDS.map(kind => {
                      const list = group.items.filter(item => item.kind === kind);
                      if (!list.length) return null;
                      const info = REVIEW_KIND_INFO[kind];
                      return (
                        <div key={kind}>
                          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">{info.group}</p>
                          <p className="text-xs text-[#776e68]">{info.question}</p>
                          <ul className="mt-2 space-y-2">
                            {list.map(item => {
                              const entry = entries[item.key];
                              const checked = entry?.checked ?? false;
                              const note = entry?.note ?? "";
                              const showNote = openNotes[item.key] || Boolean(note);
                              return (
                                <li key={item.key} className={`rounded-xl border p-3 ${checked ? "border-emerald-200 bg-emerald-50/40" : "border-[#2a2622]/10"}`}>
                                  <div className="flex items-start gap-3">
                                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 pt-0.5 text-xs font-semibold">
                                      <input type="checkbox" className="h-4 w-4 accent-emerald-700" checked={checked} disabled={readOnly} onChange={event => setEntry(item.key, { checked: event.target.checked })} />
                                      <span className={checked ? "text-emerald-800" : "text-[#4a433e]"}>{info.check}</span>
                                    </label>
                                    <p className="min-w-0 flex-1 text-sm leading-6 text-[#4a433e]">{item.text}</p>
                                    {!readOnly && !showNote && <button type="button" onClick={() => setOpenNotes(prev => ({ ...prev, [item.key]: true }))} className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-[#a65e3f] hover:bg-[#f8eee8]"><MessageSquarePlus className="h-3.5 w-3.5" /> Observação</button>}
                                  </div>
                                  {showNote && <div className="mt-2 pl-[5.25rem] max-sm:pl-0"><AreaField value={note} rows={2} readOnly={readOnly} placeholder={info.notePlaceholder} onChange={value => setEntry(item.key, { note: value })} /></div>}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </details>
              ))}
            </div>
          )}
          <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
            <div><Label>Observação geral da validação</Label><AreaField value={data.diagnosticReview.generalNote} rows={3} readOnly={readOnly} placeholder="Mudanças no negócio desde o diagnóstico, informações novas ou o que o cliente quis destacar" onChange={generalNote => update(d => ({ ...withAll(d), diagnosticReview: { ...withAll(d).diagnosticReview, generalNote } }))} /></div>
            <label className={`flex items-center gap-2 rounded-2xl border p-3 text-sm font-semibold ${data.context.diagnosticValidated ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-[#2a2622]/15 bg-white"}`}>
              <input type="checkbox" className="h-4 w-4 accent-emerald-700" checked={data.context.diagnosticValidated} disabled={readOnly} onChange={event => update(d => ({ ...withAll(d), context: { ...d.context, diagnosticValidated: event.target.checked } }))} />
              Diagnóstico validado com o cliente
            </label>
          </div>
        </>
      )}
    </Section>
  );
}
