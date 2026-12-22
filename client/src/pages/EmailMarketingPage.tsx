import { useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { ArrowLeft, CalendarClock, CheckCircle2, Mail, MailOpen, MessageCircle, MousePointerClick, Pause, Play, Plus, Reply, Send, ShieldAlert, Trash2, Upload, UserMinus, Users } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { JourneyTab } from "./MarketingJourneyTab";
import { MKT_ORIGIN_LABEL, MKT_ORIGINS, parseContactsCsv, renderCampaignEmail, type MktOrigin } from "@shared/marketing";

type Tab = "campanhas" | "acompanhamento" | "contatos";
type Audience = { tags?: string[]; origins?: MktOrigin[]; notOpenedCampaignId?: number };
type Draft = { id?: number; name: string; subject: string; body: string; audience: Audience; locked?: boolean };

const EMPTY_DRAFT: Draft = { name: "", subject: "", body: "Olá, {{nome}}! Tudo bem?\n\n", audience: {} };
const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  rascunho: { label: "Rascunho", tone: "bg-[#ece7e2] text-[#5f5650]" },
  agendada: { label: "Agendada", tone: "bg-[#e1e8f0] text-[#2f4a66]" },
  enviando: { label: "Enviando", tone: "bg-[#f6e7c8] text-[#7a5a14]" },
  pausada: { label: "Pausada", tone: "bg-[#ece7e2] text-[#5f5650]" },
  enviada: { label: "Enviada", tone: "bg-[#e3ebe1] text-[#4a6346]" },
};
/** Data e hora no horário de Brasília, ex.: "ter., 22/12 às 09:00". */
const whenLabel = (value: Date | string) => {
  const date = new Date(value);
  const day = date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit" });
  const time = date.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  return `${day} às ${time}`;
};
/** Valor padrão do campo de agendamento: amanhã às 9h (horário do computador). */
const defaultScheduleInput = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T09:00`;
};
const pct = (value: number, total: number) => (total ? `${Math.round((value / total) * 100)}%` : "—");

export default function EmailMarketingPage() {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const overview = trpc.marketing.overview.useQuery(undefined, { refetchInterval: 30000, refetchOnWindowFocus: true, retry: false });
  const [tab, setTab] = useState<Tab>("campanhas");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [openCampaign, setOpenCampaign] = useState<number | null>(null);
  const refresh = () => utils.marketing.overview.invalidate();

  if (overview.error) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6"><div className="max-w-md rounded-[2rem] border border-[#b98263]/30 bg-[#f8eee8] p-8 text-center"><ShieldAlert className="mx-auto h-8 w-8 text-[#a65e3f]" /><p className="mt-3 font-semibold">Área restrita à administradora.</p><Button onClick={() => setLocation("/admin")} className="mt-5 rounded-full">Voltar ao painel</Button></div></div>;
  const data = overview.data;

  return <div className="min-h-screen bg-[#faf8f5] text-[#2a2622]">
    <header className="border-b border-[#2a2622]/10 bg-white px-5 py-4 lg:px-10"><div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
      <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-white"><Mail className="h-4 w-4" /></span><div><p className="font-serif leading-none">E-mail marketing</p><p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Envio por contato@taynaracampos.com.br</p></div></div>
      <Button variant="outline" onClick={() => setLocation("/admin")} className="rounded-full"><ArrowLeft className="mr-2 h-4 w-4" /> Painel</Button>
    </div></header>
    <main className="mx-auto max-w-7xl px-5 py-8 lg:px-10">
      <h1 className="sr-only">E-mail marketing</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Users} label="Contatos ativos" value={data ? data.contacts.filter(contact => contact.status === "ativo").length : "…"} hint={data ? `${data.contacts.filter(contact => contact.status === "descadastrado").length} descadastrados` : ""} />
        <Stat icon={Send} label="Enviados hoje" value={data ? `${data.sentToday} / ${data.dailyLimit}` : "…"} hint="Limite diário do plano grátis da Brevo (50 ficam para os e-mails da plataforma)" />
        <Stat icon={Mail} label="Campanhas" value={data ? data.campaigns.length : "…"} hint={data ? `${data.campaigns.filter(c => c.status === "enviando").length} enviando agora` : ""} />
        <Stat icon={MailOpen} label="Abertura média" value={data ? avgRate(data.campaigns, "opened") : "…"} hint="Entre os e-mails já enviados" />
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-full border border-[#2a2622]/10 bg-white p-1">{(["campanhas", "acompanhamento", "contatos"] as Tab[]).map(item => <button key={item} type="button" onClick={() => setTab(item)} className={`rounded-full px-5 py-2 text-sm font-semibold capitalize ${tab === item ? "bg-[#2a2622] text-white" : "text-[#5f5650]"}`}>{item}</button>)}</div>
        {tab === "campanhas" && <Button onClick={() => setDraft({ ...EMPTY_DRAFT })} className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]"><Plus className="mr-2 h-4 w-4" /> Nova campanha</Button>}
      </div>

      {tab === "campanhas" && <section className="mt-5 space-y-3">
        {!data ? <p className="text-sm text-[#776e68]">Carregando…</p> : data.campaigns.length === 0 ? <Empty text="Nenhuma campanha ainda. Importe seus contatos na aba Contatos e crie a primeira campanha." /> : data.campaigns.map(campaign => {
          const s = campaign.stats;
          const status = STATUS_LABEL[campaign.status] ?? STATUS_LABEL.rascunho;
          return <article key={campaign.id} className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-5">
            <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${status.tone}`}>{status.label}</span><p className="truncate font-semibold">{campaign.name}</p></div><p className="mt-1 truncate text-sm text-[#776e68]">Assunto: {campaign.subject}</p>
                {campaign.status === "agendada" && campaign.scheduledAt && <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#2f4a66]"><CalendarClock className="h-4 w-4" /> Começa a sair {whenLabel(campaign.scheduledAt)} (horário de Brasília)</p>}
                {campaign.status === "rascunho" && campaign.scheduledAt && new Date(campaign.scheduledAt).getTime() < Date.now() && <p className="mt-1 text-sm font-semibold text-red-700">O agendamento de {whenLabel(campaign.scheduledAt)} não saiu: não havia nenhum contato ativo no público. Confira o público e agende de novo.</p>}
                {campaign.startedAt && campaign.scheduledAt && campaign.status !== "rascunho" && campaign.status !== "agendada" && <p className="mt-1 text-xs text-[#776e68]">Agendada para {whenLabel(campaign.scheduledAt)}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {campaign.status === "rascunho" && <><Button variant="outline" className="rounded-full" onClick={() => setDraft({ id: campaign.id, name: campaign.name, subject: campaign.subject, body: campaign.body, audience: campaign.audience as Audience })}>Editar e enviar</Button><DeleteDraft id={campaign.id} onDone={refresh} /></>}
                {campaign.status === "agendada" && <><Button variant="outline" className="rounded-full" onClick={() => setDraft({ id: campaign.id, name: campaign.name, subject: campaign.subject, body: campaign.body, audience: campaign.audience as Audience, locked: true })}>Ver e editar</Button><Unschedule id={campaign.id} onDone={refresh} /></>}
                {campaign.status !== "rascunho" && campaign.status !== "agendada" && <Button variant="outline" className="rounded-full" onClick={() => setOpenCampaign(campaign.id)}>Ver contatos e follow-up</Button>}
                {(campaign.status === "enviando" || campaign.status === "pausada") && <PauseButton id={campaign.id} paused={campaign.status === "pausada"} onDone={refresh} />}
                {campaign.status === "enviada" && <Button variant="outline" className="rounded-full" onClick={() => setDraft({ name: `${campaign.name} · reenvio para quem não abriu`, subject: campaign.subject, body: campaign.body, audience: { notOpenedCampaignId: campaign.id } })}>Reenviar para quem não abriu</Button>}
              </div>
            </div>
            {campaign.status !== "rascunho" && campaign.status !== "agendada" && <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-7">
              <Metric label="Na fila" value={s.queued} />
              <Metric label="Enviados" value={s.sent} />
              <Metric label="Abriram" value={s.opened} rate={pct(s.opened, s.sent)} />
              <Metric label="Clicaram" value={s.clicked} rate={pct(s.clicked, s.sent)} />
              <Metric label="Responderam" value={s.replied} rate={pct(s.replied, s.sent)} />
              <Metric label="Descadastros" value={s.unsubscribed} />
              <Metric label="Erros" value={s.failed} alert={s.failed > 0} />
            </div>}
          </article>;
        })}
      </section>}

      {tab === "acompanhamento" && <JourneyTab />}

      {tab === "contatos" && data && <ContactsTab contacts={data.contacts} onDone={refresh} />}
    </main>

    {draft && data && <CampaignEditor draft={draft} tags={data.tags} campaigns={data.campaigns.filter(c => c.status === "enviada")} dailyLimit={data.dailyLimit} sentToday={data.sentToday} onClose={() => setDraft(null)} onDone={() => { setDraft(null); refresh(); }} />}
    {openCampaign !== null && <RecipientsDialog campaignId={openCampaign} name={data?.campaigns.find(c => c.id === openCampaign)?.name ?? ""} onClose={() => setOpenCampaign(null)} />}
  </div>;
}

