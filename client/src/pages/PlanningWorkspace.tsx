import { PLAN_TIERS, PRODUCT2_NAME, TOOL_GUIDE, minimumTierFor, planHealth, tierAllows, type GuideKey, type PlanData, type PlanTool } from "@shared/planning";
import { ArrowLeft, Check, CloudOff, Eye, Loader2, Lock, Printer, ShieldAlert, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useLocation, useParams } from "wouter";
import { trpc } from "@/lib/trpc";
import NotFound from "@/pages/NotFound";
import { AnsoffTab, BcgTab, ContentTab, GeTab, GutTab, IshikawaTab, RfmTab, SwotTab } from "@/components/planning/analysis";
import { PlanDashboard } from "@/components/planning/dashboard";
import { WorkspaceStepper } from "@/components/planning/stepper";
import { ObjectivesTab } from "@/components/planning/direction";
import { ActionPlanTab, RoadmapTab } from "@/components/planning/execution";
import { InitiativesTab, OpportunitiesTab } from "@/components/planning/decision";
import { PlanReport } from "@/components/planning/report";
import { SessionTab } from "@/components/planning/session";
import { ContractTab, LockedTool, PeriodPill } from "@/components/planning/contract";
import { AreaField, GhostButton, Label, Pill, PrimaryButton, Section } from "@/components/planning/ui";

type NavItem = { id: string; label: string; tag?: string; tool?: PlanTool };
const g = (id: GuideKey & string, tool?: PlanTool): NavItem => ({ id, label: TOOL_GUIDE[id].short, tag: TOOL_GUIDE[id].tag, tool });
const NAV: Array<{ group: string; items: NavItem[] }> = [
  { group: "Visão geral", items: [{ id: "painel", label: "Painel" }, { id: "diagnostico", label: "Diagnóstico 360º" }, { id: "contratacao", label: "Contratação" }] },
  { group: "1 · Escuta", items: [{ id: "sessao", label: "Sessão de clareza" }] },
  { group: "2 · Direção", items: [{ ...g("objetivos"), id: "objetivos" }] },
  { group: "3 · Análise", items: [g("swot", "swot"), g("gut", "gut"), g("ishikawa", "ishikawa"), g("bcg", "bcg"), g("ge", "ge"), g("ansoff", "ansoff"), g("rfm", "rfm"), g("conteudo", "conteudo")] },
  { group: "4 · Decisão", items: [g("oportunidades", "oportunidades"), g("iniciativas", "iniciativas")] },
  { group: "5 · Execução", items: [g("acao", "acao"), g("roadmap", "roadmap")] },
  { group: "Entrega", items: [{ id: "relatorio", label: "Relatório" }] },
];
/** Antes de concluir a sessão só ficam abertos o diagnóstico, a contratação, a sessão de clareza e o alinhamento de objetivos. */
const PRE_CONTRACT_TABS = new Set(["diagnostico", "contratacao", "sessao", "objetivos"]);

type SaveState = "saved" | "dirty" | "saving" | "error" | "conflict";

