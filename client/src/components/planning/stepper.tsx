import type { PlanData, PlanPeriod } from "@shared/planning";
import { nextBestAction, stageProgress } from "@shared/planDecisions";
import { ArrowRight, Check } from "lucide-react";

/**
 * Faixa de etapas da área de trabalho: Escuta → Direção → Análise → Decisão → Execução,
 * cada uma com progresso e pendências, e a próxima ação sempre à vista.
 */
export function WorkspaceStepper({ data, period, alerts, currentTab, onNavigate, published = false }: { data: PlanData; period: PlanPeriod | null; alerts: Array<{ tab: string; level: string; text: string }>; currentTab: string; onNavigate: (tab: string) => void; published?: boolean }) {
  const stages = stageProgress(data, period, alerts);
  const next = nextBestAction(data, period, alerts, published);
  return (
    <div className="grid gap-3 print:hidden xl:grid-cols-[1fr_20rem]">
      <nav aria-label="Etapas do planejamento" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {stages.map(stage => {
          const active = stage.tabs.includes(currentTab);
          const complete = stage.done >= 100 && !stage.pending;
          return (
            <button key={stage.id} type="button" onClick={() => onNavigate(stage.firstTab)} aria-current={active ? "step" : undefined}
              className={`flex flex-col gap-1.5 rounded-2xl px-3.5 py-3 text-left transition hover:-translate-y-0.5 ${active ? "bg-white ring-2 ring-[#2a2622]" : "bg-white/60 ring-1 ring-[#2a2622]/10 hover:bg-white"}`}>
              <span className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#776e68]">Etapa {stage.n}</span>
                {complete ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-900"><Check className="h-3 w-3" /> Pronta</span>
                  : stage.pending ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">{stage.pending} pendência{stage.pending > 1 ? "s" : ""}</span>
                  : active ? <span className="rounded-full bg-[#2a2622] px-2 py-0.5 text-[10px] font-bold text-white">Agora</span> : null}
              </span>
              <span className="text-[15px] font-semibold leading-tight">{stage.label}</span>
              <span className="text-xs leading-4 text-[#6b625c]">{stage.hint}</span>
              <span className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[#2a2622]/10" role="progressbar" aria-valuenow={stage.done} aria-valuemin={0} aria-valuemax={100} aria-label={`${stage.label}: ${stage.done}%`}>
                <span className="block h-full rounded-full transition-all duration-500" style={{ width: `${stage.done}%`, background: complete ? "#2f6b4f" : "#a65e3f" }} />
              </span>
            </button>
          );
        })}
      </nav>
      <div className="flex flex-col justify-between gap-2 rounded-2xl bg-[#2a2622] p-4 text-[#faf8f5]">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#e8b9a3]">Próxima ação</p>
          <p className="mt-1 line-clamp-3 text-sm font-semibold leading-5">{next.title}</p>
        </div>
        <button type="button" onClick={() => onNavigate(next.tab)} className="inline-flex items-center gap-1.5 self-start rounded-full bg-[#faf8f5] px-3.5 py-2 text-xs font-semibold text-[#2a2622]">{next.cta} <ArrowRight className="h-3 w-3" /></button>
      </div>
    </div>
  );
}
