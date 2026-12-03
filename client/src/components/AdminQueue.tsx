import { useMemo, useState } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { CheckCircle2, ClipboardList, ExternalLink, FileText, Gift, ListChecks, MessageCircle, MoreHorizontal, Sparkles } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { firstNameOf } from "@shared/names";
import { REVIEW_SLA_HOURS } from "@shared/product";
import { internalNumbers } from "@/components/AdminDashboard";
import { stageOf, type Stage } from "@shared/adminStage";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type Row = inferRouterOutputs<AppRouter>["admin"]["list"][number];

const STAGES: Record<Stage, { label: string; hint: string; chip: string }> = {
  to_review: { label: "Para analisar", hint: "Pago. Grave o vídeo, revise e libere.", chip: "bg-[#a65e3f] text-white" },
  awaiting_payment: { label: "Aguardando pagamento", hint: "Respondeu tudo e parou no pagamento.", chip: "bg-[#f6e7c8] text-[#7a5a14]" },
  answering: { label: "Respondendo", hint: "Começou e ainda não terminou o questionário.", chip: "bg-[#ece7e2] text-[#5f5650]" },
  released: { label: "Liberado", hint: "A cliente já pode ver o relatório completo.", chip: "bg-[#e3ebe1] text-[#4a6346]" },
};

const FILTERS: { id: "all" | Stage | "tests"; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "to_review", label: "Para analisar" },
  { id: "awaiting_payment", label: "Aguardando pagamento" },
  { id: "answering", label: "Respondendo" },
  { id: "released", label: "Liberados" },
  { id: "tests", label: "Testes" },
];

const ORDER: Record<Stage, number> = { to_review: 0, awaiting_payment: 1, answering: 2, released: 3 };

type Confirm = { kind: "courtesy" | "approve" | "delete"; row: Row } | null;

