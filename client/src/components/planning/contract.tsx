import { PLAN_HIGHLIGHT, PLAN_PERIODS, PLAN_TIERS, TOOL_GUIDE, quoteAllPeriods, reviewSummary, type PlanPriceQuote, formatBRL, tierViolations, type GuideKey, type PlanData, type PlanPeriod, type PlanStage } from "@shared/planning";
import { Check, CheckCircle2, Circle, Copy, ExternalLink, Loader2, Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { AreaField, GhostButton, Pill, PrimaryButton, Section, type Updater } from "./ui";
import { adjustmentSummary, fmtDate, type PlanAdjustment } from "@shared/planAdjustment";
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

type PlanInfo = { id: number; sessionScheduledFor?: Date | string | null; stage: PlanStage; period: PlanPeriod | null; paymentStatus: "pending" | "paid"; paymentId: string | null; paidAt: Date | string | null; priceInCents: number | null; sessionValidatedAt: Date | string | null; adjustment: PlanAdjustment | null; termsAcceptedAt?: Date | string | null };

function PaymentLink({ link }: { link: string }) {
  return (
    <div className="mt-4 rounded-2xl bg-[#faf8f5] p-4">
      <p className="text-xs font-semibold text-[#776e68]">Link do Mercado Pago para enviar ao cliente. A plataforma registra sozinha quando o pagamento é aprovado.</p>
      <div className="mt-2 flex gap-2"><input readOnly value={link} className="w-full rounded-xl border border-[#2a2622]/12 bg-white px-3 py-2 text-xs" onFocus={e => e.target.select()} /><GhostButton onClick={() => { void navigator.clipboard.writeText(link); toast.success("Link copiado."); }}><Copy className="h-3 w-3" /> Copiar</GhostButton></div>
    </div>
  );
}

const JOURNEY = ["Contratação", "Sessão de clareza", "Ajuste de prazo", "Plano liberado"] as const;
function JourneyBar({ current }: { current: number }) {
  return <ol className="mb-5 flex flex-wrap gap-2 text-[11px] font-semibold">{JOURNEY.map((label, i) => <li key={label} className={`flex items-center gap-1.5 rounded-full px-3 py-1 ${i < current ? "bg-emerald-50 text-emerald-800" : i === current ? "bg-[#2a2622] text-white" : "bg-[#faf8f5] text-[#776e68]"}`}>{i < current ? <Check className="h-3 w-3" /> : i + 1} {label}</li>)}</ol>;
}

/**
 * Contratação do planejamento, na ordem: pagamento → sessão de clareza (a partir do 8º dia) →
 * decisão sobre o prazo (manter, upgrade ou downgrade) → plano liberado para construir.
 */
export function ContractTab({ data, plan, bookingConfigured, bookableFrom, adjustmentPreview, sourcesCount, isTest, clientEnabled, saveState, refetch, onNavigate, quotes }: { data: PlanData; update: Updater; plan: PlanInfo; quotes?: Record<PlanPeriod, PlanPriceQuote>; bookingConfigured: boolean; bookableFrom: Date | string | null; adjustmentPreview: Record<PlanPeriod, number> | null; sourcesCount: number; isTest: boolean; clientEnabled: boolean; saveState: string; refetch: () => void; onNavigate: (tab: string) => void }) {
  const [period, setPeriod] = useState<PlanPeriod | null>(plan.period);
  const [link, setLink] = useState<string | null>(null);
  const [target, setTarget] = useState<PlanPeriod | null>(plan.period);
  const [note, setNote] = useState("");
  const fail = (e: { message: string }) => toast.error(e.message);
  const conclude = trpc.planning.concludeSession.useMutation({ onSuccess: r => { toast.success(r.adjustment ? "Sessão concluída. A sugestão de prazo já aparece na Minha área do cliente." : "Sessão concluída. Planejamento liberado para construir."); refetch(); }, onError: fail });
  const reopen = trpc.planning.reopenSession.useMutation({ onSuccess: () => refetch(), onError: fail });
  const checkout = trpc.planning.adminCheckout.useMutation({ onSuccess: r => setLink(r.url), onError: fail });
  const upgradeLink = trpc.planning.adminAdjustmentCheckout.useMutation({ onSuccess: r => setLink(r.url), onError: fail });
  const release = trpc.planning.releaseTest.useMutation({ onSuccess: () => { toast.success("Registrado como teste, sem cobrança."); refetch(); }, onError: fail });
  const respond = trpc.planning.adminRespondAdjustment.useMutation({ onSuccess: () => { toast.success("Resposta registrada. Planejamento liberado."); refetch(); }, onError: fail });
  const settle = trpc.planning.settleAdjustment.useMutation({ onSuccess: () => { toast.success("Registrado."); refetch(); }, onError: fail });
  const paid = plan.paymentStatus === "paid";
  const adjustment = plan.adjustment;

  // 1. Ainda não contratou.
  if (!paid) {
    const legacy = plan.stage === "contratacao";
    return (
      <Section eyebrow="Contratação · etapa 1 de 4" title="Aguardando a contratação" description={<>{clientEnabled ? "O cliente vê os prazos na Minha área, aceita as condições e paga por lá. Você também pode gerar o link e enviar." : "Modo teste: o cliente ainda não vê a contratação. Gere o link ou, se for teste, registre sem cobrança."} A sessão de clareza só é agendada depois do pagamento, a partir do 8º dia (fim do prazo de arrependimento).</>}>
        <JourneyBar current={0} />
        {legacy && <p className="mb-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">Este planejamento é do fluxo antigo: a sessão de clareza já foi feita antes da contratação. Ao confirmar o pagamento, ele é liberado direto para construir.</p>}
        <TierCards selected={period} onSelect={p => { setPeriod(p); setLink(null); }} objectivesCount={legacy ? data.objectives.length : undefined} quotes={quotes} />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <PrimaryButton disabled={!period || checkout.isPending} onClick={() => period && checkout.mutate({ planId: plan.id, period })}>{checkout.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5" />} Gerar link de pagamento</PrimaryButton>
          {isTest && <GhostButton disabled={!period || release.isPending} onClick={() => period && release.mutate({ planId: plan.id, period })}>Registrar contratação de teste (sem cobrança)</GhostButton>}
          {!period && <span className="text-xs text-[#776e68]">Selecione um prazo.</span>}
          {legacy && <GhostButton onClick={() => { if (window.confirm("Voltar este planejamento antigo para a etapa da sessão?")) reopen.mutate({ planId: plan.id }); }}>Reabrir sessão</GhostButton>}
        </div>
        {link && <PaymentLink link={link} />}
      </Section>
    );
  }

  const tier = plan.period ? PLAN_TIERS[plan.period] : null;
  const from = bookableFrom ? new Date(bookableFrom) : null;

  // 2. Pago: sessão de clareza e decisão sobre o prazo.
  if (plan.stage === "sessao") {
    const review = reviewSummary(data);
    const answered = data.questions.some(q => q.answer.trim()) || review.started;
    const checks = [
      { done: data.context.diagnosticValidated, label: review.started ? `Diagnóstico 360º validado com o cliente (${review.confirmed}/${review.findings} conferem · ${review.done}/${review.suggestions} recomendações efetivadas)` : "Diagnóstico 360º revisto e validado com o cliente", action: <GhostButton onClick={() => onNavigate("sessao")}>Validar diagnóstico</GhostButton> },
      { done: data.objectives.length > 0, label: `Objetivos alinhados na sessão (${data.objectives.length})`, action: <GhostButton onClick={() => onNavigate("objetivos")}>Alinhar objetivos</GhostButton> },
      { done: sourcesCount > 0 || answered, label: "Conversa registrada (transcrição, anotações, respostas do roteiro ou validação do diagnóstico)", action: <GhostButton onClick={() => onNavigate("sessao")}>Abrir sessão</GhostButton> },
    ];
    const ready = checks.every(c => c.done);
    const adjusting = target !== null && target !== plan.period;
    const amount = adjusting && adjustmentPreview && target ? adjustmentPreview[target] : 0;
    const upgrade = adjusting && target && plan.period ? PLAN_TIERS[target].months > PLAN_TIERS[plan.period].months : false;
    const overLimit = target ? data.objectives.length > PLAN_TIERS[target].maxObjectives : false;
    return (
      <Section eyebrow="Contratação · etapa 2 de 4" title="Sessão de clareza e prazo final" description={`Contratado: ${tier?.label ?? "—"} por ${plan.paymentId === "teste-admin" ? "teste (sem cobrança)" : plan.priceInCents != null ? formatBRL(plan.priceInCents / 100) : "—"}. Conclua a sessão e decida se o prazo continua o mesmo.`}>
        <JourneyBar current={1} />
        <div className={`mb-4 rounded-2xl p-4 text-sm ${plan.sessionScheduledFor ? "bg-emerald-50 text-emerald-900" : "bg-[#faf8f5] text-[#4a433e]"}`}>
          {plan.sessionScheduledFor
            ? <>Sessão agendada pelo cliente para <strong>{new Date(plan.sessionScheduledFor).toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" })}</strong>. O evento e o link do Meet estão no seu Google Agenda.</>
            : !bookingConfigured
              ? <>A agenda ainda não está configurada: cadastre no Manus o secret <code className="rounded bg-white px-1">CLARITY_BOOKING_URL</code> com o link da sua página de agendamento do Google Agenda.</>
              : from && from.getTime() > Date.now()
                ? <>Pagamento em {plan.paidAt ? fmtDate(plan.paidAt) : "—"}. O cliente vê o botão da agenda a partir de <strong>{fmtDate(from)}</strong> (8º dia, depois do prazo de arrependimento). Use estes dias para preparar a análise.</>
                : "O cliente já pode agendar a sessão na Minha área e ainda não informou o horário."}
        </div>
        <ul className="space-y-2">
          {checks.map(check => (
            <li key={check.label} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2a2622]/10 p-3">
              <span className="flex items-center gap-2 text-sm">{check.done ? <CheckCircle2 className="h-5 w-5 text-emerald-700" /> : <Circle className="h-5 w-5 text-[#2a2622]/25" />}{check.label}</span>
              {check.action}
            </li>
          ))}
        </ul>
        <div className="mt-5 rounded-2xl border border-[#2a2622]/10 p-4">
          <p className="text-sm font-semibold">Prazo após a análise</p>
          <p className="mt-1 text-xs leading-5 text-[#776e68]">Manter libera o planejamento. Sugerir outro prazo envia a proposta para a Minha área do cliente: no upgrade ele paga só a diferença; no downgrade, a diferença vira crédito em serviços por 6 meses ou é devolvida, se ele preferir. Valores pelas condições da contratação.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Prazo após a análise">
            {(["trimestral", "semestral", "anual"] as const).map(p => {
              const active = target === p;
              const same = p === plan.period;
              const diff = adjustmentPreview?.[p] ?? 0;
              const up = plan.period ? PLAN_TIERS[p].months > PLAN_TIERS[plan.period].months : false;
              return (
                <button key={p} type="button" role="radio" aria-checked={active} onClick={() => setTarget(p)} className={`rounded-xl border p-3 text-left text-sm ${active ? "border-[#a65e3f] bg-[#f8eee8]" : "border-[#2a2622]/10 hover:border-[#a65e3f]/40"}`}>
                  <span className="block font-semibold">{same ? `Manter ${PLAN_TIERS[p].label}` : `${up ? "Upgrade" : "Downgrade"} para ${PLAN_TIERS[p].label}`}</span>
                  <span className="block text-xs text-[#776e68]">{same ? "Sem diferença de valor" : up ? `Cliente paga ${formatBRL(diff / 100)}` : `${formatBRL(diff / 100)} em crédito ou devolução`}</span>
                </button>
              );
            })}
          </div>
          {adjusting && (
            <div className="mt-3">
              <p className="mb-1 text-xs font-semibold text-[#4a433e]">Por que este prazo é melhor para o cliente (aparece para ele)</p>
              <AreaField value={note} onChange={setNote} rows={3} placeholder={upgrade ? "Ex.: Os três objetivos que alinhamos pedem mais tempo de execução; em 6 meses dá para estruturar o comercial e medir os resultados." : "Ex.: Com um objetivo prioritário, 3 meses bastam para executar e medir. O crédito pode ser usado em tráfego pago."} />
              {upgrade && amount === 0 && <p className="mt-2 text-xs text-amber-800">O valor pago já cobre este prazo: não haverá diferença a cobrar.</p>}
            </div>
          )}
          {overLimit && target && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">Foram alinhados {data.objectives.length} objetivos; o prazo {PLAN_TIERS[target].label} comporta {PLAN_TIERS[target].maxObjectives}. Será preciso priorizar.</p>}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <PrimaryButton disabled={!ready || !target || conclude.isPending || saveState !== "saved" || (adjusting && !note.trim())} onClick={() => target && conclude.mutate({ planId: plan.id, decision: adjusting ? { kind: "ajustar", to: target, note } : { kind: "manter" } })}>{conclude.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {adjusting ? "Concluir sessão e enviar a sugestão" : "Concluir sessão e liberar o planejamento"}</PrimaryButton>
          {saveState !== "saved" && <span className="text-xs text-[#776e68]">Aguarde salvar…</span>}
          {adjusting && !note.trim() && <span className="text-xs text-[#776e68]">Escreva a justificativa para o cliente.</span>}
        </div>
      </Section>
    );
  }

  // 3. Ajuste de prazo aguardando o cliente.
  if (plan.stage === "contratacao" && adjustment?.status === "proposta") {
    const to = PLAN_TIERS[adjustment.to];
    const value = formatBRL(adjustment.amountInCents / 100);
    const busy = respond.isPending || settle.isPending || release.isPending || upgradeLink.isPending;
    return (
      <Section eyebrow="Contratação · etapa 3 de 4" title={adjustment.kind === "upgrade" ? `Upgrade para ${to.label} aguardando o cliente` : `Downgrade para ${to.label} aguardando o cliente`} description="A sugestão está na Minha área do cliente. Se ele responder por outro canal (WhatsApp, reunião), registre aqui. As ferramentas já estão abertas no prazo atual."
        actions={<GhostButton disabled={busy} onClick={() => { if (window.confirm("Reabrir a sessão? A sugestão some da Minha área do cliente.")) reopen.mutate({ planId: plan.id }); }}>Reabrir sessão</GhostButton>}>
        <JourneyBar current={2} />
        <p className="rounded-2xl bg-[#faf8f5] p-4 text-sm">{adjustmentSummary(adjustment)}</p>
        {adjustment.note && <blockquote className="mt-3 rounded-2xl border-l-4 border-[#a65e3f] bg-[#faf8f5] px-4 py-3 text-sm text-[#4a433e]">{adjustment.note}</blockquote>}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {adjustment.kind === "upgrade" ? (
            <>
              <PrimaryButton disabled={busy} onClick={() => upgradeLink.mutate({ planId: plan.id })}>{upgradeLink.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5" />} Gerar link da diferença ({value})</PrimaryButton>
              {isTest && <GhostButton disabled={busy} onClick={() => release.mutate({ planId: plan.id, period: adjustment.to })}>Registrar upgrade de teste (sem cobrança)</GhostButton>}
            </>
          ) : (
            <>
              <PrimaryButton disabled={busy} onClick={() => respond.mutate({ planId: plan.id, choice: "credito" })}>Cliente aceitou · crédito em serviços</PrimaryButton>
              <GhostButton disabled={busy} onClick={() => respond.mutate({ planId: plan.id, choice: "devolucao" })}>Cliente aceitou · quer devolução</GhostButton>
            </>
          )}
          <GhostButton disabled={busy} onClick={() => respond.mutate({ planId: plan.id, choice: "manter" })}>Cliente manteve o prazo</GhostButton>
          <GhostButton disabled={busy} onClick={() => { if (window.confirm("Cancelar a sugestão e seguir no prazo contratado?")) settle.mutate({ planId: plan.id, action: "cancelar" }); }}>Cancelar sugestão</GhostButton>
        </div>
        {link && <PaymentLink link={link} />}
      </Section>
    );
  }

  // 4. Liberado.
  const issues = tierViolations(data, plan.period);
  return (
    <Section eyebrow="Contratação · etapa 4 de 4" title={`Planejamento ${tier?.label ?? ""} liberado`} description="O prazo final define o horizonte do plano e os entregáveis disponíveis.">
      <JourneyBar current={4} />
      <div className="grid gap-4 md:grid-cols-[1fr_1.3fr]">
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-[#776e68]">Prazo</dt><dd className="font-semibold">{tier ? `${tier.label} · ${tier.months} meses` : "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[#776e68]">Valor</dt><dd className="font-semibold">{plan.paymentId === "teste-admin" ? "Teste (sem cobrança)" : plan.priceInCents != null ? formatBRL(plan.priceInCents / 100) : "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[#776e68]">Pago em</dt><dd className="font-semibold">{plan.paidAt ? new Date(plan.paidAt).toLocaleString("pt-BR") : "—"}</dd></div>
          {plan.sessionValidatedAt && <div className="flex justify-between gap-3"><dt className="text-[#776e68]">Sessão concluída</dt><dd className="font-semibold">{fmtDate(plan.sessionValidatedAt)}</dd></div>}
          {plan.termsAcceptedAt && <div className="flex justify-between gap-3"><dt className="text-[#776e68]">Condições aceitas</dt><dd className="font-semibold">{new Date(plan.termsAcceptedAt).toLocaleString("pt-BR")}</dd></div>}
          {plan.paymentId && plan.paymentId !== "teste-admin" && <div className="flex justify-between gap-3"><dt className="text-[#776e68]">Pagamento</dt><dd className="font-mono text-xs">{plan.paymentId}</dd></div>}
        </dl>
        <div className="rounded-2xl bg-[#faf8f5] p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a65e3f]">Incluso</p>
          <div className="mt-2">{tier && <DeliverableList items={tier.deliverables} />}</div>
        </div>
      </div>
      {adjustment && (
        <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-sm ${adjustment.status === "devolucao_pendente" ? "bg-amber-50 text-amber-900" : "bg-[#faf8f5]"}`}>
          <span>{adjustmentSummary(adjustment)}{adjustment.decidedBy === "consultora" ? " (registrado por você)" : ""}</span>
          {adjustment.status === "devolucao_pendente" && <GhostButton disabled={settle.isPending} onClick={() => { if (window.confirm(`Confirmar que você já devolveu ${formatBRL(adjustment.amountInCents / 100)} pelo Mercado Pago?`)) settle.mutate({ planId: plan.id, action: "devolvido" }); }}>Marcar como devolvido</GhostButton>}
        </div>
      )}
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
