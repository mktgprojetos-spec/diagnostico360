import { useMemo, useState } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { CheckCircle2, ExternalLink, FileText, Gift, ListChecks, Mail, MessageCircle, MoreHorizontal, NotebookPen, Search, Sparkles, Users, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { firstNameOf } from "@shared/names";
import { REVIEW_SLA_HOURS } from "@shared/product";
import { fmtDate, sessionBookableFrom } from "@shared/planAdjustment";
import { LEAD_STAGES, LEAD_STAGE_INFO, type LeadStage } from "@shared/leadStage";
import type { LeadFilter } from "@/components/AdminDashboard";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type Lead = inferRouterOutputs<AppRouter>["admin"]["leads"][number];
type Message = "start" | "finish" | "payment" | "courtesy" | "released" | "contract" | "interest" | "session" | "general";

const STAGE_TONE: Record<LeadStage, string> = {
  signed_up: "bg-[#ece7e2] text-[#5f5650]",
  started: "bg-[#ece7e2] text-[#5f5650]",
  answering: "bg-[#f3e4d9] text-[#86472f]",
  initial_result: "bg-[#f6e7c8] text-[#7a5a14]",
  to_review: "bg-[#a65e3f] text-white",
  report_sent: "bg-[#e3ebe1] text-[#4a6346]",
  report_viewed: "bg-[#d5e4d1] text-[#3d5839]",
  plan_interest: "bg-[#f6e7c8] text-[#7a5a14]",
  plan_checkout: "bg-[#f3d9c9] text-[#86472f]",
  plan_paid: "bg-[#5f5650] text-white",
  session_booked: "bg-[#2a2622] text-white",
};

const EMAIL_SUBJECT: Record<Message, string> = {
  start: "Seu Diagnóstico Estratégico 360º está esperando por você",
  finish: "Falta pouco para terminar o seu Diagnóstico 360º",
  payment: "Sobre o seu Diagnóstico Estratégico 360º",
  courtesy: "Liberei o seu relatório completo 🎁",
  released: "O seu relatório do Diagnóstico 360º está pronto",
  contract: "O próximo passo depois do seu Diagnóstico 360º",
  interest: "Ficou alguma dúvida sobre o planejamento?",
  session: "Sua sessão de clareza já pode ser agendada",
  general: "Diagnóstico Estratégico 360º",
};

type ContactChannel = "whatsapp" | "email" | "ligacao" | "reuniao" | "anotacao" | "outro";
const CHANNEL_LABEL: Record<ContactChannel, string> = { whatsapp: "WhatsApp", email: "E-mail", ligacao: "Ligação", reuniao: "Reunião", anotacao: "Anotação", outro: "Outro" };
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

const BOOKING_FALLBACK = "https://calendar.app.google/wssMYSfNUkYopJpRA";

type Confirm = { kind: "approve"; lead: Lead } | null;

export function LeadPipeline({ onShowAnswers, filter, onFilter }: { onShowAnswers: (assessmentId: number) => void; filter: LeadFilter; onFilter: (filter: LeadFilter) => void }) {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const leads = trpc.admin.leads.useQuery(undefined, { refetchInterval: 60000, refetchOnWindowFocus: true, staleTime: 30000 });
  const booking = trpc.planning.bookingUrl.useQuery(undefined, { retry: false, staleTime: 3600000 });
  const [showTests, setShowTests] = useState(false);
  const [search, setSearch] = useState("");
  // Lista longa em páginas de 30: abre rápido e o botão "Mostrar mais" carrega o resto.
  const [limit, setLimit] = useState(30);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [courtesyFor, setCourtesyFor] = useState<Lead | null>(null);
  const [courtesyInput, setCourtesyInput] = useState("");
  const openCourtesy = (lead: Lead) => { setCourtesyFor(lead); setCourtesyInput(""); };
  const [deleteFor, setDeleteFor] = useState<Lead | null>(null);
  const [emailFor, setEmailFor] = useState<{ lead: Lead; subject: string; text: string } | null>(null);
  const sendEmail = trpc.admin.sendLeadEmail.useMutation({ onSuccess: result => { refresh(); setEmailFor(null); toast.success(`E-mail enviado para ${result.to}, de contato@taynaracampos.com.br.`); }, onError: error => toast.error(error.message) });
  const openGmail = () => {
    if (!emailFor?.lead.email) return;
    const url = `https://mail.google.com/mail/?authuser=mkt.gprojetos@gmail.com&view=cm&fs=1&to=${encodeURIComponent(emailFor.lead.email)}&su=${encodeURIComponent(emailFor.subject)}&body=${encodeURIComponent(emailFor.text)}`;
    window.open(url, "_blank", "noopener");
    logContact.mutate({ userId: emailFor.lead.userId, date: todayISO(), channel: "email", note: `E-mail aberto no Gmail: “${emailFor.subject}”` });
    setEmailFor(null);
  };
  const [deleteTyped, setDeleteTyped] = useState("");
  const removeLead = trpc.admin.deleteLead.useMutation({ onSuccess: result => { refresh(); setDeleteFor(null); toast.success(`Lead ${result.email ?? ""} excluído.`); }, onError: error => toast.error(error.message) });
  const [noteFor, setNoteFor] = useState<Lead | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [noteDate, setNoteDate] = useState(todayISO());
  const [noteChannel, setNoteChannel] = useState<ContactChannel>("whatsapp");
  const [noteNext, setNoteNext] = useState("");

  const refresh = () => { utils.admin.leads.invalidate(); utils.admin.list.invalidate(); };
  const invites = trpc.admin.runDiagnosticInvites.useMutation({
    onSuccess: result => {
      refresh();
      if (result.skipped) toast.warning(`Convites não enviados: ${result.skipped}`);
      else if (!result.eligible) toast.info("Nenhum convite pendente: todos os cadastros com mais de 24 horas já foram convidados ou já fizeram o diagnóstico.");
      else toast.success(`${result.sent} convite(s) enviado(s)${result.failed ? `, ${result.failed} com falha` : ""}.`);
    },
    onError: error => toast.error(error.message),
  });
  const logContact = trpc.admin.addLeadContact.useMutation({ onSuccess: () => { refresh(); utils.admin.leadContacts.invalidate(); }, onError: error => toast.error(error.message) });
  const history = trpc.admin.leadContacts.useQuery({ userId: noteFor?.userId ?? 0 }, { enabled: Boolean(noteFor) });
  const grant = trpc.admin.grantCoupon.useMutation({
    onSuccess: (result, input) => {
      refresh();
      setCourtesyFor(null);
      const lead = (leads.data ?? []).find(item => item.assessment?.id === input.assessmentId);
      toast.success(result.alreadyPaid ? "Este diagnóstico já estava registrado como pago." : result.draft ? "Cortesia registrada. Quando ela terminar de responder, o relatório entra em “Para analisar”." : "Cortesia liberada. O relatório entrou em “Para analisar”.", lead && (lead.phone || lead.email) ? { action: { label: "Avisar a cliente", onClick: () => contact(lead, "courtesy") } } : undefined);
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
  const setTest = trpc.admin.setTest.useMutation({ onSuccess: result => { refresh(); toast.success(result.isTest ? "Marcado como teste." : "Voltou para os leads."); }, onError: error => toast.error(error.message) });
  const openPlan = trpc.planning.open.useMutation({ onSuccess: result => setLocation(`/admin/planejamento/${result.planId}`), onError: error => toast.error(error.message) });
  const busy = grant.isPending || approve.isPending;

  const all = leads.data ?? [];
  // Testes ficam escondidos, menos os que aguardam análise: todo relatório em revisão precisa poder ser aprovado.
  const pool = all.filter(lead => showTests || !lead.isTest || lead.stage === "to_review");
  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const lead of pool) result[lead.stage] = (result[lead.stage] ?? 0) + 1;
    return result;
  }, [pool]);
  const endOfToday = new Date(); endOfToday.setHours(23, 59, 59, 999);
  const term = search.trim().toLowerCase();
  const visible = pool
    .filter(lead => !filter?.stages || filter.stages.includes(lead.stage))
    .filter(lead => !filter?.followUp || (lead.nextFollowUpAt && new Date(lead.nextFollowUpAt).getTime() <= endOfToday.getTime()))
    .filter(lead => !filter?.userId || lead.userId === filter.userId)
    .filter(lead => !term || [lead.name, lead.email, lead.companyName, lead.phone].some(value => value?.toLowerCase().includes(term)));

  // Links das mensagens com o endereço da marca (redireciona para a plataforma mantendo o caminho).
  const origin = "https://diagnostico.taynaracampos.com.br";
  const bookingUrl = booking.data ?? BOOKING_FALLBACK;

  function contact(lead: Lead, kind: Message, channel: "whatsapp" | "email" = lead.phone ? "whatsapp" : "email") {
    const text = messageFor(lead, kind, origin, bookingUrl);
    if (channel === "whatsapp") {
      const digits = (lead.phone ?? "").replace(/\D/g, "");
      const number = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
      // Sem telefone cadastrado, o WhatsApp abre com a mensagem pronta para você escolher o contato.
      if (!number) toast.info("Este lead ainda não tem telefone cadastrado: escolha o contato no WhatsApp.");
      window.open(`https://wa.me/${number}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    } else if (lead.email) {
      setEmailFor({ lead, subject: EMAIL_SUBJECT[kind], text });
      return;
    } else { toast.error("Este lead não tem WhatsApp nem e-mail cadastrado."); return; }
    logContact.mutate({ userId: lead.userId, date: todayISO(), channel: "whatsapp", note: `Mensagem de WhatsApp: ${followUpLabel(lead.stage).toLowerCase()}` });
  }

  const messageKind = (stage: LeadStage): Message =>
    stage === "signed_up" || stage === "started" ? "start" : stage === "answering" ? "finish" : stage === "initial_result" ? "payment" : stage === "report_sent" ? "released" : stage === "report_viewed" ? "contract" : stage === "plan_interest" || stage === "plan_checkout" ? "interest" : stage === "plan_paid" ? "session" : "general";

  const openNote = (lead: Lead) => { setNoteFor(lead); setNoteDraft(""); setNoteDate(todayISO()); setNoteChannel("whatsapp"); setNoteNext(""); };
  const saveNote = () => {
    if (!noteFor) return;
    if (!noteDraft.trim() && !noteNext) { toast.error("Escreva a anotação deste contato."); return; }
    logContact.mutate({ userId: noteFor.userId, date: noteDate, channel: noteChannel, note: noteDraft.trim() || undefined, nextFollowUpDate: noteNext || undefined }, { onSuccess: () => { toast.success("Contato registrado no histórico."); setNoteDraft(""); setNoteNext(""); } });
  };
  const runConfirm = () => {
    if (!confirm?.lead.assessment) return;
    const id = confirm.lead.assessment.id;
    approve.mutate({ assessmentId: id, status: "approved", note: "Aprovado no painel." });
    setConfirm(null);
  };

  return <section id="leads" className="mt-5 scroll-mt-6 rounded-[2rem] border border-[#2a2622]/10 bg-white p-6 sm:p-8">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div><div className="flex items-center gap-3"><Users className="h-5 w-5 text-[#a65e3f]" /><h2 className="font-serif text-2xl">Acompanhamento de leads</h2></div><p className="mt-1 text-sm text-[#776e68]">Cada pessoa que deixou o e-mail, em que ponto parou e o próximo passo do seu follow-up.</p></div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex h-9 items-center gap-2 rounded-full border border-[#2a2622]/12 px-3 text-sm"><Search className="h-4 w-4 text-[#a39a93]" /><input value={search} onChange={event => { setSearch(event.target.value); setLimit(30); }} placeholder="Buscar nome, e-mail, empresa ou telefone" className="w-52 bg-transparent outline-none placeholder:text-[#a39a93]" /></label>
        <button type="button" disabled={invites.isPending} onClick={() => { if (window.confirm("Enviar agora o convite do diagnóstico para todos os leads que ainda não receberam? (quem se descadastrou fica de fora; o servidor já faz isso sozinho a cada hora)")) invites.mutate(); }} title="O servidor envia sozinho a cada hora. Use para enviar agora." className="rounded-full border border-[#a65e3f]/30 px-3 py-1 text-xs font-semibold text-[#86472f] hover:bg-[#f3ece6] disabled:opacity-50">{invites.isPending ? "Enviando convites…" : "Enviar convites pendentes"}</button>
        <label className="flex items-center gap-2 text-xs text-[#776e68]"><input type="checkbox" checked={showTests} onChange={event => setShowTests(event.target.checked)} className="accent-[#a65e3f]" />Mostrar testes</label>
      </div>
    </div>

    <div className="mt-5 flex flex-wrap items-center gap-2">
      <select value={filter?.stages?.length === 1 && !filter.userId ? filter.stages[0] : ""} onChange={event => onFilter(event.target.value ? { label: LEAD_STAGE_INFO[event.target.value as LeadStage].label, stages: [event.target.value as LeadStage] } : null)} className="h-9 rounded-full border border-[#2a2622]/12 bg-white px-3 text-sm outline-none focus:border-[#a65e3f]">
        <option value="">Todas as etapas ({pool.length})</option>
        {LEAD_STAGES.map(stage => <option key={stage} value={stage} disabled={!counts[stage]}>{LEAD_STAGE_INFO[stage].short} ({counts[stage] ?? 0})</option>)}
      </select>
      {filter && !(filter.stages?.length === 1 && !filter.userId && !filter.followUp) && <span className="inline-flex h-9 items-center gap-2 rounded-full bg-[#2a2622] pl-4 pr-2 text-sm text-white">{filter.label} · {visible.length}<button type="button" aria-label="Limpar filtro" onClick={() => onFilter(null)} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/15"><X className="h-3.5 w-3.5" /></button></span>}
      {filter?.stages?.length === 1 && !filter.userId && <button type="button" onClick={() => onFilter(null)} className="text-xs font-semibold text-[#a65e3f] hover:underline">Limpar filtro</button>}
    </div>
    {filter?.stages?.length === 1 && !filter.userId && <p className="mt-3 text-xs text-[#776e68]">Próximo passo: {LEAD_STAGE_INFO[filter.stages[0]].next}</p>}

    {leads.isLoading ? <p className="mt-8 text-sm text-[#776e68]">Carregando leads…</p> : visible.length === 0 ? <div className="mt-7 rounded-2xl bg-[#faf8f5] p-8 text-center text-sm text-[#776e68]">Nenhum lead com esse filtro.</div> : <ul className="mt-6 divide-y divide-[#2a2622]/10">
      {visible.slice(0, limit).map(lead => {
        const a = lead.assessment;
        const kind = messageKind(lead.stage);
        const deadline = a?.paidAt ? new Date(new Date(a.paidAt).getTime() + REVIEW_SLA_HOURS * 3600000) : null;
        const late = lead.stage === "to_review" && deadline !== null && Date.now() > deadline.getTime();
        const stalledDays = daysSince(lead.lastActivityAt);
        return <li key={lead.key} className="grid gap-4 py-5 lg:grid-cols-[1.2fr_1.3fr_auto] lg:items-center">
          <div className="min-w-0">
            <p className="truncate font-semibold">{lead.name || <span className="italic text-[#776e68]">Nome não informado</span>}{lead.isTest && <span className="ml-2 rounded-full bg-[#eadfd6] px-2 py-0.5 align-middle text-[10px] font-semibold uppercase tracking-wide text-[#a65e3f]">Teste</span>}</p>
            <p className="truncate text-xs text-[#776e68]">{[lead.companyName, lead.sector].filter(Boolean).join(" · ") || "Empresa não informada"}</p>
            <p className="mt-1 truncate text-xs text-[#a39a93]">{[lead.email, lead.phone].filter(Boolean).join(" · ")}</p>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STAGE_TONE[lead.stage]}`}>{LEAD_STAGE_INFO[lead.stage].short}</span>
              {a?.courtesy && <span className="rounded-full border border-[#a65e3f]/25 px-2 py-0.5 text-[10px] font-semibold text-[#a65e3f]">{a.courtesy}</span>}
            </div>
            <p className={`mt-1 text-xs ${late ? "font-semibold text-red-700" : "text-[#776e68]"}`}>{detailLine(lead, deadline, late, stalledDays)}</p>
            <p className="mt-2 text-xs text-[#776e68]"><span className="font-semibold text-[#5f5650]">Último contato:</span> {lead.lastContact ? <>{relative(lead.lastContact.contactedAt)} · {CHANNEL_LABEL[lead.lastContact.channel as ContactChannel] ?? lead.lastContact.channel}</> : "nenhum"}{lead.lastContact?.note && <> · <button type="button" onClick={() => openNote(lead)} className="italic underline-offset-2 hover:underline">“{lead.lastContact.note.length > 60 ? `${lead.lastContact.note.slice(0, 60)}…` : lead.lastContact.note}”</button></>}{lead.contactCount > 1 && <button type="button" onClick={() => openNote(lead)} className="ml-1 font-semibold text-[#a65e3f] underline-offset-2 hover:underline">ver {lead.contactCount} registros</button>}{lead.nextFollowUpAt && <span className={`ml-2 inline-block whitespace-nowrap rounded-full px-2 py-0.5 font-semibold ${new Date(lead.nextFollowUpAt).getTime() < Date.now() ? "bg-red-50 text-red-700" : "bg-[#f3ece6] text-[#86472f]"}`}>Próximo contato: {new Date(lead.nextFollowUpAt).toLocaleDateString("pt-BR")}</span>}</p>
            {(lead.diagnosticInviteSentAt || lead.emailOptOutAt) && <p className="mt-1 text-xs text-[#776e68]">{lead.diagnosticInviteSentAt && <span>Convite automático enviado em {new Date(lead.diagnosticInviteSentAt).toLocaleDateString("pt-BR")}</span>}{lead.diagnosticInviteSentAt && lead.emailOptOutAt && " · "}{lead.emailOptOutAt && <span className="font-semibold text-red-700">Pediu para não receber e-mails ({new Date(lead.emailOptOutAt).toLocaleDateString("pt-BR")})</span>}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {lead.stage === "to_review" && a && <>
              <ActionButton primary icon={FileText} onClick={() => window.open(`/relatorio/${a.id}?revisao=1`, "_blank", "noopener")}>Analisar relatório</ActionButton>
              <ActionButton icon={CheckCircle2} disabled={busy} onClick={() => setConfirm({ kind: "approve", lead })}>Aprovar e liberar</ActionButton>
            </>}
            {lead.stage === "initial_result" && a && <ActionButton primary icon={Gift} disabled={busy} onClick={() => openCourtesy(lead)}>Liberar sem custo</ActionButton>}
            {(lead.stage === "session_booked" || lead.stage === "plan_paid") && lead.plan && <ActionButton primary icon={Sparkles} onClick={() => setLocation(`/admin/planejamento/${lead.plan!.id}`)}>Abrir planejamento</ActionButton>}
            <ActionButton primary={!["initial_result", "to_review"].includes(lead.stage)} icon={MessageCircle} onClick={() => contact(lead, kind, "whatsapp")}>{followUpLabel(lead.stage)}</ActionButton>
            {lead.email && <ActionButton icon={Mail} onClick={() => contact(lead, kind, "email")}>E-mail</ActionButton>}

            <DropdownMenu>
              <DropdownMenuTrigger asChild><button type="button" aria-label="Mais ações" className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2a2622]/12 text-[#5f5650] hover:border-[#a65e3f]/50"><MoreHorizontal className="h-4 w-4" /></button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuItem onSelect={() => openNote(lead)}><NotebookPen className="mr-2 h-4 w-4" />Histórico e novo contato</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => contact(lead, kind, "whatsapp")}><MessageCircle className="mr-2 h-4 w-4" />Mensagem no WhatsApp</DropdownMenuItem>
                {lead.email && <DropdownMenuItem onSelect={() => contact(lead, kind, "email")}><Mail className="mr-2 h-4 w-4" />Mensagem por e-mail</DropdownMenuItem>}
                {a && a.status !== "draft" && <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => onShowAnswers(a.id)}><ListChecks className="mr-2 h-4 w-4" />Ver respostas</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => window.open(`/relatorio/${a.id}?revisao=1`, "_blank", "noopener")}><ExternalLink className="mr-2 h-4 w-4" />Abrir relatório</DropdownMenuItem>
                </>}
                {a && a.paymentStatus !== "paid" && lead.stage !== "initial_result" && <DropdownMenuItem onSelect={() => openCourtesy(lead)}><Gift className="mr-2 h-4 w-4" />{a.status === "approved" ? "Registrar cortesia (voucher)" : "Liberar sem custo (voucher)"}</DropdownMenuItem>}
                {a && a.status === "approved" && <DropdownMenuItem disabled={openPlan.isPending} onSelect={() => lead.plan ? setLocation(`/admin/planejamento/${lead.plan.id}`) : openPlan.mutate({ assessmentId: a.id })}><Sparkles className="mr-2 h-4 w-4" />{lead.plan ? "Abrir planejamento" : "Iniciar planejamento"}</DropdownMenuItem>}
                <DropdownMenuSeparator />
                {a && <DropdownMenuItem onSelect={() => setTest.mutate({ assessmentId: a.id, isTest: !a.isTest })}>{a.isTest ? "Desmarcar teste" : "Marcar como teste"}</DropdownMenuItem>}
                {!lead.isAdminAccount && <DropdownMenuItem className="text-red-700 focus:text-red-700" onSelect={() => { setDeleteFor(lead); setDeleteTyped(""); }}>Excluir lead</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </li>;
      })}
    </ul>}
    {visible.length > limit && <div className="mt-4 text-center"><button type="button" onClick={() => setLimit(current => current + 30)} className="rounded-full border border-[#2a2622]/15 px-4 py-2 text-sm font-semibold hover:bg-[#f1e8e1]">Mostrar mais ({visible.length - limit} restantes)</button></div>}

    <AlertDialog open={confirm !== null} onOpenChange={open => { if (!open) setConfirm(null); }}>
      <AlertDialogContent>
        {confirm && <AlertDialogHeader>
          <AlertDialogTitle>{`Aprovar e liberar o relatório de ${confirm.lead.name || confirm.lead.email}?`}</AlertDialogTitle>
          <AlertDialogDescription className="leading-6">A cliente recebe o e-mail “Relatório Diagnóstico 360º” e passa a ver o relatório completo, com o seu vídeo, se já tiver adicionado.</AlertDialogDescription>
        </AlertDialogHeader>}
        <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={runConfirm} className="bg-[#a65e3f] hover:bg-[#86472f]">Aprovar e liberar</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <Dialog open={courtesyFor !== null} onOpenChange={open => { if (!open) setCourtesyFor(null); }}>
      <DialogContent>
        {courtesyFor && <>
          <DialogHeader>
            <DialogTitle>{courtesyFor.assessment?.status === "approved" ? "Registrar cortesia" : "Liberar sem custo"} · {courtesyFor.name || courtesyFor.email}</DialogTitle>
            <DialogDescription className="leading-6">{courtesyFor.assessment?.status === "approved"
              ? "O relatório já está liberado. Informe o voucher usado: isso só registra a cortesia, sem mudar nada para a cliente e sem enviar e-mail."
              : courtesyFor.assessment?.status === "draft"
                ? "Informe o voucher. O pagamento fica dispensado; quando ela terminar de responder, o relatório entra em “Para analisar”."
                : `Informe o voucher. O pagamento fica dispensado e o relatório entra em “Para analisar”, com prazo de ${REVIEW_SLA_HOURS}h. Ela só vê o relatório completo depois que você aprovar.`}</DialogDescription>
          </DialogHeader>
          <form onSubmit={event => { event.preventDefault(); if (courtesyFor.assessment && courtesyInput.trim()) grant.mutate({ assessmentId: courtesyFor.assessment.id, code: courtesyInput.trim() }); }} className="space-y-3">
            <label className="block"><span className="text-sm font-semibold">Voucher</span>
              <input autoFocus value={courtesyInput} onChange={event => setCourtesyInput(event.target.value.toUpperCase().replace(/\s+/g, ""))} maxLength={30} placeholder="Ex.: DEZ100, PARCERIA2026" className="mt-2 h-11 w-full rounded-xl border border-[#2a2622]/15 px-4 text-sm uppercase tracking-wide outline-none focus:border-[#a65e3f]" /></label>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#776e68]">Sugestão:<button type="button" onClick={() => setCourtesyInput("DEZ100")} className="rounded-full border border-[#a65e3f]/30 px-2.5 py-1 font-semibold text-[#a65e3f] hover:bg-[#fbf1eb]">DEZ100</button></div>
            <p className="text-xs leading-5 text-[#776e68]">Pode ser qualquer código (letras, números, hífen). Ele aparece no painel como uma etiqueta com o nome do voucher. Um cupom cadastrado com desconto parcial não serve aqui, porque a cortesia libera sem custo.</p>
            <DialogFooter><button type="button" onClick={() => setCourtesyFor(null)} className="rounded-full border border-[#2a2622]/15 px-4 py-2 text-sm font-semibold">Cancelar</button><button type="submit" disabled={grant.isPending || courtesyInput.trim().length < 2} className="rounded-full bg-[#a65e3f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#86472f] disabled:opacity-50">{grant.isPending ? "Salvando…" : courtesyFor.assessment?.status === "approved" ? "Registrar cortesia" : "Liberar sem custo"}</button></DialogFooter>
          </form>
        </>}
      </DialogContent>
    </Dialog>

    <Dialog open={deleteFor !== null} onOpenChange={open => { if (!open) setDeleteFor(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Excluir {deleteFor?.name || deleteFor?.email}?</DialogTitle><DialogDescription className="leading-6">Apaga a conta, os dados do negócio, os diagnósticos, as respostas e os planejamentos deste lead. Não dá para desfazer. Use para testes ou cadastros indevidos. Leads com pagamento real não podem ser excluídos.</DialogDescription></DialogHeader>
        <label className="block text-sm"><span className="font-semibold">Digite EXCLUIR para confirmar</span><input value={deleteTyped} onChange={event => setDeleteTyped(event.target.value.toUpperCase())} className="mt-2 h-11 w-full rounded-xl border border-[#2a2622]/15 px-4 outline-none focus:border-red-700" /></label>
        <DialogFooter><button type="button" onClick={() => setDeleteFor(null)} className="rounded-full border border-[#2a2622]/15 px-4 py-2 text-sm font-semibold">Cancelar</button><button type="button" disabled={deleteTyped !== "EXCLUIR" || removeLead.isPending} onClick={() => deleteFor && removeLead.mutate({ userId: deleteFor.userId, confirm: "EXCLUIR" })} className="rounded-full bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">{removeLead.isPending ? "Excluindo…" : "Excluir"}</button></DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={emailFor !== null} onOpenChange={open => { if (!open) setEmailFor(null); }}>
      <DialogContent className="sm:max-w-xl">
        {emailFor && <>
          <DialogHeader><DialogTitle>E-mail para {emailFor.lead.name || emailFor.lead.email}</DialogTitle><DialogDescription>Para: {emailFor.lead.email}. Ajuste o texto se quiser. “Enviar agora” manda na hora, de contato@taynaracampos.com.br; as respostas chegam no seu Gmail.</DialogDescription></DialogHeader>
          <label className="block text-sm"><span className="font-semibold">Assunto</span><input value={emailFor.subject} onChange={event => setEmailFor(current => current && { ...current, subject: event.target.value })} maxLength={160} className="mt-1.5 h-10 w-full rounded-xl border border-[#2a2622]/15 px-3 outline-none focus:border-[#a65e3f]" /></label>
          <label className="block text-sm"><span className="font-semibold">Mensagem</span><textarea value={emailFor.text} onChange={event => setEmailFor(current => current && { ...current, text: event.target.value })} rows={9} className="mt-1.5 w-full resize-y rounded-xl border border-[#2a2622]/15 p-3 leading-6 outline-none focus:border-[#a65e3f]" /></label>
          <DialogFooter className="gap-2 sm:justify-between">
            <button type="button" onClick={openGmail} className="rounded-full border border-[#2a2622]/15 px-4 py-2 text-sm font-semibold">Abrir no Gmail</button>
            <button type="button" disabled={sendEmail.isPending || emailFor.text.trim().length < 10} onClick={() => sendEmail.mutate({ userId: emailFor.lead.userId, subject: emailFor.subject, text: emailFor.text })} className="rounded-full bg-[#a65e3f] px-5 py-2 text-sm font-semibold text-white hover:bg-[#86472f] disabled:opacity-50">{sendEmail.isPending ? "Enviando…" : "Enviar agora"}</button>
          </DialogFooter>
        </>}
      </DialogContent>
    </Dialog>

    <Dialog open={noteFor !== null} onOpenChange={open => { if (!open) setNoteFor(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Contatos · {noteFor?.name || noteFor?.email}</DialogTitle><DialogDescription>Cada contato fica registrado com a própria data e anotação. Os registros anteriores não são alterados. Só você vê.</DialogDescription></DialogHeader>
        <div className="rounded-2xl border border-[#a65e3f]/20 bg-[#fbf8f5] p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-[#a65e3f]">Novo registro</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm"><span className="font-semibold">Data do contato</span><input type="date" value={noteDate} max={todayISO()} onChange={event => setNoteDate(event.target.value || todayISO())} className="mt-1 h-10 w-full rounded-xl border border-[#2a2622]/15 bg-white px-3 outline-none focus:border-[#a65e3f]" /></label>
            <label className="block text-sm"><span className="font-semibold">Canal</span><select value={noteChannel} onChange={event => setNoteChannel(event.target.value as ContactChannel)} className="mt-1 h-10 w-full rounded-xl border border-[#2a2622]/15 bg-white px-3 outline-none focus:border-[#a65e3f]">{(Object.keys(CHANNEL_LABEL) as ContactChannel[]).map(channel => <option key={channel} value={channel}>{CHANNEL_LABEL[channel]}</option>)}</select></label>
          </div>
          <label className="mt-3 block text-sm"><span className="font-semibold">Anotação</span><textarea value={noteDraft} onChange={event => setNoteDraft(event.target.value)} rows={4} placeholder="Ex.: Pediu para falar na semana que vem; interessada no planejamento semestral." className="mt-1 w-full resize-y rounded-xl border border-[#2a2622]/15 bg-white p-3 leading-6 outline-none focus:border-[#a65e3f]" /></label>
          <label className="mt-3 block text-sm sm:w-1/2"><span className="font-semibold">Próximo contato (opcional)</span><input type="date" value={noteNext} min={todayISO()} onChange={event => setNoteNext(event.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#2a2622]/15 bg-white px-3 outline-none focus:border-[#a65e3f]" /></label>
          <div className="mt-4 flex justify-end"><button type="button" onClick={saveNote} disabled={logContact.isPending} className="rounded-full bg-[#a65e3f] px-5 py-2 text-sm font-semibold text-white hover:bg-[#86472f] disabled:opacity-50">{logContact.isPending ? "Registrando…" : "Registrar contato"}</button></div>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[#776e68]">Histórico</p>
          {history.isLoading ? <p className="mt-3 text-sm text-[#776e68]">Carregando…</p> : (history.data ?? []).length === 0 ? <p className="mt-3 text-sm text-[#776e68]">Nenhum contato registrado ainda.</p> : <ol className="mt-3 space-y-3 border-l-2 border-[#eadfd6] pl-4">
            {(history.data ?? []).map(item => <li key={item.id} className="relative"><span className="absolute -left-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full bg-[#a65e3f]" />
              <p className="text-xs font-semibold text-[#5f5650]">{new Date(item.contactedAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })} · {CHANNEL_LABEL[item.channel as ContactChannel] ?? item.channel}{item.nextFollowUpAt && <span className="ml-2 font-normal text-[#86472f]">→ próximo contato em {new Date(item.nextFollowUpAt).toLocaleDateString("pt-BR")}</span>}</p>
              {item.note ? <p className="mt-0.5 whitespace-pre-line text-sm leading-6 text-[#2a2622]">{item.note}</p> : <p className="mt-0.5 text-sm italic text-[#a39a93]">Sem anotação.</p>}
            </li>)}
          </ol>}
        </div>
        <DialogFooter><button type="button" onClick={() => setNoteFor(null)} className="rounded-full border border-[#2a2622]/15 px-4 py-2 text-sm font-semibold">Fechar</button></DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}

function ActionButton({ children, icon: Icon, primary, disabled, onClick }: { children: React.ReactNode; icon: typeof FileText; primary?: boolean; disabled?: boolean; onClick: () => void }) {
  return <button type="button" disabled={disabled} onClick={onClick} className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition disabled:opacity-50 ${primary ? "bg-[#a65e3f] text-white hover:bg-[#86472f]" : "border border-[#2a2622]/15 bg-white text-[#2a2622] hover:border-[#a65e3f]/50"}`}><Icon className="h-3.5 w-3.5" />{children}</button>;
}

function followUpLabel(stage: LeadStage) {
  if (stage === "to_review") return "WhatsApp";
  return stage === "signed_up" || stage === "started" ? "Convidar a começar" : stage === "answering" ? "Lembrar de terminar" : stage === "initial_result" ? "Fazer follow-up" : stage === "report_sent" ? "Avisar que está pronto" : stage === "report_viewed" ? "Convidar para o planejamento" : stage === "plan_interest" || stage === "plan_checkout" ? "Tirar dúvidas do planejamento" : "Lembrar de agendar a sessão";
}

function detailLine(lead: Lead, deadline: Date | null, late: boolean, stalledDays: number | null) {
  const a = lead.assessment;
  const idle = stalledDays === null ? "" : stalledDays === 0 ? "hoje" : `há ${stalledDays} ${stalledDays === 1 ? "dia" : "dias"}`;
  switch (lead.stage) {
    case "signed_up": return `Deixou o e-mail ${relative(lead.createdAt)} e não abriu o questionário.`;
    case "started": return `Abriu o questionário e não respondeu nenhuma etapa · última atividade ${idle}.`;
    case "answering": return `Parou na etapa ${Math.min(a?.currentStep ?? 0, 9)} de 9 · ${idle}.`;
    case "initial_result": return `Nota ${a?.overallScore ?? "—"} · concluiu ${a?.submittedAt ? relative(a.submittedAt) : idle}${a?.resultViewedAt ? " · viu o resultado inicial" : ""}.`;
    case "to_review": return deadline ? `${late ? "Atrasado · era para liberar até" : "Liberar até"} ${fmt(deadline)}.` : "Aguardando sua análise.";
    case "report_sent": return `Liberado${a?.reportEmailSentAt ? `, e-mail enviado ${relative(a.reportEmailSentAt)}` : " · envio do e-mail sem registro (liberado antes do acompanhamento ou e-mail falhou)"} · ainda não abriu.`;
    case "report_viewed": return `Abriu o relatório ${a?.reportViewedAt ? relative(a.reportViewedAt) : ""} · ainda não contratou o planejamento.`;
    case "plan_interest": return `Clicou no planejamento ${lead.planInterestAt ? relative(lead.planInterestAt) : ""} · ainda não abriu o pagamento.`;
    case "plan_checkout": return `Abriu o pagamento do planejamento ${lead.planCheckoutAt ? relative(lead.planCheckoutAt) : ""} · não concluiu.`;
    case "plan_paid": return lead.plan?.paidAt ? `Contratou o planejamento ${relative(lead.plan.paidAt)} · sessão a partir de ${fmtDate(sessionBookableFrom(lead.plan.paidAt))}, ainda não agendou.` : "Contratou o planejamento · falta agendar a sessão.";
    case "session_booked": return lead.plan?.sessionScheduledFor ? `Sessão marcada para ${fmt(new Date(lead.plan.sessionScheduledFor))}.` : "Agendou a sessão de clareza.";
  }
}

export function messageFor(lead: Pick<Lead, "name" | "assessment"> & { plan?: Lead["plan"] }, kind: Message, origin: string, bookingUrl: string) {
  const firstName = firstNameOf(lead.name);
  const hello = `Olá${firstName ? `, ${firstName}` : ""}! Aqui é a Taynara. Tudo bem?`;
  const id = lead.assessment?.id;
  switch (kind) {
    case "start": return `${hello}\n\nVi que você se cadastrou no Diagnóstico Estratégico 360º. Em uns 5 minutos você descobre o que está travando o seu negócio e já recebe as prioridades para agir primeiro: ${origin}/entrar\n\nQualquer dúvida, é só me chamar. Conte comigo! 😘`;
    case "finish": return `${hello}\n\nVi que você começou o seu Diagnóstico Estratégico 360º e parou no meio. Falta pouco, e o resultado inicial sai na hora: ${origin}/entrar\n\nQualquer dúvida, é só me chamar. Conte comigo! 😘`;
    case "payment": return `${hello}\n\nVi que você concluiu o seu Diagnóstico Estratégico 360º 👏 O resultado inicial está na sua área: ${origin}/resultado/${id}\n\nNo relatório completo eu confiro cada recomendação. Se ficou alguma dúvida antes de seguir, me chama aqui. Conte comigo! 😘`;
    case "courtesy": return `${hello}\n\nLiberei para você, sem custo, o relatório completo do seu Diagnóstico Estratégico 360º 🎁 Agora eu confiro cada recomendação. Em até ${REVIEW_SLA_HOURS}h te aviso que está pronto, e você acessa por aqui: ${origin}/relatorio/${id}\n\nConte comigo! 😘`;
    case "released": return `${hello}\n\nA revisão do seu Diagnóstico Estratégico 360º foi concluída e o relatório final já está liberado: ${origin}/relatorio/${id}\n\nSugiro reservar um momento para ler com calma. Conte comigo! 😘`;
    case "interest": return `${hello}\n\nVi que você deu uma olhada no Planejamento Estratégico Inteligente. Ficou alguma dúvida sobre os prazos, o que cada um inclui ou o pagamento? Posso te ajudar a escolher o que faz mais sentido para o momento do seu negócio. Se preferir, os detalhes estão na sua área: ${origin}/app\n\nConte comigo! 😘`;
    case "contract": return `${hello}\n\nVi que você já leu o relatório do seu Diagnóstico 360º. O próximo passo é transformar o diagnóstico em um plano: assim que você decide avançar, fazemos uma sessão de clareza para definir as metas e indicadores, priorizar os problemas e os projetos, e você recebe o plano de ação completo, com o roadmap para acompanhar. Os prazos e as condições estão na sua área: ${origin}/app\n\nSe quiser conversar antes, é só me chamar aqui. Conte comigo! 😘`;
    case "general": return `${hello}\n\nPassando para saber como você está e se posso ajudar em algo sobre o seu Diagnóstico Estratégico 360º. Sua área: ${origin}/app\n\nConte comigo! 😘`;
    case "session": {
      const from = lead.plan?.paidAt ? sessionBookableFrom(lead.plan.paidAt) : null;
      const when = from && from.getTime() > Date.now() ? ` (horários a partir de ${fmtDate(from)})` : "";
      return `${hello}\n\nObrigada pela confiança no Planejamento Estratégico Inteligente! 🎉 Você já pode agendar a sua sessão de clareza${when} pela sua área: ${origin}/app\n\nConte comigo! 😘`;
    }
  }
}

function ms(value: Date | string | null | undefined) { return value ? new Date(value).getTime() : 0; }
function daysSince(value: Date | string | null | undefined) { return value ? Math.max(0, Math.floor((Date.now() - ms(value)) / 86400000)) : null; }
function relative(value: Date | string) { const days = daysSince(value) ?? 0; return days === 0 ? "hoje" : days === 1 ? "ontem" : `há ${days} dias`; }
function fmt(date: Date) { return date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); }