export default function PlanningWorkspace() {
  const params = useParams<{ id: string }>();
  const planId = Number(params.id);
  const valid = Number.isInteger(planId) && planId > 0;
  const [, setLocation] = useLocation();
  const query = trpc.planning.get.useQuery({ planId }, { enabled: valid, retry: false, refetchOnWindowFocus: false });
  const [data, setData] = useState<PlanData | null>(null);
  const [tab, setTab] = useState(() => (typeof window !== "undefined" && window.location.hash.slice(1)) || "painel");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const revision = useRef(0);
  const pending = useRef<PlanData | null>(null);
  const inflight = useRef(false);
  const save = trpc.planning.save.useMutation();
  const publish = trpc.planning.publish.useMutation({ onSuccess: r => { query.refetch(); toast.success(r.published ? "Plano publicado: o cliente já vê na Minha área." : "Plano voltou para rascunho."); }, onError: e => toast.error(e.message) });
  const draftSummary = trpc.planning.draftSummary.useMutation({ onSuccess: r => { update(d => ({ ...d, context: { ...d.context, executiveSummary: r.text } })); toast.success("Rascunho gerado. Revise antes de publicar."); }, onError: e => toast.error(e.message) });

  useEffect(() => {
    if (query.data && data === null) { setData(query.data.plan.data); revision.current = query.data.plan.revision; }
  }, [query.data, data]);

  // Ao liberar ou trocar o prazo, o servidor define o horizonte do plano (3, 6 ou 12 meses).
  // A cópia local precisa acompanhar sem recarregar a página: avisos de ação fora do prazo,
  // cronograma e limites dependem dele.
  const serverHorizon = query.data?.plan.data.context.horizonMonths;
  useEffect(() => {
    if (serverHorizon === undefined) return;
    setData(prev => (prev && prev.context.horizonMonths !== serverHorizon ? { ...prev, context: { ...prev.context, horizonMonths: serverHorizon } } : prev));
  }, [serverHorizon, query.data?.plan.period]);

  const flush = useCallback(async () => {
    if (inflight.current || !pending.current) return;
    const snapshot = pending.current;
    pending.current = null;
    inflight.current = true;
    setSaveState("saving");
    try {
      const result = await save.mutateAsync({ planId, revision: revision.current, data: snapshot });
      revision.current = result.revision;
      setSaveState(pending.current ? "dirty" : "saved");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Falha ao salvar.";
      const conflict = /outra aba/i.test(message);
      setSaveState(conflict ? "conflict" : "error");
      if (!conflict) pending.current = pending.current ?? snapshot;
      toast.error(message);
    } finally {
      inflight.current = false;
    }
  }, [planId, save]);

  useEffect(() => {
    if (saveState !== "dirty") return;
    const timer = window.setTimeout(() => { void flush(); }, 1200);
    return () => window.clearTimeout(timer);
  }, [saveState, data, flush]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (pending.current || inflight.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const update = useCallback((fn: (d: PlanData) => PlanData) => {
    setData(prev => {
      if (!prev) return prev;
      const next = fn(prev);
      if (next !== prev) { pending.current = next; setSaveState(s => (s === "conflict" ? s : "dirty")); }
      return next;
    });
  }, []);

  const go = (id: string) => { setTab(id); window.history.replaceState(null, "", `#${id}`); window.scrollTo({ top: 0 }); };

  if (!valid) return <NotFound />;
  if (query.isLoading || (query.data && !data)) return <Center>Carregando planejamento…</Center>;
  if (query.error) {
    if (query.error.data?.code === "NOT_FOUND") return <NotFound />;
    return <Center><div className="max-w-md rounded-[2rem] border border-[#b98263]/30 bg-[#f8eee8] p-8 text-center"><ShieldAlert className="mx-auto h-8 w-8 text-[#9a573c]" /><p className="mt-3 text-sm">{query.error.message}</p><a href="/admin-login" className="mt-4 block text-sm font-semibold text-[#a65e3f]">Login administrativo</a><button onClick={() => query.refetch()} className="mt-2 text-xs underline">Tentar novamente</button></div></Center>;
  }
  if (!query.data || !data) return <NotFound />;

  const { plan, diagnostic, company, sources, usage, assessment, clientEnabled, isTest } = query.data;
  // Liberado: sessão concluída. Com ajuste de prazo aguardando o cliente, as ferramentas já abrem no prazo atual.
  const released = plan.stage === "liberado" || (plan.stage === "contratacao" && plan.paymentStatus === "paid");
  const period = plan.period;
  const alerts = released ? planHealth(data, period) : [];
  const blocking = alerts.filter(a => a.level === "alto").length;
  const props = { data, update, period };
  const risksIncluded = tierAllows(period, "riscos");
  const navItems = NAV.map(group => ({ ...group, items: group.items.filter(item => released || PRE_CONTRACT_TABS.has(item.id)).map(item => item.id === "acao" && risksIncluded ? { ...item, label: "Plano de ação e riscos" } : item) })).filter(group => group.items.length);
  const isLocked = (item?: NavItem) => Boolean(released && item?.tool && !tierAllows(period, item.tool));
  const allItems = NAV.flatMap(group => group.items);
  const fallbackTab = released ? "painel" : plan.paymentStatus === "paid" ? "sessao" : "contratacao";
  const currentTab = navItems.some(group => group.items.some(item => item.id === tab)) ? tab : fallbackTab;
  const currentItem = allItems.find(item => item.id === currentTab);
  // Com o plano liberado, a barra de etapas guia o caminho; o menu lateral mostra só as ferramentas da etapa atual.
  const visibleNav = released ? navItems.filter(group => group.group === "Visão geral" || group.group === "Entrega" || group.items.some(item => item.id === currentTab)) : navItems;

  const content: Record<string, ReactNode> = {
    painel: <PlanDashboard data={data} diagnostic={diagnostic} onNavigate={go} period={period} update={released ? update : undefined} />,
    contratacao: <ContractTab data={data} update={update} plan={plan} quotes={query.data.quotes} bookingConfigured={query.data.bookingConfigured} bookableFrom={query.data.bookableFrom} adjustmentPreview={query.data.adjustmentPreview} sourcesCount={sources.length} isTest={isTest} clientEnabled={clientEnabled} saveState={saveState} refetch={() => query.refetch()} onNavigate={go} />,
    diagnostico: <DiagnosticTab diagnostic={diagnostic} challenge={assessment.contextChallenge} expectation={assessment.contextExpectation} />,
    sessao: <SessionTab {...props} planId={planId} sources={sources} reviewItems={query.data.reviewItems} refetch={() => query.refetch()} />,
    objetivos: <ObjectivesTab {...props} diagnostic={diagnostic} />,
    swot: <SwotTab {...props} />,
    gut: <GutTab {...props} />,
    ishikawa: <IshikawaTab {...props} />,
    bcg: <BcgTab {...props} />,
    ge: <GeTab {...props} />,
    ansoff: <AnsoffTab {...props} />,
    rfm: <RfmTab {...props} />,
    conteudo: <ContentTab {...props} />,
    oportunidades: <OpportunitiesTab {...props} />,
    iniciativas: <InitiativesTab {...props} />,
    acao: <ActionPlanTab {...props} />,
    roadmap: <RoadmapTab {...props} planId={planId} companyName={company?.name ?? null} />,
    relatorio: (
      <div className="space-y-5">
        <Section guide="relatorio" description="O relatório é montado com os dados do plano; seções vazias não aparecem. Escreva ou gere o resumo executivo, revise e publique para o cliente."
          actions={<><GhostButton onClick={() => window.open(`/planejamento/${planId}`, "_blank")}><Eye className="h-3 w-3" /> Pré-visualizar como cliente</GhostButton><GhostButton onClick={() => window.open(`/planejamento/${planId}?aba=relatorio`, "_blank")}><Printer className="h-3 w-3" /> Imprimir / PDF</GhostButton></>}>
          <Label>Resumo executivo</Label>
          <AreaField value={data.context.executiveSummary} onChange={executiveSummary => update(d => ({ ...d, context: { ...d.context, executiveSummary } }))} rows={8} placeholder="Três parágrafos: onde a empresa está, as escolhas e por quê, os próximos 90 dias." />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <GhostButton disabled={draftSummary.isPending || saveState !== "saved"} onClick={() => draftSummary.mutate({ planId })} title={saveState !== "saved" ? "Aguarde salvar" : undefined}>{draftSummary.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} Gerar rascunho com IA</GhostButton>
            {!clientEnabled
              ? <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">Modo teste: publicação para o cliente desativada</span>
              : plan.status === "published"
              ? <GhostButton onClick={() => publish.mutate({ planId, published: false })}>Despublicar</GhostButton>
              : <PrimaryButton disabled={publish.isPending || saveState !== "saved"} onClick={() => { if (blocking && !window.confirm(`Há ${blocking} pendência(s) bloqueante(s) no painel. Publicar mesmo assim?`)) return; publish.mutate({ planId, published: true }); }}><Check className="h-3.5 w-3.5" /> Publicar para o cliente</PrimaryButton>}
            <span className="text-xs text-[#776e68]">IA neste plano: {usage.runs} uso(s), {(usage.promptTokens + usage.completionTokens).toLocaleString("pt-BR")} tokens{usage.failures ? `, ${usage.failures} falha(s)` : ""}.</span>
          </div>
        </Section>
        <div className="overflow-hidden rounded-[1.75rem] border border-[#2a2622]/10"><PlanReport internal data={data} diagnostic={diagnostic} companyName={company?.name ?? null} sector={company?.sector} period={period} planId={planId} /></div>
      </div>
    ),
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] text-[#2a2622]">
      <header className="sticky top-0 z-20 border-b border-[#2a2622]/10 bg-white/95 px-4 py-3 backdrop-blur print:hidden lg:px-8">
        <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={() => setLocation("/admin")} className="rounded-full border border-[#2a2622]/10 p-2" aria-label="Voltar ao painel"><ArrowLeft className="h-4 w-4" /></button>
            <div className="min-w-0"><p className="truncate font-serif text-lg leading-none">{company?.name ?? "Empresa"}</p><p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#a65e3f]">{PRODUCT2_NAME}</p></div>
          </div>
          <div className="flex items-center gap-2">
            <SaveIndicator state={saveState} onRetry={() => { void flush(); }} />
            <PeriodPill period={period} />
            {!clientEnabled && <Pill tone="warn">Modo teste · só admin</Pill>}
            <Pill tone={plan.status === "published" ? "good" : "neutral"}>{plan.status === "published" ? "Publicado" : "Rascunho"}</Pill>
          </div>
        </div>
      </header>
      {released && <div className="mx-auto max-w-[90rem] px-4 pt-5 lg:px-8"><WorkspaceStepper data={data} period={period} alerts={alerts} currentTab={currentTab} onNavigate={go} published={plan.status === "published"} /></div>}
      <div className="mx-auto grid max-w-[90rem] gap-6 px-4 py-6 lg:grid-cols-[15rem_1fr] lg:px-8">
        <nav className="print:hidden lg:sticky lg:top-20 lg:self-start" aria-label="Etapas do planejamento">
          <div className="flex gap-2 overflow-x-auto pb-2 lg:block lg:space-y-4 lg:overflow-visible">
            {visibleNav.map(group => (
              <div key={group.group} className="flex shrink-0 gap-1 lg:block">
                <p className="hidden px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#776e68] lg:block">{group.group}</p>
                {group.items.map(item => { const count = alerts.filter(a => a.tab === item.id && a.level !== "info").length; const locked = isLocked(item); return (
                  <button key={item.id} onClick={() => go(item.id)} aria-current={currentTab === item.id ? "page" : undefined} title={locked && item.tool ? `Incluso a partir do plano ${PLAN_TIERS[minimumTierFor(item.tool)].label}` : undefined}
                    className={`flex w-full shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition ${currentTab === item.id ? "bg-[#2a2622] font-semibold text-white" : locked ? "text-[#9b8f87] hover:bg-white" : "text-[#4a433e] hover:bg-white"}`}>
                    <span className="min-w-0"><span className="block truncate">{item.label}</span>{item.tag && <span className={`block text-[10px] font-normal ${currentTab === item.id ? "text-white/60" : "text-[#9b8f87]"}`}>{item.tag}</span>}</span>{locked && <Lock className="h-3.5 w-3.5 shrink-0" />}{count > 0 && <span className={`rounded-full px-1.5 text-[10px] font-bold ${currentTab === item.id ? "bg-white/20" : "bg-amber-100 text-amber-800"}`}>{count}</span>}
                  </button>
                ); })}
              </div>
            ))}
          </div>
        </nav>
        <main className="min-w-0">{currentTab !== "contratacao" && (plan.paymentStatus !== "paid" || plan.stage === "contratacao") && <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[#f8eee8] px-4 py-3 text-sm"><span>{plan.paymentStatus !== "paid" ? "Aguardando a contratação: a sessão de clareza acontece depois do pagamento." : "Sugestão de prazo aguardando a resposta do cliente."}</span><GhostButton onClick={() => go("contratacao")}>Ver contratação</GhostButton></div>}{isLocked(currentItem) && currentItem?.tool ? <LockedTool title={currentItem.label} minimum={minimumTierFor(currentItem.tool)} guide={currentItem.tool} upgradeAmountInCents={query.data.adjustmentPreview?.[minimumTierFor(currentItem.tool)] ?? null} /> : content[currentTab] ?? content[fallbackTab]}</main>
      </div>
    </div>
  );
}

function SaveIndicator({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state === "saving" || state === "dirty") return <span className="flex items-center gap-1.5 text-xs text-[#776e68]"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Salvando…</span>;
  if (state === "error") return <button onClick={onRetry} className="flex items-center gap-1.5 text-xs font-semibold text-red-700"><CloudOff className="h-3.5 w-3.5" /> Não salvo · tentar de novo</button>;
  if (state === "conflict") return <button onClick={() => window.location.reload()} className="flex items-center gap-1.5 text-xs font-semibold text-red-700"><CloudOff className="h-3.5 w-3.5" /> Alterado em outra aba · recarregar</button>;
  return <span className="flex items-center gap-1.5 text-xs text-emerald-700"><Check className="h-3.5 w-3.5" /> Salvo</span>;
}

function Center({ children }: { children: ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6 text-sm text-[#776e68]">{children}</div>;
}

function DiagnosticTab({ diagnostic, challenge, expectation }: { diagnostic: { overallScore: number | null; confidenceLabel: string; completionPercent: number; dimensions: Array<{ id: string; title: string; score: number | null; label: string }>; priorities: Array<{ dimensionId: string; title: string; score: number; reason: string; nextStep: string }>; gaps: string[] }; challenge: string | null; expectation: string | null }) {
  return (
    <Section guide="diagnostico" description="Base validada que alimentou o plano: dimensões fortes viraram forças na SWOT, as frágeis viraram fraquezas e problemas na GUT, e as lacunas e o desafio declarado entraram no roteiro da sessão de clareza.">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <p className="font-serif text-5xl">{diagnostic.overallScore ?? "—"}<span className="text-lg text-[#776e68]">/100</span></p>
          <p className="mt-1 text-sm text-[#776e68]">Confiança {diagnostic.confidenceLabel.toLowerCase()} · {diagnostic.completionPercent}% respondido</p>
          <div className="mt-5 space-y-2.5">
            {diagnostic.dimensions.map(d => <div key={d.id}><div className="flex justify-between text-sm"><span>{d.title}</span><span className="font-mono text-xs text-[#776e68]">{d.score ?? "—"} · {d.label}</span></div><div className="mt-1 h-1.5 rounded-full bg-[#f1e8e1]"><div className="h-full rounded-full bg-[#a65e3f]" style={{ width: `${d.score ?? 0}%` }} /></div></div>)}
          </div>
        </div>
        <div className="space-y-4">
          {challenge && <div className="rounded-2xl bg-[#faf8f5] p-4"><Label>Desafio declarado</Label><p className="text-sm leading-6">{challenge}</p></div>}
          {expectation && <div className="rounded-2xl bg-[#faf8f5] p-4"><Label>Expectativa</Label><p className="text-sm leading-6">{expectation}</p></div>}
          <div><Label>Prioridades do diagnóstico</Label><ol className="space-y-2">{diagnostic.priorities.map((p, i) => <li key={p.dimensionId} className="rounded-xl border border-[#2a2622]/10 p-3 text-sm"><p className="font-semibold">{i + 1}. {p.title} <span className="font-mono text-xs text-[#776e68]">({p.score})</span></p><p className="mt-1 text-xs leading-5 text-[#6b625c]">{p.reason}</p></li>)}</ol></div>
          {diagnostic.gaps.length > 0 && <div><Label>Lacunas de informação</Label><ul className="list-disc pl-4 text-xs leading-5 text-[#6b625c]">{diagnostic.gaps.map(g => <li key={g}>{g}</li>)}</ul></div>}
        </div>
      </div>
    </Section>
  );
}
