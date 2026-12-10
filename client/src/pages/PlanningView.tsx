import { PRODUCT2_NAME } from "@shared/planning";
import { ArrowLeft, LogIn, Printer } from "lucide-react";
import { useState } from "react";
import { useParams } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import NotFound from "@/pages/NotFound";
import { ClientDashboard } from "@/components/planning/clientDashboard";
import { celebrate } from "@/components/planning/execution";
import { setActionStatus, todayIso } from "@shared/planProgress";
import type { Action } from "@shared/planning";
import { toast } from "sonner";
import { PlanReport } from "@/components/planning/report";

/** Visão do cliente: painel enxuto (o que fazer agora, metas e projetos) e relatório estratégico (somente leitura). */
export default function PlanningView() {
  const params = useParams<{ id: string }>();
  const planId = Number(params.id);
  const valid = Number.isInteger(planId) && planId > 0;
  const { user, loading } = useAuth();
  const query = trpc.planning.view.useQuery({ planId }, { enabled: valid && Boolean(user), retry: false });
  const utils = trpc.useUtils();
  const mark = trpc.planning.setActionStatus.useMutation({
    onError: error => { toast.error(error.message || "Não foi possível salvar. Tente de novo."); utils.planning.view.invalidate({ planId }); },
  });
  // O cliente marca a etapa: a tela muda na hora (com os pontos) e o servidor grava em seguida.
  const onStatus = (actionId: string, status: Action["status"]) => {
    const current = query.data;
    if (!current) return;
    const next = setActionStatus(current.plan.data, actionId, status, todayIso());
    if (status === "concluida") celebrate(current.plan.data, next, actionId);
    utils.planning.view.setData({ planId }, old => (old ? { ...old, plan: { ...old.plan, data: next } } : old));
    mark.mutate({ planId, actionId, status });
  };
  const [tab, setTab] = useState<"painel" | "relatorio">(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("aba") === "relatorio" ? "relatorio" : "painel"));

  if (!valid) return <NotFound />;
  if (loading || (user && query.isLoading)) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] text-sm text-[#776e68]">Carregando planejamento…</div>;
  if (!user) return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] px-5">
      <div className="max-w-md rounded-[2rem] border border-[#2a2622]/10 bg-white p-8 text-center">
        <h1 className="font-serif text-3xl">Entre para ver seu planejamento</h1>
        <p className="mt-3 leading-7 text-[#776e68]">O {PRODUCT2_NAME} fica na sua área protegida.</p>
        <button onClick={() => { window.location.href = `/entrar?next=${encodeURIComponent(window.location.pathname)}`; }} className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#a65e3f] px-5 py-2.5 text-sm font-semibold text-white">Entrar <LogIn className="h-4 w-4" /></button>
      </div>
    </div>
  );
  if (query.error) {
    if (query.error.data?.code === "NOT_FOUND") return <NotFound />;
    return <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#faf8f5] p-6 text-sm text-[#776e68]"><p>{query.error.message}</p><button onClick={() => query.refetch()} className="font-semibold text-[#a65e3f]">Tentar novamente</button></div>;
  }
  if (!query.data) return <NotFound />;
  const { plan, diagnostic, companyName, sector, preview } = query.data;

  return (
    <div className="min-h-screen bg-[#faf8f5] text-[#2a2622] print:bg-white">
      <header className="border-b border-[#2a2622]/10 bg-white px-5 py-4 print:hidden lg:px-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a href="/app" className="rounded-full border border-[#2a2622]/10 p-2" aria-label="Minha área"><ArrowLeft className="h-4 w-4" /></a>
            <div><p className="font-serif text-lg leading-none">{companyName ?? "Minha empresa"}</p><p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#a65e3f]">{PRODUCT2_NAME}</p></div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-full bg-[#f1e8e1] p-1 text-sm">
              {(["painel", "relatorio"] as const).map(t => <button key={t} onClick={() => setTab(t)} className={`rounded-full px-4 py-1.5 font-semibold ${tab === t ? "bg-white shadow-sm" : "text-[#6b625c]"}`}>{t === "painel" ? "Painel" : "Relatório"}</button>)}
            </div>
            {tab === "relatorio" && <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full border border-[#2a2622]/15 bg-white px-4 py-2 text-xs font-semibold"><Printer className="h-3.5 w-3.5" /> Baixar PDF</button>}
          </div>
        </div>
      </header>
      {preview && <p className="bg-amber-50 px-5 py-2 text-center text-xs text-amber-900 print:hidden">Pré-visualização administrativa: o cliente só vê este plano depois de publicado.</p>}
      <main className="mx-auto max-w-6xl px-5 py-8 print:p-0 lg:px-10">
        {tab === "painel" ? <ClientDashboard data={plan.data} period={plan.period} onOpenReport={() => setTab("relatorio")} onStatus={preview ? undefined : onStatus} planId={plan.id} companyName={companyName} /> : <div className="overflow-hidden rounded-[1.75rem] border border-[#2a2622]/10 print:rounded-none print:border-0"><PlanReport data={plan.data} diagnostic={diagnostic} companyName={companyName} sector={sector} period={plan.period} planId={plan.id} /></div>}
      </main>
    </div>
  );
}
