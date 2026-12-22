import {
  ORIGIN_LABELS, OBJECTIVE_PERSPECTIVES, OPPORTUNITY_QUADRANTS, PLAN_TIERS, SERVICE_MENU, planEndDate, tierAllows, actionSpan, approveInitiative, collectOpportunitySuggestions, formatBRL, initiativePriority,
  inheritedUrgency, newId, opportunityQuadrant, rankInitiatives, riskLevel, roadmapMonths, unapproveInitiative,
  type Action, type DiagnosticInput, type Initiative, type Opportunity, type OpportunityQuadrant, type PlanData,
} from "@shared/planning";
import { ArrowRight, Check, Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AddButton, AreaField, DeleteButton, Empty, GhostButton, Label, NumberField, OriginBadge, Pill, ScorePicker, Section, SelectField, TextField, TitleField, patchItem, removeItem, type TabProps } from "./ui";

/* Objetivos e indicadores ------------------------------------------- */

export function ObjectivesTab({ data, update, readOnly, diagnostic, period }: TabProps & { diagnostic?: DiagnosticInput }) {
  const tier = period ? PLAN_TIERS[period] : null;
  const maxObjectives = tier?.maxObjectives ?? 5;
  const maxKpis = tier?.maxKpisPerObjective ?? 3;
  const addObjective = () => update(d => ({ ...d, objectives: [...d.objectives, { id: newId(), title: "Novo objetivo estratégico", description: "", perspective: "clientes", dimensionIds: [], kpis: [] }] }));
  const objectiveInsights = data.insights.filter(i => i.type === "objetivo" && i.status !== "descartado");
  return (
    <div className="space-y-5">
      <Section eyebrow="Direção" title="Contexto estratégico" description="Missão e visão orientam a escolha dos objetivos. O horizonte define o tamanho do roadmap.">
        <div className="mb-4 max-w-md"><Label>Nome da empresa no plano e no relatório</Label><TextField value={data.context.displayName} onChange={displayName => update(d => ({ ...d, context: { ...d.context, displayName } }))} placeholder="Ex.: nome fantasia. Vazio usa o nome do cadastro" readOnly={readOnly} /></div>
        <div className="grid gap-4 md:grid-cols-2">
          <div><Label>Missão (por que a empresa existe)</Label><AreaField value={data.context.mission} onChange={mission => update(d => ({ ...d, context: { ...d.context, mission } }))} readOnly={readOnly} /></div>
          <div><Label>Visão (onde quer chegar no horizonte)</Label><AreaField value={data.context.vision} onChange={vision => update(d => ({ ...d, context: { ...d.context, vision } }))} readOnly={readOnly} /></div>
          <div><Label>Início do plano</Label><TextField type="date" value={data.context.startDate} onChange={startDate => update(d => ({ ...d, context: { ...d.context, startDate } }))} readOnly={readOnly} /></div>
          <div><Label>Horizonte (meses)</Label>{tier
            ? <p className="rounded-xl border border-[#2a2622]/10 bg-[#faf8f5] px-3 py-2 text-sm">{tier.months} meses · definido pelo prazo contratado ({tier.label})</p>
            : <SelectField value={String(data.context.horizonMonths)} onChange={v => update(d => ({ ...d, context: { ...d.context, horizonMonths: Number(v) } }))} options={["3", "6", "12"].map(v => ({ value: v, label: `${v} meses` }))} readOnly={readOnly} />}</div>
        </div>
      </Section>

      <Section guide="objetivos" description={tier ? `Plano ${tier.label}: até ${tier.maxObjectives} objetivo(s), com até ${tier.maxKpisPerObjective} indicador(es) cada, com linha de base, meta e prazo. Toda iniciativa aprovada precisa estar ligada a um objetivo.` : "Na sessão de clareza, alinhe os objetivos com o cliente (até cinco). Os indicadores e metas são detalhados depois da contratação, dentro do limite do prazo escolhido."}
        actions={!readOnly && <AddButton onClick={addObjective} disabled={data.objectives.length >= maxObjectives}>Objetivo</AddButton>}>
        {(objectiveInsights.length > 0 || !readOnly) && (
          <SessionObjectives items={objectiveInsights} readOnly={readOnly} canUse={data.objectives.length < maxObjectives}
            onUse={i => update(d => ({ ...d, objectives: [...d.objectives, { id: newId(), title: i.text.slice(0, 200), description: i.evidence ? `Na sessão: “${i.evidence.slice(0, 400)}”` : "", perspective: "clientes", dimensionIds: [], kpis: [] }], insights: d.insights.map(x => x.id === i.id ? { ...x, status: "aceito" as const, appliedTo: "objetivo" } : x) }))}
            onAdd={text => update(d => ({ ...d, insights: [...d.insights, { id: newId(), type: "objetivo", text, evidence: "", status: "pendente" }] }))}
            onRemove={i => update(d => ({ ...d, insights: d.insights.map(x => x.id === i.id ? { ...x, status: "descartado" as const } : x) }))} />
        )}
        {!data.objectives.length ? <Empty>Defina os objetivos a partir das prioridades do diagnóstico e do que foi dito na sessão.</Empty> : (
          <div className="space-y-4">
            {data.objectives.map((objective, index) => (
              <div key={objective.id} className="rounded-2xl border border-[#2a2622]/10 p-4">
                <div className="grid gap-3 md:grid-cols-[2rem_1fr_12rem_auto]">
                  <span className="font-serif text-2xl text-[#a65e3f]">O{index + 1}</span>
                  <TitleField value={objective.title} onChange={title => update(patchItem("objectives", objective.id, { title }))} readOnly={readOnly} className="font-semibold" />
                  <SelectField value={objective.perspective} onChange={perspective => update(patchItem("objectives", objective.id, { perspective }))} options={OBJECTIVE_PERSPECTIVES.map(p => ({ value: p.id, label: p.label }))} readOnly={readOnly} />
                  <DeleteButton readOnly={readOnly} onClick={() => update(d => ({ ...removeItem("objectives", objective.id)(d), initiatives: d.initiatives.map(i => i.objectiveId === objective.id ? { ...i, objectiveId: "" } : i) }))} />
                </div>
                <div className="mt-2 md:pl-11"><AreaField value={objective.description} onChange={description => update(patchItem("objectives", objective.id, { description }))} readOnly={readOnly} rows={2} placeholder="Por que este objetivo importa agora" /></div>
                {diagnostic && (
                  <div className="mt-2 flex flex-wrap gap-1.5 md:pl-11">
                    <span className="self-center text-[11px] text-[#776e68]">Dimensões do diagnóstico:</span>
                    {diagnostic.dimensions.map(dimension => { const on = objective.dimensionIds.includes(dimension.id); return (
                      <button key={dimension.id} type="button" disabled={readOnly} onClick={() => update(patchItem("objectives", objective.id, { dimensionIds: on ? objective.dimensionIds.filter(x => x !== dimension.id) : [...objective.dimensionIds, dimension.id] }))}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${on ? "bg-[#2a2622] text-white" : "bg-[#f1e8e1] text-[#6b625c]"}`}>{dimension.title} {dimension.score ?? "—"}</button>
                    ); })}
                  </div>
                )}
                <div className="mt-4 md:pl-11">
                  <Label>Indicadores e metas</Label>
                  <div className="space-y-2">
                    {objective.kpis.map(kpi => {
                      const setKpi = (patch: Record<string, unknown>) => update(patchItem("objectives", objective.id, { kpis: objective.kpis.map(k => k.id === kpi.id ? { ...k, ...patch } : k) }));
                      return (
                        <div key={kpi.id} className="grid gap-2 rounded-xl bg-[#faf8f5] p-2.5 sm:grid-cols-[1.6fr_0.6fr_0.8fr_0.8fr_1fr_0.9fr_auto]">
                          <TextField value={kpi.name} onChange={name => setKpi({ name })} placeholder="Indicador" readOnly={readOnly} />
                          <TextField value={kpi.unit} onChange={unit => setKpi({ unit })} placeholder="Unidade" readOnly={readOnly} />
                          <TextField value={kpi.baseline} onChange={baseline => setKpi({ baseline })} placeholder="Hoje" readOnly={readOnly} />
                          <TextField value={kpi.target} onChange={target => setKpi({ target })} placeholder="Meta" readOnly={readOnly} />
                          <TextField type="date" value={kpi.deadline} onChange={deadline => setKpi({ deadline })} readOnly={readOnly} />
                          <SelectField value={kpi.frequency} onChange={frequency => setKpi({ frequency })} options={(["semanal", "quinzenal", "mensal", "trimestral"] as const).map(v => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} readOnly={readOnly} />
                          <DeleteButton readOnly={readOnly} onClick={() => update(patchItem("objectives", objective.id, { kpis: objective.kpis.filter(k => k.id !== kpi.id) }))} />
                        </div>
                      );
                    })}
                    {!readOnly && <AddButton disabled={objective.kpis.length >= maxKpis} onClick={() => update(patchItem("objectives", objective.id, { kpis: [...objective.kpis, { id: newId(), name: "", unit: "", baseline: "", target: "", deadline: "", frequency: "mensal" }] }))}>Indicador</AddButton>}
                    {!readOnly && objective.kpis.length >= maxKpis && <span className="ml-2 text-xs text-[#776e68]">Limite de indicadores {tier ? `do plano ${tier.label}` : ""} atingido.</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

/** Objetivos citados na sessão, com campo para a consultora incluir outro que achar necessário. */
function SessionObjectives({ items, readOnly, canUse, onUse, onAdd, onRemove }: { items: PlanData["insights"]; readOnly?: boolean; canUse: boolean; onUse: (i: PlanData["insights"][number]) => void; onAdd: (text: string) => void; onRemove: (i: PlanData["insights"][number]) => void }) {
  const [draft, setDraft] = useState("");
  const submit = () => { const text = draft.trim(); if (!text) return; onAdd(text.slice(0, 2000)); setDraft(""); };
  return (
    <div className="mb-4 rounded-2xl bg-[#f8eee8] p-4 text-sm">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">Objetivos citados na sessão de clareza</p>
      {items.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {items.map(i => {
            const used = i.status === "aceito" && i.appliedTo === "objetivo";
            return (
              <li key={i.id} className="flex items-start justify-between gap-3 rounded-xl bg-white/70 px-3 py-2">
                <span className="leading-5">{i.text}{!i.evidence && !i.sourceId && <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-[#9b8f87]">incluído por você</span>}</span>
                <span className="flex shrink-0 items-center gap-1">
                  {used ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900"><Check className="h-3 w-3" /> Em uso</span>
                    : !readOnly && canUse && <GhostButton onClick={() => onUse(i)}>Usar</GhostButton>}
                  {!readOnly && !used && <button type="button" aria-label="Tirar da lista" onClick={() => onRemove(i)} className="rounded-full p-1.5 text-[#9b8f87] hover:bg-white hover:text-[#2a2622]"><X className="h-3.5 w-3.5" /></button>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {!readOnly && (
        <form className="mt-2.5 flex gap-2" onSubmit={event => { event.preventDefault(); submit(); }}>
          <input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Incluir outro objetivo que você considera necessário…" aria-label="Novo objetivo citado" className="min-w-0 flex-1 rounded-xl border border-[#a65e3f]/25 bg-white px-3 py-2 text-sm outline-none focus:border-[#a65e3f]" />
          <button type="submit" disabled={!draft.trim()} className="inline-flex items-center gap-1 rounded-full bg-[#a65e3f] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"><Plus className="h-3.5 w-3.5" /> Incluir</button>
        </form>
      )}
    </div>
  );
}

