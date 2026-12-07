import { PLAN_HIGHLIGHT, PLAN_PERIODS, PLAN_TIERS, TOOL_GUIDE, quoteAllPeriods, reviewSummary, type PlanPriceQuote, formatBRL, tierViolations, type GuideKey, type PlanData, type PlanPeriod, type PlanStage } from "@shared/planning";
import { Check, CheckCircle2, Circle, Copy, ExternalLink, Loader2, Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { GhostButton, Pill, PrimaryButton, Section, type Updater } from "./ui";
import { DeliverableList } from "./glossary";

/** Cartões dos três prazos, usados pela consultora e pelo cliente. */
export function TierCards({ selected, onSelect, objectivesCount, disabled, quotes }: { selected: PlanPeriod | null; onSelect: (period: PlanPeriod) => void; objectivesCount?: number; disabled?: boolean; quotes?: Record<PlanPeriod, PlanPriceQuote> }) {
  // O valor cobrado vem do servidor; sem cotação, mostra a regra da data de hoje (sem desconto do diagnóstico).
  const prices = quotes ?? quoteAllPeriods();
  return (
    <div className="grid gap-3 md:grid-cols-3" role="radiogroup" aria-label="Prazo do planejamento">
      {PLAN_PERIODS.map(period => {
        const tier = PLAN_TIERS[period];
        const active = selected === period;
        const tooMany = objectivesCount !== undefined && objectivesCount > tier.maxObjectives;
        return (
          <div key={period} role="radio" aria-checked={active} aria-disabled={disabled} tabIndex={disabled ? -1 : 0} onClick={() => !disabled && onSelect(period)} onKeyDown={event => { if (!disabled && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onSelect(period); } }}
            className={`flex h-full cursor-pointer flex-col rounded-2xl border p-5 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-[#a65e3f]/40 ${active ? "border-[#a65e3f] bg-[#f8eee8] ring-2 ring-[#a65e3f]/20" : "border-[#2a2622]/10 bg-white hover:border-[#a65e3f]/40"} ${disabled ? "cursor-default" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#a65e3f]">{tier.label} · {tier.months} meses</span>
              {active ? <CheckCircle2 className="h-5 w-5 text-[#a65e3f]" /> : <Circle className="h-5 w-5 text-[#2a2622]/20" />}
            </div>
            {period === PLAN_HIGHLIGHT && <span className="mt-3 inline-flex w-fit rounded-full bg-[#a65e3f] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white">Mais escolhido</span>}
            {prices[period].priceInCents < prices[period].regularInCents && <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[#776e68]"><span className="line-through">{formatBRL(prices[period].regularInCents / 100)}</span>{prices[period].percentOff > 0 && <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[11px] font-bold text-white">{prices[period].percentOff}% OFF</span>}<span className="text-xs font-semibold text-emerald-800">economize {formatBRL(prices[period].savingsInCents / 100)}</span></p>}
            <p className={`${prices[period].priceInCents < prices[period].regularInCents ? "mt-0.5" : "mt-3"} font-serif text-3xl tracking-[-0.02em]`}>{formatBRL(prices[period].priceInCents / 100)}</p>
            <p className="mt-1 text-xs font-semibold text-[#4a433e]">equivale a {formatBRL(prices[period].monthlyInCents / 100)}/mês</p>
            <p className="mt-1 text-xs text-[#776e68]">no Pix ou em até 3x sem juros no cartão</p>
            {prices[period].label && <p className="mt-2 rounded-lg bg-[#f8eee8] px-2.5 py-1.5 text-xs font-semibold text-[#86472f]">{prices[period].label}</p>}
            <p className="mt-3 text-sm leading-6">{tier.headline}</p>
            <div className="mt-3"><DeliverableList items={tier.deliverables} /></div>
            {tooMany && <p className="mt-3 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">Foram alinhados {objectivesCount} objetivos; este prazo comporta {tier.maxObjectives}. Será preciso priorizar.</p>}
          </div>
        );
      })}
    </div>
  );
}

type PlanInfo = { id: number; sessionScheduledFor?: Date | string | null; stage: PlanStage; period: PlanPeriod | null; paymentStatus: "pending" | "paid"; paymentId: string | null; paidAt: Date | string | null; priceInCents: number | null; sessionValidatedAt: Date | string | null };

export function ContractTab({ data, update, plan, bookingConfigured, sourcesCount, isTest, clientEnabled, saveState, refetch, onNavigate, quotes }: { data: PlanData; update: Updater; plan: PlanInfo; quotes?: Record<PlanPeriod, PlanPriceQuote>; bookingConfigured: boolean; sourcesCount: number; isTest: boolean; clientEnabled: boolean; saveState: string; refetch: () => void; onNavigate: (tab: string) => void }) {
  const [period, setPeriod] = useState<PlanPeriod | null>(plan.period);
  const [link, setLink] = useState<string | null>(null);
  const validate = trpc.planning.validateSession.useMutation({ onSuccess: () => { toast.success("Sessão concluída. Agora é a escolha do prazo e o pagamento."); refetch(); }, onError: e => toast.error(e.message) });
  const reopen = trpc.planning.reopenSession.useMutation({ onSuccess: () => refetch(), onError: e => toast.error(e.message) });
  const checkout = trpc.planning.adminCheckout.useMutation({ onSuccess: r => setLink(r.url), onError: e => toast.error(e.message) });
  const release = trpc.planning.releaseTest.useMutation({ onSuccess: () => { toast.success("Planejamento liberado como teste."); refetch(); }, onError: e => toast.error(e.message) });

  if (plan.stage === "sessao") {
    const review = reviewSummary(data);
    const answered = data.questions.some(q => q.answer.trim()) || review.started;
    const checks = [
      { done: data.context.diagnosticValidated, label: review.started ? `Diagnóstico 360º validado com o cliente (${review.confirmed}/${review.findings} conferem · ${review.done}/${review.suggestions} recomendações efetivadas)` : "Diagnóstico 360º revisto e validado com o cliente", action: <span className="flex flex-wrap items-center gap-2"><GhostButton onClick={() => onNavigate("sessao")}>Abrir validação</GhostButton><label className="inline-flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={data.context.diagnosticValidated} onChange={e => update(d => ({ ...d, context: { ...d.context, diagnosticValidated: e.target.checked } }))} /> Marcar como validado</label></span> },
      { done: data.objectives.length > 0, label: `Objetivos alinhados na sessão (${data.objectives.length})`, action: <GhostButton onClick={() => onNavigate("objetivos")}>Alinhar objetivos</GhostButton> },
      { done: sourcesCount > 0 || answered, label: "Conversa registrada (transcrição, anotações, respostas do roteiro ou validação do diagnóstico)", action: <GhostButton onClick={() => onNavigate("sessao")}>Abrir sessão</GhostButton> },
    ];
    const ready = checks.every(c => c.done);
    return (
      <Section eyebrow="Contratação · etapa 1 de 3" title="Concluir a sessão de clareza" description="O planejamento só é liberado depois da sessão de clareza: diagnóstico validado, objetivos alinhados e escolha do prazo com pagamento. Nesta fase ficam disponíveis apenas o diagnóstico, a sessão e o alinhamento de objetivos.">
        <div className={`mb-4 rounded-2xl p-4 text-sm ${plan.sessionScheduledFor ? "bg-emerald-50 text-emerald-900" : "bg-[#faf8f5] text-[#4a433e]"}`}>
          {plan.sessionScheduledFor
            ? <>Sessão agendada pelo cliente para <strong>{new Date(plan.sessionScheduledFor).toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" })}</strong>. O evento e o link do Meet estão no seu Google Agenda.</>
            : bookingConfigured
              ? "O cliente ainda não informou um horário. Depois do relatório liberado, ele vê o botão para agendar na sua página do Google Agenda."
              : <>A agenda ainda não está configurada: cadastre no Manus o secret <code className="rounded bg-white px-1">CLARITY_BOOKING_URL</code> com o link da sua página de agendamento do Google Agenda.</>}
        </div>
        <ul className="space-y-2">
          {checks.map(check => (
            <li key={check.label} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2a2622]/10 p-3">
              <span className="flex items-center gap-2 text-sm">{check.done ? <CheckCircle2 className="h-5 w-5 text-emerald-700" /> : <Circle className="h-5 w-5 text-[#2a2622]/25" />}{check.label}</span>
              {check.action}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <PrimaryButton disabled={!ready || validate.isPending || saveState !== "saved"} onClick={() => validate.mutate({ planId: plan.id })}>{validate.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Concluir sessão e seguir para o prazo</PrimaryButton>
          {saveState !== "saved" && <span className="text-xs text-[#776e68]">Aguarde salvar…</span>}
        </div>
      </Section>
    );
  }

  if (plan.stage === "contratacao") {
    return (
      <Section eyebrow="Contratação · etapa 2 de 3" title="Escolha do prazo e pagamento" description={<>Cada prazo libera um conjunto de entregáveis proporcional ao período. {clientEnabled ? "O cliente também vê esta escolha na Minha área e pode pagar por lá; o plano é liberado assim que o pagamento é confirmado." : "Modo teste: o cliente ainda não vê esta escolha. Gere o link ou, se for um diagnóstico de teste, libere sem cobrança."}</>}
        actions={<GhostButton onClick={() => { if (window.confirm("Reabrir a sessão de clareza? A escolha do prazo volta a ficar bloqueada.")) reopen.mutate({ planId: plan.id }); }}>Reabrir sessão</GhostButton>}>
        <TierCards selected={period} onSelect={p => { setPeriod(p); setLink(null); }} objectivesCount={data.objectives.length} quotes={quotes} />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <PrimaryButton disabled={!period || checkout.isPending} onClick={() => period && checkout.mutate({ planId: plan.id, period })}>{checkout.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5" />} Gerar link de pagamento</PrimaryButton>
          {isTest && <GhostButton disabled={!period || release.isPending} onClick={() => period && release.mutate({ planId: plan.id, period })}>Liberar como teste (sem cobrança)</GhostButton>}
          {!period && <span className="text-xs text-[#776e68]">Selecione um prazo.</span>}
        </div>
        {link && (
          <div className="mt-4 rounded-2xl bg-[#faf8f5] p-4">
            <p className="text-xs font-semibold text-[#776e68]">Link do Mercado Pago ({period && PLAN_TIERS[period].label}) para enviar ao cliente. O plano é liberado automaticamente quando o pagamento é aprovado.</p>
            <div className="mt-2 flex gap-2"><input readOnly value={link} className="w-full rounded-xl border border-[#2a2622]/12 bg-white px-3 py-2 text-xs" onFocus={e => e.target.select()} /><GhostButton onClick={() => { void navigator.clipboard.writeText(link); toast.success("Link copiado."); }}><Copy className="h-3 w-3" /> Copiar</GhostButton></div>
          </div>
        )}
      </Section>
    );
  }

  const tier = plan.period ? PLAN_TIERS[plan.period] : null;
  const issues = tierViolations(data, plan.period);
  return (
    <Section eyebrow="Contratação · etapa 3 de 3" title={`Planejamento ${tier?.label ?? ""} liberado`} description="O prazo contratado define o horizonte do plano e os entregáveis disponíveis.">
      <div className="grid gap-4 md:grid-cols-[1fr_1.3fr]">
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-[#776e68]">Prazo</dt><dd className="font-semibold">{tier ? `${tier.label} · ${tier.months} meses` : "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[#776e68]">Valor</dt><dd className="font-semibold">{plan.paymentId === "teste-admin" ? "Teste (sem cobrança)" : plan.priceInCents != null ? formatBRL(plan.priceInCents / 100) : "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[#776e68]">Liberado em</dt><dd className="font-semibold">{plan.paidAt ? new Date(plan.paidAt).toLocaleString("pt-BR") : "—"}</dd></div>
          {plan.paymentId && plan.paymentId !== "teste-admin" && <div className="flex justify-between gap-3"><dt className="text-[#776e68]">Pagamento</dt><dd className="font-mono text-xs">{plan.paymentId}</dd></div>}
        </dl>
        <div className="rounded-2xl bg-[#faf8f5] p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">Incluso</p>
          <div className="mt-2">{tier && <DeliverableList items={tier.deliverables} />}</div>
        </div>
      </div>
      {issues.length > 0 && <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">Ajuste o plano ao prazo contratado</p><ul className="mt-1 list-disc pl-5">{issues.map(i => <li key={i}>{i}</li>)}</ul></div>}
    </Section>
  );
}

/** Tela para ferramentas fora do prazo contratado. */
export function LockedTool({ title, minimum, guide }: { title: string; minimum: PlanPeriod; guide?: GuideKey }) {
  return (
    <Section eyebrow="Não incluso neste prazo" title={guide ? TOOL_GUIDE[guide].name : title}>
      {guide && <p className="mb-4 text-sm leading-6 text-[#4a433e]"><strong>{TOOL_GUIDE[guide].question}</strong> {TOOL_GUIDE[guide].howToRead} <span className="text-[#776e68]">Método: {TOOL_GUIDE[guide].technical}.</span></p>}
      <div className="flex items-start gap-3 rounded-2xl bg-[#faf8f5] p-5 text-sm leading-6 text-[#4a433e]">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#a65e3f]" />
        <p>Esta ferramenta faz parte do plano <strong>{PLAN_TIERS[minimum].label}</strong> ou superior ({formatBRL(PLAN_TIERS[minimum].priceInCents / 100)}). Para incluí-la, é preciso contratar um prazo maior.</p>
      </div>
    </Section>
  );
}

export function PeriodPill({ period }: { period: PlanPeriod | null }) {
  if (!period) return <Pill>Prazo a definir</Pill>;
  return <Pill tone="accent">{PLAN_TIERS[period].label} · {PLAN_TIERS[period].months} meses</Pill>;
}