function avgRate(campaigns: { stats: Record<string, number> }[], key: "opened" | "clicked") {
  const sent = campaigns.reduce((sum, c) => sum + (c.stats.sent ?? 0), 0);
  const hit = campaigns.reduce((sum, c) => sum + (c.stats[key] ?? 0), 0);
  return pct(hit, sent);
}

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Mail; label: string; value: string | number; hint?: string }) {
  return <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-5"><div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-[0.15em] text-[#776e68]">{label}</p><Icon className="h-4 w-4 text-[#a65e3f]" /></div><p className="mt-3 font-serif text-3xl">{value}</p>{hint && <p className="mt-1 text-xs leading-5 text-[#776e68]">{hint}</p>}</div>;
}
function Metric({ label, value, rate, alert }: { label: string; value: number; rate?: string; alert?: boolean }) {
  return <div className={`rounded-xl px-3 py-2 ${alert ? "bg-red-50 text-red-800" : "bg-[#faf8f5]"}`}><p className="text-[11px] text-[#776e68]">{label}</p><p className="font-semibold">{value}{rate && <span className="ml-1 text-xs font-normal text-[#776e68]">{rate}</span>}</p></div>;
}
function Empty({ text }: { text: string }) { return <div className="rounded-[1.5rem] border border-dashed border-[#2a2622]/15 bg-white p-10 text-center text-sm text-[#776e68]">{text}</div>; }

