import {
  ORIGIN_LABELS, OBJECTIVE_PERSPECTIVES, OPPORTUNITY_QUADRANTS, PLAN_TIERS, SERVICE_MENU, planEndDate, tierAllows, actionSpan, approveInitiative, collectOpportunitySuggestions, formatBRL, initiativePriority,
  inheritedUrgency, newId, opportunityQuadrant, rankInitiatives, riskLevel, roadmapMonths, unapproveInitiative,
  type Action, type DiagnosticInput, type Initiative, type Opportunity, type OpportunityQuadrant, type PlanData,
} from "@shared/planning";
import { ArrowRight, Check, Plus, X } from "lucide-react";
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
        <div className="grid gap-4 md:grid-cols-2">
          <div><Label>Missão (por que a empresa existe)</Label><AreaField value={data.context.mission} onChange={mission => update(d => ({ ...d, context: { ...d.context, mission } }))} readOnly={readOnly} /></div>
          <div><Label>Visão (onde quer chegar no horizonte)</Label><AreaField value={data.context.vision} onChange={vision => update(d => ({ ...d, context: { ...d.context, vision } }))} readOnly={readOnly} /></div>
          <div><Label>Início do plano</Label><TextField type="date" value={data.context.startDate} onChange={startDate => update(d => ({ ...d, context: { ...d.context, startDate } }))} readOnly={readOnly} /></div>
          <div><Label>Horizonte (meses)</Label><SelectField value={String(data.context.horizonMonths)} onChange={v => update(d => ({ ...d, context: { ...d.context, horizonMonths: Number(v) } }))} options={["6", "12", "18", "24"].map(v => ({ value: v, label: `${v} meses` }))} readOnly={readOnly} /></div>
        </div>
      </Section>

      <Section guide="objetivos" description={tier ? `Plano ${tier.label}: até ${tier.maxObjectives} objetivo(s), com até ${tier.maxKpisPerObjective} indicador(es) cada, com linha de base, meta e prazo. Toda iniciativa aprovada precisa estar ligada a um objetivo.` : "Na sessão de clareza, alinhe os objetivos com o cliente (até cinco). Os indicadores e metas são detalhados depois da contratação, dentro do limite do prazo escolhido."}
        actions={!readOnly && <AddButton onClick={addObjective} disabled={data.objectives.length >= maxObjectives}>Objetivo</AddButton>}>
        {objectiveInsights.length > 0 && (
          <div className="mb-4 rounded-2xl bg-[#f8eee8] p-4 text-sm">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">Objetivos citados na sessão de clareza</p>
            <ul className="mt-2 space-y-1">{objectiveInsights.map(i => <li key={i.id} className="flex items-start justify-between gap-3"><span>{i.text}</span>{!readOnly && data.objectives.length < maxObjectives && <GhostButton onClick={() => update(d => ({ ...d, objectives: [...d.objectives, { id: newId(), title: i.text.slice(0, 200), description: i.evidence ? `Na sessão: “${i.evidence.slice(0, 400)}”` : "", perspective: "clientes", dimensionIds: [], kpis: [] }], insights: d.insights.map(x => x.id === i.id ? { ...x, status: "aceito" as const, appliedTo: "objetivo" } : x) }))}>Usar</GhostButton>}</li>)}</ul>
          </div>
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

/* Mapa de oportunidades --------------------------------------------- */

function initiativeFromOpportunity(plan: PlanData, opportunity: Opportunity): Initiative {
  return { id: newId(), title: opportunity.title, description: opportunity.description, objectiveId: "", impact: opportunity.impact, urgency: inheritedUrgency(plan, opportunity), effort: opportunity.effort, costEstimate: 0, status: "proposta", execution: "interna", serviceId: "", origin: { kind: "oportunidade", refId: opportunity.id, label: opportunity.origin.kind === "manual" ? undefined : `${ORIGIN_LABELS[opportunity.origin.kind]}${opportunity.origin.label ? ` · ${opportunity.origin.label}` : ""}`.slice(0, 200) } };
}

export function OpportunitiesTab({ data, update, readOnly, period }: TabProps) {
  const suggestions = collectOpportunitySuggestions(data, period);
  const quadrants: OpportunityQuadrant[] = ["ganho_rapido", "grande_aposta", "complementar", "evitar"];
  const promoted = new Set(data.initiatives.filter(i => i.origin.kind === "oportunidade").map(i => i.origin.refId));
  return (
    <div className="space-y-5">
      {!readOnly && (
        <Section eyebrow="Conexões" title="Sugestões vindas das análises" description="Oportunidades da SWOT, estrelas e interrogações da BCG, “investir” da GE, movimentos da Ansoff, segmentos RFM relevantes, causas-raiz do Ishikawa e as recomendações do diagnóstico que a validação mostrou ainda não feitas. Revise o impacto e o esforço ao adicionar.">
          {!suggestions.length ? <Empty>Nenhuma sugestão nova. Preencha as matrizes para gerar candidatos.</Empty> : (
            <ul className="grid gap-2 md:grid-cols-2">
              {suggestions.map(s => (
                <li key={`${s.origin.kind}:${s.origin.refId}`} className="flex items-start justify-between gap-3 rounded-xl border border-[#2a2622]/10 p-3">
                  <div className="min-w-0"><p className="text-sm font-semibold leading-5">{s.title}</p><p className="mt-0.5 text-xs text-[#776e68]">{s.description}</p><div className="mt-1.5"><OriginBadge origin={s.origin} /></div></div>
                  <GhostButton onClick={() => update(d => ({ ...d, opportunities: [...d.opportunities, { id: newId(), ...s }] }))}><Plus className="h-3 w-3" /> Mapa</GhostButton>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
      <Section guide="oportunidades" description="Impacto × esforço. Comece pelos ganhos rápidos, planeje as grandes apostas com recursos e adie o que tem baixo impacto e alto esforço. Promova as escolhidas a iniciativas."
        actions={!readOnly && <AddButton onClick={() => update(d => ({ ...d, opportunities: [...d.opportunities, { id: newId(), title: "Nova oportunidade", description: "", impact: 3, effort: 3, origin: { kind: "manual" } }] }))}>Oportunidade</AddButton>}>
        <div className="grid gap-3 md:grid-cols-2">
          {quadrants.map(q => (
            <div key={q} className={`rounded-2xl border p-4 ${q === "ganho_rapido" ? "border-[#a65e3f]/40 bg-[#f8eee8]" : "border-[#2a2622]/10 bg-[#faf8f5]"}`}>
              <h3 className="font-serif text-xl">{OPPORTUNITY_QUADRANTS[q].label}</h3>
              <p className="text-xs text-[#776e68]">{OPPORTUNITY_QUADRANTS[q].hint}</p>
              <div className="mt-3 space-y-2">
                {data.opportunities.filter(o => opportunityQuadrant(o) === q).map(o => (
                  <div key={o.id} className="rounded-xl bg-white p-3">
                    <div className="flex gap-1"><TitleField value={o.title} onChange={title => update(patchItem("opportunities", o.id, { title }))} readOnly={readOnly} className="font-semibold" /><DeleteButton readOnly={readOnly} onClick={() => update(removeItem("opportunities", o.id))} /></div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                      <span className="flex items-center gap-1.5 text-[#6b625c]">Impacto <ScorePicker value={o.impact} onChange={impact => update(patchItem("opportunities", o.id, { impact }))} readOnly={readOnly} /></span>
                      <span className="flex items-center gap-1.5 text-[#6b625c]">Esforço <ScorePicker value={o.effort} onChange={effort => update(patchItem("opportunities", o.id, { effort }))} readOnly={readOnly} /></span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><OriginBadge origin={o.origin} />
                      {!readOnly && (promoted.has(o.id) ? <Pill tone="good">Virou iniciativa</Pill> : <GhostButton onClick={() => { update(d => ({ ...d, initiatives: [...d.initiatives, initiativeFromOpportunity(d, o)] })); toast.success("Iniciativa criada. Ligue-a a um objetivo na aba Iniciativas."); }}>Iniciativa <ArrowRight className="h-3 w-3" /></GhostButton>)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

/* Iniciativas -------------------------------------------------------- */

export function InitiativesTab({ data, update, readOnly, period }: TabProps) {
  const tier = period ? PLAN_TIERS[period] : null;
  const approvedCount = data.initiatives.filter(i => i.status === "aprovada").length;
  const ranked = rankInitiatives(data.initiatives);
  const objectiveOptions = [{ value: "", label: "— escolha o objetivo —" }, ...data.objectives.map((o, i) => ({ value: o.id, label: `O${i + 1} · ${o.title}` }))];
  const approve = (id: string) => {
    const check = approveInitiative(data, id, period);
    if (check.error) { toast.error(check.error); return; }
    update(d => approveInitiative(d, id, period).plan);
    toast.success("Aprovada: a ação foi criada no Plano 5W2H.");
  };
  return (
    <Section guide="iniciativas" description={`Prioridade = impacto × urgência × facilidade (6 − esforço), de 1 a 125. Só aprove iniciativas ligadas a um objetivo: ao aprovar, a iniciativa vira uma ação no Plano 5W2H. Marque “apoio especializado” para conectar ao cardápio de serviços.${tier ? ` Plano ${tier.label}: ${approvedCount} de ${tier.maxApprovedInitiatives} iniciativas aprovadas.` : ""}`}
      actions={!readOnly && <AddButton onClick={() => update(d => ({ ...d, initiatives: [...d.initiatives, { id: newId(), title: "Nova iniciativa", description: "", objectiveId: "", impact: 3, urgency: 3, effort: 3, costEstimate: 0, status: "proposta", execution: "interna", serviceId: "", origin: { kind: "manual" } }] }))}>Iniciativa</AddButton>}>
      {!ranked.length ? <Empty>Promova oportunidades do mapa ou cadastre iniciativas.</Empty> : (
        <div className="space-y-3">
          {ranked.map((item, index) => (
            <div key={item.id} className={`rounded-2xl border p-4 ${item.status === "aprovada" ? "border-emerald-300 bg-emerald-50/30" : item.status === "descartada" ? "border-[#2a2622]/10 opacity-60" : "border-[#2a2622]/10"}`}>
              <div className="grid gap-3 lg:grid-cols-[2.5rem_1fr_auto]">
                <div className="text-center"><span className="font-serif text-xl text-[#a65e3f]">{index + 1}º</span><span className="mt-1 block rounded-lg bg-[#2a2622] py-0.5 font-mono text-xs font-semibold text-white" title="Prioridade">{item.priority}</span></div>
                <div className="space-y-2">
                  <TitleField value={item.title} onChange={title => update(patchItem("initiatives", item.id, { title }))} readOnly={readOnly} className="font-semibold" />
                  <div className="grid gap-2 md:grid-cols-2">
                    <SelectField value={item.objectiveId} onChange={objectiveId => update(patchItem("initiatives", item.id, { objectiveId }))} options={objectiveOptions} readOnly={readOnly || item.status === "aprovada"} className="md:col-span-2" />
                    <div className="grid grid-cols-[minmax(11rem,1fr)_auto] gap-2"><SelectField value={item.execution} onChange={execution => update(patchItem("initiatives", item.id, { execution }))} options={[{ value: "interna", label: "Execução interna" }, { value: "apoio", label: "Apoio especializado" }]} readOnly={readOnly} />
                      <div className="flex items-center gap-1 text-xs text-[#776e68]">R$<NumberField value={item.costEstimate} min={0} onChange={costEstimate => update(patchItem("initiatives", item.id, { costEstimate }))} readOnly={readOnly} className="w-24" /></div></div>
                    {item.execution === "apoio" && <SelectField value={item.serviceId} onChange={serviceId => update(patchItem("initiatives", item.id, { serviceId }))} options={[{ value: "", label: "— serviço do cardápio —" }, ...SERVICE_MENU.map(s => ({ value: s.id, label: `${s.area} · ${s.name}` }))]} readOnly={readOnly} className="md:col-span-2" />}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#6b625c]">
                    <span className="flex items-center gap-1.5">Impacto <ScorePicker value={item.impact} onChange={impact => update(patchItem("initiatives", item.id, { impact }))} readOnly={readOnly} /></span>
                    <span className="flex items-center gap-1.5">Urgência <ScorePicker value={item.urgency} onChange={urgency => update(patchItem("initiatives", item.id, { urgency }))} readOnly={readOnly} /></span>
                    <span className="flex items-center gap-1.5">Esforço <ScorePicker value={item.effort} onChange={effort => update(patchItem("initiatives", item.id, { effort }))} readOnly={readOnly} /></span>
                    <OriginBadge origin={item.origin} />
                  </div>
                </div>
                {!readOnly && (
                  <div className="flex items-start gap-1.5 lg:flex-col lg:items-end">
                    {item.status !== "aprovada" && <button type="button" onClick={() => approve(item.id)} className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"><Check className="h-3.5 w-3.5" /> Aprovar</button>}
                    {item.status === "aprovada" && <Pill tone="good">Aprovada · no 5W2H</Pill>}
                    {item.status !== "proposta" && <GhostButton onClick={() => update(d => unapproveInitiative(d, item.id, "proposta"))}>Voltar a proposta</GhostButton>}
                    {item.status !== "descartada" && <GhostButton onClick={() => update(d => unapproveInitiative(d, item.id, "descartada"))}><X className="h-3 w-3" /> Descartar</GhostButton>}
                    <DeleteButton onClick={() => update(d => ({ ...removeItem("initiatives", item.id)(d), actions: d.actions.filter(a => a.initiativeId !== item.id), risks: d.risks.map(r => r.initiativeId === item.id ? { ...r, initiativeId: "" } : r) }))} />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/* Plano de ação 5W2H + riscos ---------------------------------------- */

const ACTION_STATUS = [{ value: "nao_iniciada", label: "Não iniciada" }, { value: "em_andamento", label: "Em andamento" }, { value: "concluida", label: "Concluída" }, { value: "bloqueada", label: "Bloqueada" }] as const;

export function ActionPlanTab({ data, update, readOnly, period }: TabProps) {
  const risksIncluded = period === undefined || tierAllows(period, "riscos");
  const planEnd = planEndDate(data.context);
  const approved = rankInitiatives(data.initiatives.filter(i => i.status === "aprovada"));
  const addAction = (initiative: Initiative) => update(d => ({ ...d, actions: [...d.actions, { id: newId(), initiativeId: initiative.id, what: "Nova etapa", why: "", where: "", who: "", start: "", end: "", how: "", howMuch: 0, resources: "", status: "nao_iniciada", hours: 0 }] }));
  const total = data.actions.filter(a => approved.some(i => i.id === a.initiativeId)).reduce((s, a) => s + a.howMuch, 0);
  const initiativeOptions = [{ value: "", label: "Plano geral" }, ...approved.map(i => ({ value: i.id, label: i.title }))];
  return (
    <div className="space-y-5">
      <Section guide="acao" description={<>O quê, por quê, onde, quem, quando, como e quanto. Cada iniciativa aprovada gera a primeira ação; divida em etapas quando necessário. Investimento estimado total: <strong className="text-[#2a2622]">{formatBRL(total)}</strong>.</>}>
        {!approved.length ? <Empty>Aprove iniciativas na aba Iniciativas para montar o plano de ação.</Empty> : (
          <div className="space-y-5">
            {approved.map(initiative => {
              const objective = data.objectives.find(o => o.id === initiative.objectiveId);
              const actions = data.actions.filter(a => a.initiativeId === initiative.id);
              return (
                <div key={initiative.id} className="rounded-2xl border border-[#2a2622]/10 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-serif text-xl">{initiative.title}</p><p className="text-xs text-[#776e68]">Objetivo: {objective?.title ?? "—"} · prioridade {initiativePriority(initiative)}{initiative.execution === "apoio" ? ` · apoio: ${SERVICE_MENU.find(s => s.id === initiative.serviceId)?.name ?? "a definir"}` : ""}</p></div>{!readOnly && <AddButton onClick={() => addAction(initiative)}>Etapa</AddButton>}</div>
                  <div className="mt-3 space-y-3">
                    {actions.map(action => <ActionRow key={action.id} action={action} update={update} readOnly={readOnly} planEnd={planEnd} />)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      {risksIncluded && <Section guide="riscos" description="Probabilidade × impacto (1 a 3). Riscos altos (6 ou mais) precisam de mitigação e responsável."
        actions={!readOnly && <AddButton onClick={() => update(d => ({ ...d, risks: [...d.risks, { id: newId(), initiativeId: "", text: "", probability: 2, impact: 2, mitigation: "", owner: "" }] }))}>Risco</AddButton>}>
        {!data.risks.length ? <Empty>Registre o que pode impedir as iniciativas (capacidade, dinheiro, dependências, mercado).</Empty> : (
          <div className="space-y-2">
            {[...data.risks].sort((a, b) => riskLevel(b).value - riskLevel(a).value).map(risk => { const level = riskLevel(risk); return (
              <div key={risk.id} className="grid gap-2 rounded-xl border border-[#2a2622]/10 p-3 lg:grid-cols-[1.4fr_1fr_auto_auto_1.4fr_0.8fr_auto]">
                <TitleField value={risk.text} onChange={text => update(patchItem("risks", risk.id, { text }))} placeholder="Risco" readOnly={readOnly} />
                <SelectField value={risk.initiativeId} onChange={initiativeId => update(patchItem("risks", risk.id, { initiativeId }))} options={initiativeOptions} readOnly={readOnly} />
                <div><span className="block text-[10px] uppercase text-[#776e68]">Prob.</span><ScorePicker max={3} value={risk.probability} onChange={probability => update(patchItem("risks", risk.id, { probability }))} readOnly={readOnly} /></div>
                <div><span className="block text-[10px] uppercase text-[#776e68]">Impacto</span><ScorePicker max={3} value={risk.impact} onChange={impact => update(patchItem("risks", risk.id, { impact }))} readOnly={readOnly} /></div>
                <TextField value={risk.mitigation} onChange={mitigation => update(patchItem("risks", risk.id, { mitigation }))} placeholder="Mitigação" readOnly={readOnly} />
                <TextField value={risk.owner} onChange={owner => update(patchItem("risks", risk.id, { owner }))} placeholder="Responsável" readOnly={readOnly} />
                <div className="flex items-center gap-1"><Pill tone={level.level === "alto" ? "bad" : level.level === "medio" ? "warn" : "good"}>{level.level === "alto" ? "Alto" : level.level === "medio" ? "Médio" : "Baixo"} · {level.value}</Pill><DeleteButton readOnly={readOnly} onClick={() => update(removeItem("risks", risk.id))} /></div>
              </div>
            ); })}
          </div>
        )}
      </Section>}
    </div>
  );
}

function ActionRow({ action, update, readOnly, planEnd }: { action: Action; update: TabProps["update"]; readOnly?: boolean; planEnd?: string }) {
  const set = (patch: Partial<Action>) => update(patchItem("actions", action.id, patch));
  const beyond = Boolean(planEnd && ((action.end && action.end > planEnd) || (action.start && action.start > planEnd)));
  const missing = !action.who || !action.start || !action.end || beyond;
  return (
    <div className={`rounded-xl p-3 ${missing ? "bg-amber-50/60 ring-1 ring-amber-200" : "bg-[#faf8f5]"}`}>
      <div className="grid gap-2 md:grid-cols-[1.5fr_1fr_0.8fr_0.8fr_0.8fr_auto]">
        <div><Label>O quê (what)</Label><TitleField value={action.what} onChange={what => set({ what })} readOnly={readOnly} className="font-semibold" /></div>
        <div><Label>Quem (who)</Label><TextField value={action.who} onChange={who => set({ who })} placeholder="Responsável" readOnly={readOnly} /></div>
        <div><Label>Início (when)</Label><TextField type="date" value={action.start} onChange={start => set({ start })} readOnly={readOnly} /></div>
        <div><Label>Fim</Label><TextField type="date" value={action.end} onChange={end => set({ end })} readOnly={readOnly} /></div>
        <div><Label>Status</Label><SelectField value={action.status} onChange={status => set({ status })} options={ACTION_STATUS} readOnly={readOnly} /></div>
        <div className="flex items-end"><DeleteButton readOnly={readOnly} onClick={() => update(removeItem("actions", action.id))} /></div>
      </div>
      <div className="mt-2 grid gap-2 md:grid-cols-[1.4fr_1.4fr_0.8fr_0.7fr]">
        <div><Label>Por quê (why)</Label><AreaField value={action.why} onChange={why => set({ why })} readOnly={readOnly} rows={2} /></div>
        <div><Label>Como (how)</Label><AreaField value={action.how} onChange={how => set({ how })} readOnly={readOnly} rows={2} placeholder="Passos, método" /></div>
        <div><Label>Onde (where)</Label><TextField value={action.where} onChange={where => set({ where })} placeholder="Área, canal, unidade" readOnly={readOnly} /><div className="mt-2"><Label>Recursos</Label><TextField value={action.resources} onChange={resources => set({ resources })} readOnly={readOnly} /></div></div>
        <div><Label>Quanto (R$)</Label><NumberField value={action.howMuch} min={0} onChange={howMuch => set({ howMuch })} readOnly={readOnly} /><div className="mt-2"><Label>Horas por mês</Label><NumberField value={action.hours} min={0} onChange={hours => set({ hours: Math.max(0, Math.round(hours)) })} readOnly={readOnly} /></div></div>
      </div>
      {beyond && <p className="mt-2 text-xs font-semibold text-amber-900">Esta ação vai além do fim do prazo do plano ({planEnd!.split("-").reverse().join("/")}). Encurte as datas ou contrate um prazo maior.</p>}
    </div>
  );
}

/* Roadmap ------------------------------------------------------------ */

export function RoadmapTab({ data }: TabProps) {
  const months = roadmapMonths(data.context.startDate, data.context.horizonMonths);
  const approved = data.initiatives.filter(i => i.status === "aprovada");
  const rows = data.objectives.map((objective, index) => ({ objective, index, actions: data.actions.filter(a => approved.some(i => i.id === a.initiativeId && i.objectiveId === objective.id)) })).filter(r => r.actions.length);
  const undated = data.actions.filter(a => approved.some(i => i.id === a.initiativeId) && !a.start).length;
  const statusColor: Record<Action["status"], string> = { nao_iniciada: "bg-[#c48a6c]", em_andamento: "bg-[#a65e3f]", concluida: "bg-[#2a2622]", bloqueada: "bg-red-700" };
  return (
    <Section guide="roadmap" description={`Ações do 5W2H distribuídas no horizonte de ${data.context.horizonMonths} meses, agrupadas por objetivo.${undated ? ` ${undated} ação(ões) sem data não aparecem.` : ""}`}>
      {!rows.length ? <Empty>Preencha as datas das ações no Plano 5W2H para montar o roadmap.</Empty> : (
        <div className="overflow-x-auto">
          <div className="min-w-[760px]">
            <div className="grid" style={{ gridTemplateColumns: `14rem repeat(${months.length}, minmax(0, 1fr))` }}>
              <span />
              {months.map((m, i) => <span key={m.key} className={`border-l border-[#2a2622]/10 px-1 pb-1 text-center text-[10px] font-semibold uppercase text-[#776e68] ${i % 3 === 0 ? "border-[#2a2622]/30" : ""}`}>{m.label}{i % 3 === 0 ? <span className="block text-[#a65e3f]">T{m.quarter}</span> : <span className="block">&nbsp;</span>}</span>)}
            </div>
            {rows.map(row => (
              <div key={row.objective.id} className="mt-3">
                <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[#a65e3f]">O{row.index + 1} · {row.objective.title}</p>
                {row.actions.map(action => { const span = actionSpan(action, months); return (
                  <div key={action.id} className="grid items-center py-1" style={{ gridTemplateColumns: `14rem repeat(${months.length}, minmax(0, 1fr))` }}>
                    <span className="truncate pr-3 text-xs" title={action.what}>{action.what}<span className="block text-[10px] text-[#776e68]">{action.who || "sem responsável"}</span></span>
                    {span ? <div className={`h-6 rounded-md ${statusColor[action.status]} px-2 text-[10px] font-semibold leading-6 text-white`} style={{ gridColumn: `${span.from + 2} / ${span.to + 3}` }} title={`${action.what} · ${action.start} a ${action.end || action.start}`}>{action.status === "concluida" ? "Concluída" : ""}</div> : <span className="text-[10px] text-[#776e68]" style={{ gridColumn: "2 / -1" }}>fora do horizonte</span>}
                  </div>
                ); })}
              </div>
            ))}
            <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-[#6b625c]">{ACTION_STATUS.map(s => <span key={s.value} className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-sm ${statusColor[s.value]}`} />{s.label}</span>)}</div>
          </div>
        </div>
      )}
    </Section>
  );
}
