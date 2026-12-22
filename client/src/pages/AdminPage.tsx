import { Badge } from "@/components/ui/badge";
import { TEST_PROFILES, type TestProfile } from "@shared/testFixture";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Mail, Check, MessageCircle, ClipboardList, CreditCard, ExternalLink, ShieldAlert, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { firstNameOf } from "@shared/names";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { getDiagnosticDimensions } from "@shared/diagnostic";
import { REVIEW_SLA_HOURS } from "@shared/product";
import { AdminDashboard, internalNumbers, type LeadFilter } from "@/components/AdminDashboard";
import { LeadPipeline } from "@/components/LeadPipeline";

export default function AdminPage() {
  const [, setLocation] = useLocation();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [leadFilter, setLeadFilter] = useState<LeadFilter>(null);
  const applyFilter = (next: LeadFilter) => { setLeadFilter(next); requestAnimationFrame(() => document.getElementById("leads")?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  useEffect(() => { if (selectedId === null) return; const t = setTimeout(() => document.getElementById("detalhes-avaliacao")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); return () => clearTimeout(t); }, [selectedId]);
  const query = trpc.admin.list.useQuery(undefined, { refetchInterval: 60000, refetchOnWindowFocus: true });
  const plans = trpc.planning.list.useQuery(undefined, { retry: false });
  const createTest = trpc.admin.createFullTest.useMutation({ onSuccess: result => { toast.success(`Teste criado: diagnóstico nº ${result.assessmentId} aprovado e planejamento aberto.`); setLocation(`/admin/planejamento/${result.planId}`); }, onError: error => toast.error(error.message) });
  const openPlan = trpc.planning.open.useMutation({ onSuccess: result => setLocation(`/admin/planejamento/${result.planId}`), onError: error => toast.error(error.message) });
  const planByAssessment = new Map((plans.data ?? []).map(plan => [plan.assessmentId, plan]));
  const latest = trpc.assessment.latest.useQuery();
  const detail = trpc.admin.detail.useQuery({ assessmentId: selectedId ?? 0 }, { enabled: selectedId !== null });
  const setTest = trpc.admin.setTest.useMutation({ onSuccess: result => { query.refetch(); toast.success(result.isTest ? "Marcado como teste: saiu das métricas." : "Desmarcado: voltou para as métricas."); }, onError: error => toast.error(error.message) });
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const setStatus = trpc.admin.setStatus.useMutation({ onSuccess: () => { query.refetch(); toast.success("Status atualizado."); }, onError: error => toast.error(error.message) });
  const deleteTest = trpc.admin.deleteTest.useMutation({ onSuccess: () => { setConfirmDelete(null); setSelectedId(null); query.refetch(); toast.success("Diagnóstico de teste excluído."); }, onError: error => { setConfirmDelete(null); toast.error(error.message); } });
  const runAction = (item: (typeof rows)[number], action: string) => {
    if (action === "open") window.open(`/relatorio/${item.id}?revisao=1`, "_blank", "noopener");
    else if (action === "answers") setSelectedId(item.id);
    else if (action === "status:approved") approve.mutate({ assessmentId: item.id, status: "approved", note: "Aprovado no painel." });
    else if (action === "status:in_review") setStatus.mutate({ assessmentId: item.id, status: "in_review" });
    else if (action === "status:submitted") setStatus.mutate({ assessmentId: item.id, status: "submitted" });
    else if (action === "whatsapp") window.open(whatsappReleaseUrl(item), "_blank", "noopener");
    else if (action === "toggleTest") setTest.mutate({ assessmentId: item.id, isTest: !item.isTest });
    else if (action === "planning") openPlan.mutate({ assessmentId: item.id });
    else if (action === "delete") setConfirmDelete(item.id);
    else if (action === "coupon") grantCoupon.mutate({ assessmentId: item.id, code: "CMEC100" });
  };
  const grantCoupon = trpc.admin.grantCoupon.useMutation({ onSuccess: result => { query.refetch(); toast.success(result.draft ? "Liberado sem custo. A cliente ainda precisa terminar de responder o diagnóstico." : "Liberado sem custo com o cupom CMEC100. O relatório entrou na fila de análise."); }, onError: error => toast.error(error.message) });
  const approve = trpc.admin.approve.useMutation({ onSuccess: result => { query.refetch(); detail.refetch(); if (!result.approved) return; if (result.emailSent) toast.success(`Relatório liberado. E-mail enviado para ${result.emailTo}.`); else toast.warning(result.emailTo ? `Relatório liberado, mas o e-mail para ${result.emailTo} não foi enviado. Avise pelo WhatsApp.${result.emailError ? ` Motivo: ${result.emailError}` : ""}` : "Relatório liberado. Cliente sem e-mail cadastrado: avise pelo WhatsApp.", { duration: 15000 }); }, onError: error => toast.error(error.message) });

  if (query.isLoading) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] text-sm text-[#776e68]">Carregando painel…</div>;
  if (query.error) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6"><div className="max-w-md rounded-[2rem] border border-[#b98263]/30 bg-[#f8eee8] p-8 text-center"><ShieldAlert className="mx-auto h-8 w-8 text-[#9a573c]" /><h1 className="mt-4 font-serif text-3xl">Acesso restrito</h1><p className="mt-3 text-sm leading-6 text-[#7a5545]">Entre com o usuário e a senha administrativos para acessar este painel.</p><a href="/admin-login" className="mt-5 block text-sm font-semibold text-[#a65e3f]">Ir para o login administrativo</a></div></div>;

  const rows = query.data ?? [];
  const numbers = internalNumbers(rows);
  const selected = detail.data;
  const latestAssessment = latest.data?.assessment ?? null;
  return <div className="min-h-screen bg-[#faf8f5] text-[#2a2622]"><header className="border-b border-[#2a2622]/10 bg-white px-5 py-4 lg:px-10"><div className="mx-auto flex max-w-7xl items-center justify-between"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-xs font-bold text-white">D3</span><div><p className="font-serif leading-none">Painel administrativo</p><p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Diagnóstico Estratégico 360º</p></div></div><div className="flex flex-wrap items-center gap-2"><FullTestButton pending={createTest.isPending} onCreate={profile => createTest.mutate({ profile })} /><Button variant="outline" onClick={() => setLocation("/admin/email-marketing")} className="rounded-full"><Mail className="mr-2 h-4 w-4" /> E-mail marketing</Button><Button variant="outline" onClick={() => setLocation("/admin/configuracoes")} className="rounded-full"><Settings className="mr-2 h-4 w-4" /> Configurações</Button><Button variant="outline" onClick={() => setLocation("/app")} className="rounded-full"><ArrowLeft className="mr-2 h-4 w-4" /> Minha área</Button></div></div></header><main className="mx-auto max-w-7xl px-5 py-10 lg:px-10"><h1 className="sr-only">Painel administrativo</h1>{import.meta.env.DEV && <section className="mt-10 rounded-[2rem] border border-[#a65e3f]/20 bg-[#f1e8e1] p-6 sm:p-8"><div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start"><div><div className="flex items-center gap-3"><CreditCard className="h-5 w-5 text-[#a65e3f]" /><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Laboratório de pagamentos</p></div><h2 className="mt-3 font-serif text-3xl">Teste o fluxo completo com credenciais de teste</h2><p className="mt-3 max-w-2xl text-sm leading-7 text-[#6b625c]">Use sua própria conta para cadastrar a empresa, responder o diagnóstico, abrir o checkout do Mercado Pago e confirmar a liberação do resultado. Nenhuma cobrança real é realizada neste ambiente.</p></div><Badge className="w-fit bg-[#a65e3f] text-white">Mercado Pago · teste</Badge></div><div className="mt-7 grid gap-4 lg:grid-cols-[1.2fr_.8fr]"><div className="rounded-2xl bg-white p-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#a65e3f]">Status do seu teste</p>{latest.isLoading ? <p className="mt-4 text-sm text-[#776e68]">Consultando seu último diagnóstico…</p> : latestAssessment ? <div className="mt-4 flex flex-wrap items-center gap-3"><Badge variant="outline">Diagnóstico #{String(latestAssessment.id).padStart(4, "0")}</Badge><Badge variant={latestAssessment.paymentStatus === "paid" ? "default" : "outline"}>{latestAssessment.paymentStatus === "paid" ? "Pagamento confirmado" : "Aguardando pagamento"}</Badge><Button size="sm" onClick={() => setLocation(`/resultado/${latestAssessment.id}`)} className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">Abrir fluxo <ExternalLink className="ml-2 h-3.5 w-3.5" /></Button></div> : <p className="mt-4 text-sm leading-6 text-[#776e68]">Ainda não há diagnóstico na sua conta. Comece pela Minha área para criar um.</p>}</div><div className="rounded-2xl border border-[#a65e3f]/15 bg-white/60 p-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#a65e3f]">Cartão de teste Mercado Pago</p><p className="mt-3 font-mono text-lg">5031 4332 1540 6351</p><p className="mt-2 text-xs leading-5 text-[#776e68]">Mastercard de teste: validade 11/30, CVV 123, titular APRO (aprovado). Pague logado com um usuário de teste comprador.</p></div></div><div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#776e68]"><span>1. Cadastre a empresa</span><span>2. Responda e envie</span><span>3. Pague no Checkout</span><span>4. Confirme o resultado liberado</span></div><Button variant="outline" onClick={() => setLocation("/app")} className="mt-5 rounded-full border-[#a65e3f]/30 bg-white">Ir para Minha área <ArrowRightIcon /></Button></section>}{selectedId !== null && <section id="detalhes-avaliacao" className="scroll-mt-6 mt-5 rounded-[2rem] border-2 border-[#a65e3f]/40 bg-white p-6 shadow-[0_18px_50px_rgba(42,38,34,.08)] sm:p-8"><div className="mb-4 flex justify-end"><button type="button" onClick={() => setSelectedId(null)} className="rounded-full border border-[#2a2622]/15 px-3 py-1 text-xs font-semibold text-[#5f5650] hover:bg-[#f1e8e1]">Fechar revisão</button></div>{detail.isLoading ? <p className="text-sm text-[#776e68]">Carregando respostas…</p> : selected ? <><div className="flex flex-col justify-between gap-4 border-b border-[#2a2622]/10 pb-6 sm:flex-row sm:items-start"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Revisão nº {String(numbers.get(selected.assessment.id) ?? selected.assessment.id).padStart(3, "0")}</p><h2 className="mt-2 font-serif text-3xl">{selected.company?.responsibleName?.trim() || selected.company?.name || "Responsável não informado"}</h2><p className="mt-2 text-sm text-[#776e68]">{selected.company?.sector} · {selected.result.completionPercent}% respondido · confiança {selected.result.confidenceLabel.toLowerCase()}</p></div><div className="flex gap-2"><Badge variant="outline">{statusLabel(selected.assessment.status)}</Badge><Button variant="ghost" onClick={() => setSelectedId(null)}>Fechar</Button></div></div><div className="mt-7 grid gap-5 md:grid-cols-2">{getDiagnosticDimensions(selected.assessment.version).map(dimension => { const result = selected.result.dimensions.find(item => item.id === dimension.id); return <div key={dimension.id} className="rounded-2xl border border-[#2a2622]/10 p-5"><div className="flex justify-between gap-4"><h3 className="font-semibold">{dimension.title}</h3><span className="font-mono text-sm text-[#a65e3f]">{result?.score ?? "—"}</span></div><p className="mt-1 text-xs text-[#776e68]">{result?.label} · {result?.answered}/{result?.total} respostas</p><div className="mt-4 space-y-2">{dimension.questions.map(question => { const answer = selected.answers.find(item => item.questionId === question.id)?.value; return <div key={question.id} className="flex items-start justify-between gap-3 text-xs"><span className="leading-5 text-[#776e68]">{question.id} · {question.text}</span><span className="shrink-0 rounded-full bg-[#f1e8e1] px-2 py-1 font-mono font-semibold text-[#a65e3f]">{answer === null || answer === undefined ? "N/I" : answer}</span></div>; })}</div></div>; })}</div></> : <p className="text-sm text-[#776e68]">Detalhes indisponíveis.</p>}</section>}<AdminDashboard rows={rows} onFilter={applyFilter} /><LeadPipeline onShowAnswers={setSelectedId} filter={leadFilter} onFilter={setLeadFilter} /></main></div>;
}
/** Cria um teste completo (diagnóstico respondido, pago sem cobrança e aprovado) e abre o planejamento. */
function FullTestButton({ pending, onCreate }: { pending: boolean; onCreate: (profile: TestProfile) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <Button onClick={() => setOpen(v => !v)} disabled={pending} className="rounded-full bg-[#2a2622] text-white hover:bg-black" aria-expanded={open}>{pending ? "Criando teste…" : "Criar teste completo"}</Button>
      {open && !pending && (
        <div className="absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-[#2a2622]/10 bg-white p-3 text-left shadow-xl">
          <p className="px-2 pb-2 text-xs leading-5 text-[#776e68]">Cria na sua conta um diagnóstico de teste já respondido, pago sem cobrança e aprovado (sem enviar e-mail), e abre o planejamento dele. Fica marcado como teste, fora das métricas.</p>
          {(Object.keys(TEST_PROFILES) as TestProfile[]).map(profile => (
            <button key={profile} type="button" onClick={() => { setOpen(false); onCreate(profile); }} className="block w-full rounded-xl px-3 py-2.5 text-left hover:bg-[#f1e8e1]">
              <span className="block text-sm font-semibold">{TEST_PROFILES[profile].label}</span>
              <span className="block text-xs text-[#776e68]">{TEST_PROFILES[profile].hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function ArrowRightIcon() { return <ExternalLink className="ml-2 h-4 w-4" />; }
function statusLabel(status: string) { return status === "draft" ? "Em andamento" : status === "submitted" ? "Enviado" : status === "in_review" ? "Em revisão" : status === "approved" ? "Aprovado" : status; }
function whatsappReleaseUrl(item: { id: number; phone: string | null; responsibleName: string | null }) {
  const digits = (item.phone ?? "").replace(/\D/g, "");
  const number = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const firstName = firstNameOf(item.responsibleName);
  const message = `Olá${firstName ? `, ${firstName}` : ""}! Aqui é a Taynara. Tudo bem?\n\nA revisão do seu Diagnóstico Estratégico 360º foi concluída e o relatório final já está liberado: https://diagnostico.taynaracampos.com.br/relatorio/${item.id}\n\nSugiro reservar um momento para ler com calma e discutir as perguntas estratégicas do final. Se quiser, posso te ajudar a transformar essas prioridades em plano no Planejamento Estratégico Inteligente. Conte comigo! 😘`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