function DeleteDraft({ id, onDone }: { id: number; onDone: () => void }) {
  const remove = trpc.marketing.deleteDraft.useMutation({ onSuccess: () => { onDone(); toast.success("Rascunho excluído."); } });
  return <Button variant="ghost" className="rounded-full text-red-700" disabled={remove.isPending} onClick={() => { if (window.confirm("Excluir este rascunho?")) remove.mutate({ id }); }}><Trash2 className="h-4 w-4" /></Button>;
}
function Unschedule({ id, onDone }: { id: number; onDone: () => void }) {
  const cancel = trpc.marketing.unschedule.useMutation({ onSuccess: () => { onDone(); toast.success("Agendamento cancelado. A campanha voltou para rascunho e pode ser editada."); }, onError: error => toast.error(error.message) });
  return <Button variant="ghost" className="rounded-full text-red-700" disabled={cancel.isPending} onClick={() => { if (window.confirm("Cancelar o agendamento? A campanha volta para rascunho.")) cancel.mutate({ id }); }}>Cancelar agendamento</Button>;
}
function PauseButton({ id, paused, onDone }: { id: number; paused: boolean; onDone: () => void }) {
  const set = trpc.marketing.setPaused.useMutation({ onSuccess: () => { onDone(); toast.success(paused ? "Envio retomado." : "Envio pausado."); }, onError: error => toast.error(error.message) });
  return <Button variant="outline" className="rounded-full" disabled={set.isPending} onClick={() => set.mutate({ id, paused: !paused })}>{paused ? <><Play className="mr-2 h-4 w-4" /> Retomar</> : <><Pause className="mr-2 h-4 w-4" /> Pausar</>}</Button>;
}

/* Contatos ---------------------------------------------------------------- */

type Contact = { id: number; email: string; name: string | null; company: string | null; phone: string | null; tags: string; origin: string; status: string; createdAt: Date | string };