export function AdminQueue({ rows, onShowAnswers }: { rows: Row[]; onShowAnswers: (id: number) => void }) {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [confirm, setConfirm] = useState<Confirm>(null);
  const numbers = useMemo(() => internalNumbers(rows), [rows]);
  const plans = trpc.planning.list.useQuery(undefined, { retry: false });
  const planByAssessment = new Map((plans.data ?? []).map(plan => [plan.assessmentId, plan]));
  const refresh = () => utils.admin.list.invalidate();

  const grant = trpc.admin.grantCoupon.useMutation({
    onSuccess: (result, input) => {
      refresh();
      const row = rows.find(item => item.id === input.assessmentId);
      toast.success(result.draft ? "Cortesia liberada. Quando ela terminar de responder, o relatório entra em “Para analisar”." : "Cortesia liberada. O relatório entrou em “Para analisar”.", row?.phone ? { action: { label: "Avisar no WhatsApp", onClick: () => openWhatsApp(row, "courtesy") } } : undefined);
    },
    onError: error => toast.error(error.message),
  });
  const approve = trpc.admin.approve.useMutation({
    onSuccess: result => {
      refresh();
      if (!result.approved) return;
      if (result.emailSent) toast.success(`Relatório liberado. E-mail enviado para ${result.emailTo}.`);
      else toast.warning(`Relatório liberado, mas o e-mail não foi enviado${result.emailTo ? ` para ${result.emailTo}` : ""}. Avise pelo WhatsApp.`);
    },
    onError: error => toast.error(error.message),
  });
  const setStatus = trpc.admin.setStatus.useMutation({ onSuccess: () => { refresh(); toast.success("Status atualizado."); }, onError: error => toast.error(error.message) });
  const setTest = trpc.admin.setTest.useMutation({ onSuccess: result => { refresh(); toast.success(result.isTest ? "Marcado como teste: saiu das métricas." : "Voltou para as métricas."); }, onError: error => toast.error(error.message) });
  const deleteTest = trpc.admin.deleteTest.useMutation({ onSuccess: () => { refresh(); toast.success("Diagnóstico de teste excluído."); }, onError: error => toast.error(error.message) });
  const openPlan = trpc.planning.open.useMutation({ onSuccess: result => setLocation(`/admin/planejamento/${result.planId}`), onError: error => toast.error(error.message) });
  const busy = grant.isPending || approve.isPending || setStatus.isPending || setTest.isPending || deleteTest.isPending;

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: rows.length, tests: rows.filter(row => row.isTest).length };
    for (const row of rows) { const stage = stageOf(row); result[stage] = (result[stage] ?? 0) + 1; }
    return result;
  }, [rows]);

  const visible = rows
    .filter(row => filter === "all" ? true : filter === "tests" ? row.isTest : stageOf(row) === filter)
    .sort((a, b) => ORDER[stageOf(a)] - ORDER[stageOf(b)] || ms(b.updatedAt) - ms(a.updatedAt));

  const runConfirm = () => {
    if (!confirm) return;
    const id = confirm.row.id;
    if (confirm.kind === "courtesy") grant.mutate({ assessmentId: id, code: "CMEC100" });
    if (confirm.kind === "approve") approve.mutate({ assessmentId: id, status: "approved", note: "Aprovado no painel." });
    if (confirm.kind === "delete") deleteTest.mutate({ assessmentId: id, confirm: "EXCLUIR" });
    setConfirm(null);
  };

  const label = (row: Row) => `Nº ${String(numbers.get(row.id) ?? row.id).padStart(3, "0")}`;
  const who = (row: Row) => row.responsibleName?.trim() || row.companyName?.trim() || row.ownerEmail || "Responsável não informado";

  return <section className="mt-5 rounded-[2rem] border border-[#2a2622]/10 bg-white p-6 sm:p-8">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
      <div className="flex items-center gap-3"><ClipboardList className="h-5 w-5 text-[#a65e3f]" /><h2 className="font-serif text-2xl">Fila de trabalho</h2></div>
      <div className="flex flex-wrap gap-2">{FILTERS.map(item => <button key={item.id} type="button" onClick={() => setFilter(item.id)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${filter === item.id ? "bg-[#2a2622] text-white" : "border border-[#2a2622]/12 bg-white text-[#5f5650] hover:border-[#a65e3f]/50"}`}>{item.label}<span className={`ml-1.5 ${filter === item.id ? "text-white/70" : "text-[#a39a93]"}`}>{counts[item.id] ?? 0}</span></button>)}</div>
    </div>

    {visible.length === 0 ? <div className="mt-7 rounded-2xl bg-[#faf8f5] p-8 text-center text-sm text-[#776e68]">Nada por aqui.</div> : <ul className="mt-6 divide-y divide-[#2a2622]/10">
      {visible.map(row => {
        const stage = stageOf(row);
        const info = STAGES[stage];
        const deadline = row.paidAt ? new Date(new Date(row.paidAt).getTime() + REVIEW_SLA_HOURS * 3600000) : null;
        const late = stage === "to_review" && deadline !== null && Date.now() > deadline.getTime();
        const plan = planByAssessment.get(row.id);
        return <li key={row.id} className="flex flex-col gap-4 py-5 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-[#a39a93]">{label(row)}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${info.chip}`}>{info.label}</span>
              {row.isTest && <span className="rounded-full bg-[#eadfd6] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#a65e3f]">Teste</span>}
              {row.stripePaymentIntentId?.startsWith("cupom:") && <span className="rounded-full border border-[#a65e3f]/25 px-2 py-0.5 text-[10px] font-semibold text-[#a65e3f]">Cortesia {row.stripePaymentIntentId.slice(6)}</span>}
            </div>
            <p className="mt-1.5 truncate font-semibold">{who(row)}</p>
            <p className={`mt-0.5 text-xs ${late ? "font-semibold text-red-700" : "text-[#776e68]"}`}>
              {stage === "to_review" && deadline ? `${late ? "Atrasado · era para liberar até" : "Liberar até"} ${fmt(deadline)}${row.status === "in_review" ? " · em análise" : ""}`
                : stage === "answering" ? `Parou na etapa ${Math.min(row.currentStep ?? 0, 9)} de 9 · ${fmtDay(row.updatedAt)}`
                : stage === "awaiting_payment" ? `Nota ${row.overallScore ?? "—"} · concluiu em ${fmtDay(row.submittedAt ?? row.updatedAt)}`
                : `Nota ${row.overallScore ?? "—"} · ${fmtDay(row.updatedAt)}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {stage === "to_review" && <>
              <ActionButton primary icon={FileText} onClick={() => window.open(`/relatorio/${row.id}?revisao=1`, "_blank", "noopener")}>Analisar relatório</ActionButton>
              <ActionButton icon={CheckCircle2} disabled={busy} onClick={() => setConfirm({ kind: "approve", row })}>Aprovar e liberar</ActionButton>
            </>}
            {stage === "awaiting_payment" && <>
              <ActionButton primary icon={Gift} disabled={busy} onClick={() => setConfirm({ kind: "courtesy", row })}>Liberar sem custo</ActionButton>
              {row.phone && <ActionButton icon={MessageCircle} onClick={() => openWhatsApp(row, "payment")}>Lembrar no WhatsApp</ActionButton>}
            </>}
            {stage === "answering" && <>
              {row.phone && <ActionButton primary icon={MessageCircle} onClick={() => openWhatsApp(row, "finish")}>Lembrar no WhatsApp</ActionButton>}
              {row.paymentStatus !== "paid" && <ActionButton icon={Gift} disabled={busy} onClick={() => setConfirm({ kind: "courtesy", row })}>Liberar sem custo</ActionButton>}
            </>}
            {stage === "released" && <>
              <ActionButton primary icon={Sparkles} disabled={openPlan.isPending} onClick={() => plan ? setLocation(`/admin/planejamento/${plan.id}`) : openPlan.mutate({ assessmentId: row.id })}>{plan ? "Abrir planejamento" : "Iniciar planejamento"}</ActionButton>
              <ActionButton icon={ExternalLink} onClick={() => window.open(`/relatorio/${row.id}?revisao=1`, "_blank", "noopener")}>Ver relatório</ActionButton>
            </>}

            <DropdownMenu>
              <DropdownMenuTrigger asChild><button type="button" aria-label={`Mais ações do ${label(row)}`} className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2a2622]/12 text-[#5f5650] hover:border-[#a65e3f]/50"><MoreHorizontal className="h-4 w-4" /></button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onSelect={() => onShowAnswers(row.id)}><ListChecks className="mr-2 h-4 w-4" />Ver respostas</DropdownMenuItem>
                {stage !== "answering" && <DropdownMenuItem onSelect={() => window.open(`/relatorio/${row.id}?revisao=1`, "_blank", "noopener")}><FileText className="mr-2 h-4 w-4" />Abrir relatório</DropdownMenuItem>}
                {row.phone && <DropdownMenuItem onSelect={() => openWhatsApp(row, stage === "released" ? "released" : stage === "answering" ? "finish" : stage === "awaiting_payment" ? "payment" : "courtesy")}><MessageCircle className="mr-2 h-4 w-4" />Mensagem no WhatsApp</DropdownMenuItem>}
                {(stage === "to_review" || stage === "released") && <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-[#a39a93]">Status</DropdownMenuLabel>
                  {stage === "to_review" && row.status !== "in_review" && <DropdownMenuItem onSelect={() => setStatus.mutate({ assessmentId: row.id, status: "in_review" })}>Marcar “em análise”</DropdownMenuItem>}
                  {stage === "to_review" && row.status === "in_review" && <DropdownMenuItem onSelect={() => setStatus.mutate({ assessmentId: row.id, status: "submitted" })}>Tirar de “em análise”</DropdownMenuItem>}
                  {stage === "released" && <DropdownMenuItem onSelect={() => setStatus.mutate({ assessmentId: row.id, status: "in_review" })}>Voltar para análise (bloqueia o relatório)</DropdownMenuItem>}
                </>}
                <DropdownMenuSeparator />
                {!row.fromAdminAccount && <DropdownMenuItem onSelect={() => setTest.mutate({ assessmentId: row.id, isTest: !row.isTest })}>{row.isTest ? "Desmarcar teste" : "Marcar como teste"}</DropdownMenuItem>}
                {row.isTest && <DropdownMenuItem className="text-red-700 focus:text-red-700" onSelect={() => setConfirm({ kind: "delete", row })}>Excluir diagnóstico de teste</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </li>;
      })}
    </ul>}

    <AlertDialog open={confirm !== null} onOpenChange={open => { if (!open) setConfirm(null); }}>
      <AlertDialogContent>
        {confirm && <AlertDialogHeader>
          <AlertDialogTitle>{confirm.kind === "courtesy" ? `Liberar sem custo para ${who(confirm.row)}?` : confirm.kind === "approve" ? `Aprovar e liberar o relatório de ${who(confirm.row)}?` : "Excluir este diagnóstico de teste?"}</AlertDialogTitle>
          <AlertDialogDescription className="leading-6">
            {confirm.kind === "courtesy" ? (stageOf(confirm.row) === "answering"
              ? "O pagamento fica dispensado (cortesia CMEC100). Ela ainda precisa terminar de responder; quando terminar, o relatório entra em “Para analisar”."
              : "O pagamento fica dispensado (cortesia CMEC100) e o relatório entra em “Para analisar”, com prazo de " + REVIEW_SLA_HOURS + "h. Ela só vê o relatório completo depois que você aprovar.")
              : confirm.kind === "approve" ? "A cliente recebe o e-mail “Relatório Diagnóstico 360º” e passa a ver o relatório completo, com o seu vídeo, se já tiver adicionado."
              : "Isso apaga o diagnóstico e as respostas. Não dá para desfazer."}
          </AlertDialogDescription>
        </AlertDialogHeader>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={runConfirm} className={confirm?.kind === "delete" ? "bg-red-700 hover:bg-red-800" : "bg-[#a65e3f] hover:bg-[#86472f]"}>{confirm?.kind === "courtesy" ? "Liberar sem custo" : confirm?.kind === "approve" ? "Aprovar e liberar" : "Excluir"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

function ActionButton({ children, icon: Icon, primary, disabled, onClick }: { children: React.ReactNode; icon: typeof FileText; primary?: boolean; disabled?: boolean; onClick: () => void }) {
  return <button type="button" disabled={disabled} onClick={onClick} className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition disabled:opacity-50 ${primary ? "bg-[#a65e3f] text-white hover:bg-[#86472f]" : "border border-[#2a2622]/15 bg-white text-[#2a2622] hover:border-[#a65e3f]/50"}`}><Icon className="h-3.5 w-3.5" />{children}</button>;
}

type WhatsAppKind = "finish" | "payment" | "courtesy" | "released";

export function whatsappMessage(row: Pick<Row, "id" | "responsibleName">, kind: WhatsAppKind, origin: string) {
  const firstName = firstNameOf(row.responsibleName);
  const hello = `Olá${firstName ? `, ${firstName}` : ""}! Aqui é a Taynara. Tudo bem?`;
  if (kind === "finish") return `${hello}\n\nVi que você começou o seu Diagnóstico Estratégico 360º e parou no meio. Leva só uns minutinhos para terminar, e o resultado inicial sai na hora: ${origin}/diagnostico\n\nQualquer dúvida, é só me chamar. Conte comigo! 😘`;
  if (kind === "payment") return `${hello}\n\nVi que você concluiu o seu Diagnóstico Estratégico 360º 👏 O resultado inicial já está na sua área: ${origin}/resultado/${row.id}\n\nNo relatório completo eu confiro cada recomendação e gravo a leitura em vídeo do seu diagnóstico. Se ficou alguma dúvida antes de seguir, me chama aqui. Conte comigo! 😘`;
  if (kind === "courtesy") return `${hello}\n\nLiberei para você, sem custo, o relatório completo do seu Diagnóstico Estratégico 360º 🎁 Agora eu confiro cada recomendação e gravo a leitura em vídeo. Em até ${REVIEW_SLA_HOURS}h te aviso que está pronto, e você acessa por aqui: ${origin}/relatorio/${row.id}\n\nConte comigo! 😘`;
  return `${hello}\n\nA revisão do seu Diagnóstico Estratégico 360º foi concluída e o relatório final já está liberado: ${origin}/relatorio/${row.id}\n\nSugiro reservar um momento para ler com calma e discutir as perguntas estratégicas do final. Se quiser, posso te ajudar a transformar essas prioridades em plano no Planejamento Estratégico Inteligente. Conte comigo! 😘`;
}

function openWhatsApp(row: Row, kind: WhatsAppKind) {
  const digits = (row.phone ?? "").replace(/\D/g, "");
  const number = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  window.open(`https://wa.me/${number}?text=${encodeURIComponent(whatsappMessage(row, kind, window.location.origin))}`, "_blank", "noopener");
}

function ms(value: Date | string | null | undefined) { return value ? new Date(value).getTime() : 0; }
function fmt(date: Date) { return date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); }
function fmtDay(value: Date | string | null | undefined) { return value ? new Date(value).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—"; }