function ContactsTab({ contacts, onDone }: { contacts: Contact[]; onDone: () => void }) {
  const [csv, setCsv] = useState("");
  const [origin, setOrigin] = useState<MktOrigin>("clientes");
  const [tags, setTags] = useState("");
  const [search, setSearch] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (csv.trim() ? parseContactsCsv(csv) : null), [csv]);
  const importer = trpc.marketing.importContacts.useMutation({
    onSuccess: result => { onDone(); setCsv(""); toast.success(`${result.created} contatos novos e ${result.updated} atualizados.${result.invalid ? ` ${result.invalid} linhas sem e-mail válido foram ignoradas.` : ""}${result.skippedUnsubscribed ? ` ${result.skippedUnsubscribed} já tinham se descadastrado e continuam fora dos envios.` : ""}`); },
    onError: error => toast.error(error.message),
  });
  const setStatus = trpc.marketing.setContactStatus.useMutation({ onSuccess: onDone, onError: error => toast.error(error.message) });
  const fromPlatform = trpc.marketing.importPlatformLeads.useMutation({
    onSuccess: result => { onDone(); toast.success(result.total ? `${result.created} leads novos e ${result.updated} atualizados na lista.${result.skippedUnsubscribed ? ` ${result.skippedUnsubscribed} já tinham se descadastrado e continuam fora dos envios.` : ""}` : "Nenhum lead da plataforma para trazer."); },
    onError: error => toast.error(error.message),
  });
  const term = search.trim().toLowerCase();
  const visible = contacts.filter(contact => !term || [contact.email, contact.name, contact.company, contact.tags].some(value => value?.toLowerCase().includes(term))).slice(0, 300);
  const readFile = (file: File) => { const reader = new FileReader(); reader.onload = () => setCsv(String(reader.result ?? "")); reader.readAsText(file, "utf-8"); };

  return <section className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.4fr]">
    <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-5">
      <p className="font-semibold">Leads da plataforma</p>
      <p className="mt-1 text-sm leading-6 text-[#776e68]">Traz quem se cadastrou no diagnóstico, com as etiquetas <strong>plataforma</strong>, <strong>aceitou-receber</strong> ou <strong>sem-aceite</strong>, e a etapa: <strong>sem-diagnostico</strong>, <strong>resultado-gratuito</strong> ou <strong>relatorio-completo</strong>. Testes e quem pediu para sair ficam de fora. Pode clicar de novo sempre que quiser atualizar.</p>
      <Button variant="outline" className="mt-3 rounded-full" disabled={fromPlatform.isPending} onClick={() => fromPlatform.mutate()}><Users className="mr-2 h-4 w-4" /> {fromPlatform.isPending ? "Trazendo leads…" : "Trazer leads da plataforma"}</Button>
      <hr className="my-5 border-[#2a2622]/10" />
      <p className="font-semibold">Importar lista</p>
      <p className="mt-1 text-sm leading-6 text-[#776e68]">Envie um arquivo .csv (exportado do Excel, Google Planilhas ou outro sistema) ou cole a lista abaixo. Colunas reconhecidas: <strong>nome, e-mail, empresa, telefone</strong>. Também vale um e-mail por linha.</p>
      <input ref={fileRef} type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden" onChange={event => { const file = event.target.files?.[0]; if (file) readFile(file); event.target.value = ""; }} />
      <Button variant="outline" className="mt-4 rounded-full" onClick={() => fileRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Escolher arquivo</Button>
      <textarea value={csv} onChange={event => setCsv(event.target.value)} rows={6} placeholder={"nome;email;empresa;telefone\nAna Souza;ana@exemplo.com;Studio Ana;14999990000"} className="mt-3 w-full resize-y rounded-xl border border-[#2a2622]/15 p-3 font-mono text-xs leading-5 outline-none focus:border-[#a65e3f]" />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="font-semibold">Origem da lista</span><select value={origin} onChange={event => setOrigin(event.target.value as MktOrigin)} className="mt-1 h-10 w-full rounded-xl border border-[#2a2622]/15 bg-white px-3">{MKT_ORIGINS.map(item => <option key={item} value={item}>{MKT_ORIGIN_LABEL[item]}</option>)}</select></label>
        <label className="block text-sm"><span className="font-semibold">Etiquetas</span><input value={tags} onChange={event => setTags(event.target.value)} placeholder="ex.: evento-dez, clientes-2025" className="mt-1 h-10 w-full rounded-xl border border-[#2a2622]/15 px-3" /></label>
      </div>
      {origin === "terceiros" && <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs leading-5 text-red-800"><strong>Atenção:</strong> pela LGPD, mandar e-mail marketing para quem nunca autorizou é arriscado, e a Brevo proíbe listas compradas. Muitas reclamações de spam podem bloquear a conta da Brevo, e com ela param também os e-mails da plataforma (link de acesso, relatórios). Prefira começar com uma mensagem pedindo permissão e use volumes pequenos.</p>}
      {preview && <p className="mt-3 text-sm text-[#5f5650]"><strong>{preview.contacts.length}</strong> e-mails válidos{preview.duplicates ? ` · ${preview.duplicates} repetidos` : ""}{preview.invalid.length ? ` · ${preview.invalid.length} linhas sem e-mail válido` : ""}</p>}
      <Button className="mt-4 rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]" disabled={!preview?.contacts.length || importer.isPending} onClick={() => { if (origin === "terceiros" && !window.confirm("Lista comprada ou de terceiros: a Brevo proíbe esse tipo de lista e, pela LGPD, a pessoa precisa ter autorizado o contato. Se houver muitas reclamações de spam, a conta da Brevo pode ser bloqueada e param também os e-mails da plataforma (acesso, relatórios, avisos). Importar mesmo assim?")) return; importer.mutate({ csv, origin, tags }); }}>{importer.isPending ? "Importando…" : `Importar ${preview?.contacts.length ?? 0} contatos`}</Button>
    </div>
    <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="font-semibold">Contatos ({contacts.length})</p><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar e-mail, nome ou etiqueta" className="h-9 w-64 rounded-full border border-[#2a2622]/12 px-4 text-sm outline-none" /></div>
      {contacts.length === 0 ? <p className="mt-6 text-sm text-[#776e68]">Nenhum contato importado ainda.</p> : <div className="mt-4 max-h-[520px] overflow-y-auto"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-white text-xs text-[#776e68]"><tr><th className="py-2">Contato</th><th>Origem / etiquetas</th><th>Situação</th></tr></thead><tbody className="divide-y divide-[#2a2622]/8">
        {visible.map(contact => <tr key={contact.id}><td className="py-2 pr-2"><p className="font-semibold">{contact.name || contact.email}</p><p className="text-xs text-[#776e68]">{contact.name ? contact.email : ""}{contact.company ? ` · ${contact.company}` : ""}</p></td><td className="pr-2 text-xs text-[#776e68]">{MKT_ORIGIN_LABEL[contact.origin as MktOrigin] ?? contact.origin}{contact.tags && <><br />{contact.tags.split(",").map(tag => <span key={tag} className="mr-1 mt-1 inline-block rounded-full bg-[#f3ece6] px-2 py-0.5 text-[10px] text-[#86472f]">{tag}</span>)}</>}</td><td className="text-xs">
          <select value={contact.status} onChange={event => { const status = event.target.value as "ativo" | "descadastrado" | "invalido"; const label = { ativo: "ativo (volta a receber campanhas)", descadastrado: "descadastrado (não recebe mais campanhas)", invalido: "inválido (não recebe mais campanhas)" }[status]; if (window.confirm(`Mudar ${contact.email} para ${label}?`)) setStatus.mutate({ contactId: contact.id, status }); }} className={`rounded-full border px-2 py-1 ${contact.status === "ativo" ? "border-[#7f9c7a]/40 text-[#4a6346]" : "border-red-200 text-red-700"}`}><option value="ativo">Ativo</option><option value="descadastrado">Descadastrado</option><option value="invalido">E-mail inválido</option></select>
        </td></tr>)}
      </tbody></table>{contacts.length > visible.length && !term && <p className="mt-2 text-xs text-[#776e68]">Mostrando 300. Use a busca para encontrar outros.</p>}</div>}
    </div>
  </section>;
}

/* Editor de campanha ------------------------------------------------------ */

function CampaignEditor({ draft: initial, tags, campaigns, dailyLimit, sentToday, onClose, onDone }: { draft: Draft; tags: string[]; campaigns: { id: number; name: string }[]; dailyLimit: number; sentToday: number; onClose: () => void; onDone: () => void }) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [testTo, setTestTo] = useState("mkt.gprojetos@gmail.com");
  const [confirming, setConfirming] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [scheduleInput, setScheduleInput] = useState(defaultScheduleInput);
  const schedule = trpc.marketing.schedule.useMutation({ onError: error => toast.error(error.message) });
  const scheduleDate = scheduleInput ? new Date(scheduleInput) : null;
  const scheduleValid = Boolean(scheduleDate && !Number.isNaN(scheduleDate.getTime()) && scheduleDate.getTime() > Date.now() + 60_000);
  const locked = Boolean(initial.locked);
  const count = trpc.marketing.audienceCount.useQuery(draft.audience);
  const save = trpc.marketing.saveCampaign.useMutation({ onError: error => toast.error(error.message) });
  const start = trpc.marketing.start.useMutation({ onError: error => toast.error(error.message) });
  const test = trpc.marketing.sendTest.useMutation({ onSuccess: () => toast.success(`Teste enviado para ${testTo}.`), onError: error => toast.error(error.message) });
  const previewHtml = useMemo(() => renderCampaignEmail({ body: draft.body, name: "Ana Souza", unsubscribeUrl: "#" }).html, [draft.body]);
  const valid = draft.name.trim().length >= 2 && draft.subject.trim().length >= 2 && draft.body.trim().length >= 10;
  const toggle = <T extends string>(list: T[] | undefined, value: T) => (list?.includes(value) ? list.filter(item => item !== value) : [...(list ?? []), value]);

  const saveDraft = async () => { const result = await save.mutateAsync({ ...draft, audience: draft.audience }); setDraft(current => ({ ...current, id: result.id })); return result.id; };
  const launch = async () => {
    const id = await saveDraft();
    const result = await start.mutateAsync({ id });
    toast.success(`Envio iniciado para ${result.queued} contatos. Os e-mails saem em lotes, respeitando o limite de ${dailyLimit} por dia.`);
    onDone();
  };

  const doSchedule = async () => {
    if (!scheduleDate) return;
    const id = await saveDraft();
    const result = await schedule.mutateAsync({ id, scheduledAt: scheduleDate.toISOString() });
    toast.success(`Campanha agendada para ${whenLabel(result.scheduledAt)}.${result.contactsNow ? ` Hoje o público tem ${result.contactsNow} contatos; a lista é conferida de novo na hora do envio.` : " O público está vazio agora: importe a lista antes do horário, senão o envio não sai."}`);
    onDone();
  };

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
      <DialogHeader><DialogTitle>{locked ? "Editar campanha agendada" : draft.id ? "Editar campanha" : "Nova campanha"}</DialogTitle><DialogDescription>Escreva o e-mail, escolha o público, mande um teste para você e envie agora ou agende o dia e a hora.</DialogDescription></DialogHeader>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <label className="block text-sm"><span className="font-semibold">Nome interno</span><input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="Ex.: Convite diagnóstico · dezembro" className="mt-1 h-10 w-full rounded-xl border border-[#2a2622]/15 px-3" /></label>
          <label className="block text-sm"><span className="font-semibold">Assunto</span><input value={draft.subject} onChange={event => setDraft({ ...draft, subject: event.target.value })} placeholder="Ex.: {{nome}}, o que está travando o seu negócio?" className="mt-1 h-10 w-full rounded-xl border border-[#2a2622]/15 px-3" /></label>
          <label className="block text-sm"><span className="font-semibold">Mensagem</span><textarea value={draft.body} onChange={event => setDraft({ ...draft, body: event.target.value })} rows={12} className="mt-1 w-full resize-y rounded-xl border border-[#2a2622]/15 p-3 leading-6" /></label>
          <p className="text-xs leading-5 text-[#776e68]">Use <strong>{"{{nome}}"}</strong> para o primeiro nome. Linha em branco separa parágrafos, Enter quebra a linha, “-” no começo cria marcador e links viram clicáveis (e rastreados). O rodapé com o link de descadastro entra sozinho.</p>
          <p className="text-xs leading-5 text-[#776e68]">Tem um modelo visual pronto? Cole o HTML completo (começando por <strong>{"<"}</strong>). Nele, <strong>{"{{nome}}"}</strong> vira o primeiro nome e <strong>{"{{descadastro}}"}</strong> vira o link para sair da lista; se o modelo não tiver esse link, ele entra no fim.</p>
          <div className="rounded-2xl border border-[#2a2622]/10 p-4">
            <p className="text-sm font-semibold">Público</p>
            {draft.audience.notOpenedCampaignId ? <p className="mt-2 text-sm text-[#5f5650]">Quem recebeu e <strong>não abriu</strong> “{campaigns.find(c => c.id === draft.audience.notOpenedCampaignId)?.name ?? "campanha anterior"}”. <button type="button" className="text-[#a65e3f] underline" onClick={() => setDraft({ ...draft, audience: {} })}>Trocar público</button></p> : <>
              <p className="mt-2 text-xs text-[#776e68]">Sem filtro, vai para todos os contatos ativos.</p>
              <div className="mt-2 flex flex-wrap gap-2">{MKT_ORIGINS.map(origin => <Chip key={origin} active={draft.audience.origins?.includes(origin)} onClick={() => setDraft({ ...draft, audience: { ...draft.audience, origins: toggle(draft.audience.origins, origin) } })}>{MKT_ORIGIN_LABEL[origin]}</Chip>)}</div>
              {tags.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{tags.map(tag => <Chip key={tag} active={draft.audience.tags?.includes(tag)} onClick={() => setDraft({ ...draft, audience: { ...draft.audience, tags: toggle(draft.audience.tags, tag) } })}>#{tag}</Chip>)}</div>}
            </>}
            <p className="mt-3 text-sm"><strong>{count.data?.count ?? "…"}</strong> contatos ativos{count.data && count.data.count > 0 ? ` · ${count.data.days === 1 ? "sai hoje" : `leva cerca de ${count.data.days} dias`} (até ${dailyLimit} por dia)` : ""}</p>
            {count.data && count.data.days > 1 && <p className="mt-2 rounded-xl bg-[#fbf0e4] px-3 py-2 text-xs leading-5 text-[#86472f]">Este público passa do limite de {dailyLimit} e-mails por dia. O envio vai durar cerca de <strong>{count.data.days} dias</strong> e deve terminar por volta de <strong>{new Date(Date.now() + (count.data.days - 1) * 86_400_000).toLocaleDateString("pt-BR")}</strong> (contando a partir de hoje). Se quiser terminar antes, divida o público por etiqueta.</p>}
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold">Pré-visualização <span className="font-normal text-[#776e68]">(como a “Ana Souza” recebe)</span></p>
          <p className="mt-2 rounded-t-xl border border-b-0 border-[#2a2622]/10 bg-[#faf8f5] px-3 py-2 text-xs"><strong>De:</strong> Taynara Campos &lt;contato@taynaracampos.com.br&gt;<br /><strong>Assunto:</strong> {draft.subject.replace(/\{\{\s*nome\s*\}\}/gi, "Ana") || "—"}</p>
          <iframe title="Pré-visualização" srcDoc={previewHtml} sandbox="" className="h-[440px] w-full rounded-b-xl border border-[#2a2622]/10 bg-white" />
          <div className="mt-3 flex gap-2"><input value={testTo} onChange={event => setTestTo(event.target.value)} className="h-10 flex-1 rounded-full border border-[#2a2622]/15 px-4 text-sm" /><Button variant="outline" className="rounded-full" disabled={!valid || test.isPending} onClick={() => test.mutate({ to: testTo, subject: draft.subject, body: draft.body })}>{test.isPending ? "Enviando…" : "Enviar teste"}</Button></div>
        </div>
      </div>
      {locked ? <DialogFooter><p className="mr-auto text-sm text-[#5f5650]">O agendamento continua. Para mudar o dia e a hora, cancele o agendamento e agende de novo.</p><Button variant="outline" className="rounded-full" onClick={onClose}>Fechar</Button><Button className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]" disabled={!valid || save.isPending} onClick={async () => { await saveDraft(); toast.success("Alterações salvas. O agendamento continua."); onClose(); }}>{save.isPending ? "Salvando…" : "Salvar alterações"}</Button></DialogFooter> : <DialogFooter className="gap-2 sm:justify-between">
        <Button variant="outline" className="rounded-full" disabled={!valid || save.isPending} onClick={async () => { await saveDraft(); toast.success("Rascunho salvo."); onDone(); }}>Salvar rascunho</Button>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="rounded-full border-[#2f4a66]/40 text-[#2f4a66]" disabled={!valid || save.isPending} onClick={() => setScheduling(true)}><CalendarClock className="mr-2 h-4 w-4" /> Agendar envio</Button>
          <Button className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]" disabled={!valid || !count.data?.count || start.isPending} onClick={() => setConfirming(true)}><Send className="mr-2 h-4 w-4" /> Enviar agora</Button>
        </div>
      </DialogFooter>}
      <Dialog open={scheduling} onOpenChange={setScheduling}>
        <DialogContent>
          <DialogHeader><DialogTitle>Agendar o envio</DialogTitle><DialogDescription className="leading-6">Escolha o dia e a hora em que a campanha começa a sair. Os e-mails saem em lotes a partir desse horário, até {dailyLimit} por dia. O público é conferido de novo na hora: contatos importados até lá também recebem.</DialogDescription></DialogHeader>
          <label className="block text-sm"><span className="font-semibold">Dia e hora (horário de Brasília)</span><input type="datetime-local" value={scheduleInput} onChange={event => setScheduleInput(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#2a2622]/15 px-3" /></label>
          <div className="flex flex-wrap gap-2 text-xs">{[["Amanhã 9h", 1], ["Em 2 dias 9h", 2], ["Em 1 semana 9h", 7]].map(([label, days]) => <button key={String(label)} type="button" className="rounded-full border border-[#2a2622]/15 px-3 py-1 font-semibold text-[#5f5650]" onClick={() => { const date = new Date(); date.setDate(date.getDate() + Number(days)); const pad = (n: number) => String(n).padStart(2, "0"); setScheduleInput(`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T09:00`); }}>{label}</button>)}</div>
          {scheduleDate && scheduleValid && <p className="text-sm">Começa a sair <strong>{whenLabel(scheduleDate)}</strong>. Público hoje: <strong>{count.data?.count ?? "…"} contatos</strong>.</p>}
          {scheduleInput && !scheduleValid && <p className="text-sm text-red-700">Escolha um horário no futuro.</p>}
          {count.data && count.data.count === 0 && <p className="rounded-xl bg-[#f6e7c8] p-3 text-xs leading-5 text-[#7a5a14]">O público está vazio agora. Tudo bem agendar, mas importe a lista antes do horário; se continuar vazio, a campanha volta para rascunho e nada é enviado.</p>}
          <DialogFooter><Button variant="outline" className="rounded-full" onClick={() => setScheduling(false)}>Cancelar</Button><Button className="rounded-full bg-[#2f4a66] text-white hover:bg-[#243a51]" disabled={!scheduleValid || schedule.isPending || save.isPending} onClick={() => void doSchedule()}>{schedule.isPending ? "Agendando…" : "Confirmar agendamento"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader><DialogTitle>Enviar “{draft.subject.replace(/\{\{\s*nome\s*\}\}/gi, "…")}”?</DialogTitle><DialogDescription className="leading-6">Vai para <strong>{count.data?.count ?? 0} contatos</strong>, em lotes, {count.data?.days === 1 ? "ainda hoje" : `ao longo de cerca de ${count.data?.days ?? 1} dias`} (até {dailyLimit} por dia; hoje já saíram {sentToday}). Depois de iniciar, não dá para editar o texto, só pausar.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" className="rounded-full" onClick={() => setConfirming(false)}>Cancelar</Button><Button className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]" disabled={start.isPending} onClick={() => void launch()}>{start.isPending ? "Iniciando…" : "Confirmar envio"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </DialogContent>
  </Dialog>;
}

function Chip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className={`rounded-full border px-3 py-1 text-xs font-semibold ${active ? "border-[#a65e3f] bg-[#a65e3f] text-white" : "border-[#2a2622]/15 text-[#5f5650]"}`}>{children}</button>;
}

/* Contatos de uma campanha + follow-up ------------------------------------ */

type RecipientFilter = "todos" | "abriram" | "nao-abriram" | "clicaram" | "responderam" | "erros";

function RecipientsDialog({ campaignId, name, onClose }: { campaignId: number; name: string; onClose: () => void }) {
  const utils = trpc.useUtils();
  const recipients = trpc.marketing.recipients.useQuery({ campaignId }, { refetchInterval: 30000 });
  const followUp = trpc.marketing.followUp.useMutation({ onSuccess: () => { utils.marketing.recipients.invalidate({ campaignId }); utils.marketing.overview.invalidate(); }, onError: error => toast.error(error.message) });
  const [filter, setFilter] = useState<RecipientFilter>("todos");
  const rows = (recipients.data ?? []).filter(({ send }) => filter === "todos" ? true : filter === "abriram" ? Boolean(send.openedAt) : filter === "nao-abriram" ? send.status === "enviado" && !send.openedAt : filter === "clicaram" ? Boolean(send.clickedAt) : filter === "responderam" ? Boolean(send.repliedAt) : send.status === "erro");
  const when = (value: Date | string | null) => (value ? new Date(value).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
  const whatsapp = (phone: string | null, firstName: string) => {
    const digits = (phone ?? "").replace(/\D/g, "");
    const number = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(`Olá${firstName ? `, ${firstName}` : ""}! Aqui é a Taynara. Tudo bem? Te mandei um e-mail sobre ${name.toLowerCase()} e queria saber se ficou alguma dúvida. Conte comigo! 😘`)}`, "_blank", "noopener");
  };

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
      <DialogHeader><DialogTitle>{name}</DialogTitle><DialogDescription>Quem recebeu, abriu, clicou e respondeu. As respostas chegam no seu Gmail: marque aqui “Respondeu” para acompanhar. A abertura é estimada (alguns programas de e-mail bloqueiam a imagem de rastreio; um clique sempre conta como abertura).</DialogDescription></DialogHeader>
      <div className="flex flex-wrap gap-2">{([["todos", "Todos"], ["abriram", "Abriram"], ["nao-abriram", "Não abriram"], ["clicaram", "Clicaram"], ["responderam", "Responderam"], ["erros", "Erros"]] as [RecipientFilter, string][]).map(([id, label]) => <Chip key={id} active={filter === id} onClick={() => setFilter(id)}>{label}</Chip>)}</div>
      {recipients.isLoading ? <p className="text-sm text-[#776e68]">Carregando…</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-[#776e68]"><tr><th className="py-2">Contato</th><th>Envio</th><th><MailOpen className="inline h-3.5 w-3.5" /> Abriu</th><th><MousePointerClick className="inline h-3.5 w-3.5" /> Clicou</th><th><Reply className="inline h-3.5 w-3.5" /> Respondeu</th><th>Follow-up</th></tr></thead><tbody className="divide-y divide-[#2a2622]/8">
        {rows.map(({ send, contact }) => {
          const first = (contact.name ?? "").split(" ")[0] ?? "";
          return <tr key={send.id} className="align-top">
            <td className="py-2 pr-2"><p className="font-semibold">{contact.name || contact.email}</p><p className="text-xs text-[#776e68]">{contact.name ? contact.email : ""}</p>{send.unsubscribedAt && <p className="mt-0.5 flex items-center gap-1 text-xs text-red-700"><UserMinus className="h-3 w-3" /> Descadastrou</p>}</td>
            <td className="pr-2 text-xs">{send.status === "enviado" ? <span className="text-[#4a6346]">Enviado {when(send.sentAt)}</span> : send.status === "erro" ? <span className="text-red-700" title={send.error ?? ""}>Erro</span> : <span className="text-[#776e68]">Na fila</span>}</td>
            <td className="pr-2 text-xs">{send.openedAt ? <span className="font-semibold text-[#4a6346]">{when(send.openedAt)}{send.openCount > 1 ? ` · ${send.openCount}×` : ""}</span> : "—"}</td>
            <td className="pr-2 text-xs">{send.clickedAt ? <span className="font-semibold text-[#4a6346]">{when(send.clickedAt)}{send.clickCount > 1 ? ` · ${send.clickCount}×` : ""}</span> : "—"}</td>
            <td className="pr-2"><label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={Boolean(send.repliedAt)} onChange={event => followUp.mutate({ sendId: send.id, replied: event.target.checked })} className="accent-[#a65e3f]" />{send.repliedAt ? when(send.repliedAt) : "Não"}</label></td>
            <td className="min-w-[220px]"><div className="flex gap-1.5"><button type="button" title="WhatsApp" onClick={() => whatsapp(contact.phone, first)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#2a2622]/15"><MessageCircle className="h-3.5 w-3.5" /></button><a title="Responder no Gmail" href={`https://mail.google.com/mail/?authuser=mkt.gprojetos@gmail.com&view=cm&fs=1&to=${encodeURIComponent(contact.email)}`} target="_blank" rel="noreferrer" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#2a2622]/15"><Mail className="h-3.5 w-3.5" /></a><NoteField value={send.followUpNote} onSave={note => followUp.mutate({ sendId: send.id, note })} /></div></td>
          </tr>;
        })}
        {rows.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-sm text-[#776e68]">Ninguém neste filtro.</td></tr>}
      </tbody></table></div>}
      <DialogFooter><Button variant="outline" className="rounded-full" onClick={onClose}><CheckCircle2 className="mr-2 h-4 w-4" /> Fechar</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function NoteField({ value, onSave }: { value: string | null; onSave: (note: string | null) => void }) {
  const [text, setText] = useState(value ?? "");
  return <input value={text} onChange={event => setText(event.target.value)} onBlur={() => { if ((value ?? "") !== text) onSave(text || null); }} placeholder="Anotação" className="h-8 min-w-0 flex-1 rounded-full border border-[#2a2622]/12 px-3 text-xs outline-none focus:border-[#a65e3f]" />;
}

