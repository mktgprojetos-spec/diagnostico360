import { FREE_USED_MESSAGE, newAssessmentRule } from "@shared/reassessment";
import { instagramHandle } from "@shared/instagram";
import { firstNameOf } from "@shared/names";
import { COMPANY_SIZES, SECTORS } from "@shared/diagnostic";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, Building2, CalendarDays, ClipboardCheck, LogIn, LogOut, Mail, Map, PlayCircle, Plus, RefreshCw, Target } from "lucide-react";
import { useEffect, useState } from "react";
import { Redirect, useLocation } from "wouter";
import { startLogin } from "@/const";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { PlanJourneyCard } from "@/components/planning/booking";

const sectors: string[] = [...SECTORS];
const sizes: string[] = [...COMPANY_SIZES];
const ADMIN_EMAIL = "taynaracampos@hotmail.com";
const MATURATION_DAYS = 90;
const maturationDate = (date: Date | string) => new Date(new Date(date).getTime() + MATURATION_DAYS * 24 * 60 * 60 * 1000);
const requestEmail = (subject: string, body: string) => `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

export default function Dashboard() {
  const { user, loading, logout } = useAuth();
  const [, setLocation] = useLocation();
  const companyQuery = trpc.company.current.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const listQuery = trpc.assessment.list.useQuery(undefined, { enabled: Boolean(user && companyQuery.data), retry: false });
  const [editingCompany, setEditingCompany] = useState(false);
  const saveCompany = trpc.company.save.useMutation({ onSuccess: () => { setEditingCompany(false); companyQuery.refetch(); listQuery.refetch(); } });
  // Diagnóstico liberado e planejamento ainda não contratado: o topo convida para a próxima etapa.
  const journey = trpc.planning.journey.useQuery(undefined, { retry: false, enabled: Boolean(user) });
  const track = trpc.journey.track.useMutation();
  // A escolha do prazo só abre depois do clique em "Montar meu planejamento" (ou quando a pessoa chega pelo botão do relatório).
  const [planningOpen, setPlanningOpen] = useState(() => typeof window !== "undefined" && window.location.hash === "#planejamento");
  // Diagnóstico liberado e planejamento não contratado: a tela fica focada no próximo passo.
  const focus = journey.data?.step === "contratar";
  const startPlanning = () => {
    const assessmentId = journey.data?.step === "contratar" ? journey.data.assessmentId : undefined;
    track.mutate({ event: "planejamento_interesse", source: "minha_area_topo", assessmentId });
    setPlanningOpen(true);
    window.setTimeout(() => document.getElementById("planejamento")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };
  const createAssessment = trpc.assessment.create.useMutation({ onSuccess: assessment => setLocation(`/diagnostico?id=${assessment.id}`), onError: error => toast.error(error.message) });
  const [form, setForm] = useState({ name: "", responsibleName: "", email: "", phone: "", socialUrl: "", sector: sectors[0], size: sizes[0] });
  useEffect(() => {
    const existing = companyQuery.data;
    if (existing) setForm({ name: existing.name, responsibleName: existing.responsibleName ?? "", email: existing.email ?? "", phone: existing.phone ?? "", socialUrl: instagramHandle(existing.socialUrl), sector: existing.sector, size: existing.size });
  }, [companyQuery.data?.id]);

  if (loading) return <Loading />;
  if (!user) return <Redirect to="/entrar?next=/app" />;

  if (companyQuery.isLoading) return <Loading />;
  if (!companyQuery.data) return <Redirect to="/comecar" />;
  if (editingCompany) {
    const existing = companyQuery.data;
    return <CompanyForm form={form} setForm={setForm} onSubmit={() => saveCompany.mutate(form)} pending={saveCompany.isPending} editing={Boolean(existing)} />;
  }

  const company = companyQuery.data;
  const assessments = listQuery.data ?? [];
  const latest = assessments[0];
  const latestSubmitted = assessments.find(item => item.submittedAt);
  const isAdmin = (user as { role?: string } | null)?.role === "admin";
  const rule = newAssessmentRule(assessments);
  const freeUsed = !isAdmin && !rule.allowed && rule.reason === "free_used" ? rule.assessmentId : null;
  const nextAssessmentDate = !rule.allowed && rule.reason === "maturation" ? rule.availableAt : null;
  const canCreateAssessment = isAdmin || rule.allowed;

  return <AppShell user={user} logout={logout} current="Minha área">
    <div className="mx-auto max-w-6xl space-y-8">
      {focus ? <NextStepHero name={firstNameOf(company.responsibleName) || firstNameOf(user.name)} onStart={startPlanning} onReport={latest && latest.status !== "draft" ? () => setLocation(`/resultado/${latest.id}`) : undefined} /> : (
      <section className="rounded-[2rem] bg-[#2a2622] p-7 text-[#faf8f5] sm:p-10"><div className="flex flex-col justify-between gap-8 md:flex-row md:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#eadfd6]">Minha área</p><h1 className="mt-4 max-w-xl font-serif text-4xl tracking-[-0.03em] sm:text-5xl">{(() => { const first = firstNameOf(company.responsibleName) || firstNameOf(user.name); return first ? `Olá, ${first}!` : "Olá!"; })()}</h1><p className="mt-4 max-w-xl leading-7 text-[#dfd5ce]">Vamos transformar o contexto {company.name?.trim() ? `de ${company.name.trim()}` : "do seu negócio"} em clareza sobre o que merece atenção agora.</p></div>
        <Button onClick={() => latest ? (latest.status === "draft" ? setLocation(`/diagnostico?id=${latest.id}`) : setLocation(`/resultado/${latest.id}`)) : createAssessment.mutate()} disabled={createAssessment.isPending} className="rounded-full bg-[#eadfd6] text-[#2a2622] hover:bg-[#f1e8e1]"><Plus className="mr-2 h-4 w-4" /> {latest ? (latest.status === "draft" ? "Continuar diagnóstico" : "Ver último resultado") : "Iniciar diagnóstico"}</Button></div></section>
      )}
      {(!company.name || !company.responsibleName || !company.phone) && <section className="flex flex-col gap-4 rounded-[1.5rem] border border-dashed border-[#a65e3f]/40 bg-white p-6 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#a65e3f]">Complete seus dados</p><p className="mt-1 text-sm leading-6 text-[#776e68]">Informe seu nome, o nome do negócio e o WhatsApp. Assim eu consigo te avisar quando o relatório estiver pronto e personalizar a devolutiva.</p></div><Button onClick={() => setEditingCompany(true)} className="shrink-0 rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">Completar agora</Button></section>}
      {!focus && (() => { const withVideo = assessments.find(item => item.hasVideo); return withVideo ? <a href={`/relatorio/${withVideo.id}#video`} className="flex flex-col gap-3 rounded-[1.5rem] border border-[#a65e3f]/25 bg-[#f1e8e1] p-6 transition hover:border-[#a65e3f] sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#a65e3f] text-white"><PlayCircle className="h-6 w-6" /></span><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#a65e3f]">Leitura especializada</p><p className="mt-1 font-serif text-2xl">Assista à leitura especializada do seu diagnóstico</p><p className="mt-1 text-sm text-[#776e68]">Fica salvo aqui para você rever quando quiser.</p></div></div><span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#a65e3f] px-5 py-2.5 text-sm font-semibold text-white">Assistir <ArrowRight className="h-4 w-4" /></span></a> : null; })()}
      <PlanJourneyCard contractOpen={planningOpen} />
      <PlanningCard />
      {focus
        ? <details className="group rounded-[1.5rem] border border-[#2a2622]/10 bg-white px-6 py-4"><summary className="cursor-pointer list-none text-sm font-semibold text-[#6b625c] marker:hidden">Minhas avaliações e dados da empresa <span className="ml-1 text-[#a65e3f] group-open:hidden">· ver</span></summary><div className="mt-5 space-y-8">
      <section className={`grid gap-5 ${company.name?.trim() ? "md:grid-cols-3" : "md:grid-cols-2"}`}>{company.name?.trim() && <Metric label="Negócio" value={company.name} icon={<Building2 />} />}<Metric label="Avaliações" value={String(assessments.length).padStart(2, "0")} icon={<ClipboardCheck />} /><div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6"><div className="flex items-center justify-between text-[#a65e3f]"><span className="text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">Último status</span><RefreshCw className="h-4 w-4" /></div><p className="mt-4 truncate font-serif text-2xl">{latest ? statusLabel(latest.status, latest.paymentStatus) : "Ainda não iniciado"}</p><button onClick={() => setEditingCompany(true)} className="mt-3 text-xs font-semibold text-[#a65e3f] hover:underline">Editar dados e contatos</button></div></section>
      <section className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6 sm:p-8"><div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Histórico</p><h2 className="mt-2 font-serif text-3xl">Suas avaliações</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[#776e68]">Cada Diagnóstico é uma fotografia do momento da empresa. Uma nova avaliação é um documento independente, com novo pagamento, recomendada após 90 dias. Esse é o tempo para a estratégia amadurecer: as ações definidas a partir do diagnóstico precisam ser executadas e gerar efeitos mensuráveis. Uma nova leitura antes disso tende a repetir o mesmo cenário.</p></div>{freeUsed ? <Button onClick={() => setLocation(`/resultado/${freeUsed}`)} className="shrink-0 rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">Quero o relatório completo<ArrowRight className="ml-2 h-4 w-4" /></Button> : <Button onClick={() => createAssessment.mutate()} disabled={!canCreateAssessment || createAssessment.isPending || Boolean(latest?.status === "draft")} className="shrink-0 rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]"><Plus className="mr-2 h-4 w-4" /> Criar novo Diagnóstico</Button>}</div>{isAdmin && <div className="mt-5 rounded-2xl border border-dashed border-[#a65e3f]/40 bg-white p-4 text-sm leading-6 text-[#625851]"><strong className="text-[#a65e3f]">Modo administradora:</strong> você pode criar diagnósticos de teste a qualquer momento, sem a regra dos 90 dias. Eles aparecem como “Teste” no painel e não entram nas métricas.</div>}{freeUsed && <div className="mt-5 rounded-2xl border border-[#a65e3f]/20 bg-[#f1e8e1] p-4 text-sm leading-6 text-[#625851]">{FREE_USED_MESSAGE} O seu resultado inicial continua disponível na sua área.</div>}{nextAssessmentDate && !canCreateAssessment && !isAdmin && <div className="mt-5 rounded-2xl border border-[#a65e3f]/20 bg-[#f1e8e1] p-4 text-sm leading-6 text-[#625851]">Uma nova avaliação estará disponível a partir de <strong>{nextAssessmentDate.toLocaleDateString("pt-BR")}</strong>. Para revisar cenários, prioridades ou decisões antes desse prazo, <a className="font-semibold text-[#a65e3f] underline" href="https://wa.me/5514996755751?text=Ol%C3%A1%2C%20Taynara!%20Quero%20agendar%20um%20Planejamento%20Estrat%C3%A9gico%20para%20revisar%20meu cen%C3%A1rio.">agende o Planejamento Estratégico Inteligente</a>.</div>}{latest?.status === "draft" && <div className="mt-5 rounded-2xl border border-[#2a2622]/10 bg-[#faf8f5] p-4 text-sm text-[#625851]">Você possui um diagnóstico em andamento. Finalize-o antes de iniciar uma nova avaliação.</div>}{assessments.length === 0 ? <div className="mt-8 rounded-2xl bg-[#faf8f5] p-8 text-center"><p className="font-medium">Seu primeiro diagnóstico ainda não começou.</p><p className="mt-2 text-sm text-[#776e68]">Responda às perguntas no seu ritmo e salve para continuar depois.</p></div> : <div className="mt-7 space-y-3">{assessments.map(item => <button key={item.id} onClick={() => setLocation(item.status === "draft" ? `/diagnostico?id=${item.id}` : `/resultado/${item.id}`)} className="flex w-full items-center justify-between gap-4 rounded-2xl border border-[#2a2622]/10 p-4 text-left transition hover:border-[#a65e3f]/40 hover:bg-[#faf8f5]"><div><p className="font-semibold">Diagnóstico Estratégico 360º{item.isTest && <span className="ml-2 rounded-full bg-[#ece7f6] px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-[0.12em] text-[#5b4a86]">Teste</span>}</p><p className="mt-1 text-sm text-[#776e68]">{item.submittedAt ? `Concluído em ${new Date(item.submittedAt).toLocaleDateString("pt-BR")}` : `Atualizado em ${item.updatedAt ? new Date(item.updatedAt).toLocaleDateString("pt-BR") : ""}`}</p></div><div className="flex items-center gap-3"><Badge variant={item.status === "approved" ? "default" : "outline"}>{statusLabel(item.status, item.paymentStatus)}</Badge><ArrowRight className="h-4 w-4 text-[#a65e3f]" /></div></button>)}</div>}<a className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#a65e3f]" href={requestEmail("Solicitação administrativa | Diagnóstico Estratégico 360º", "Olá, Taynara.\n\nGostaria de solicitar uma correção ou análise excepcional do meu Diagnóstico.\n\nEmpresa:\nAvaliação:\nMotivo:\n\nObrigado.")}><Mail className="h-4 w-4" /> Solicitar correção ou análise de mudança relevante</a></section>
          </div></details>
        : <>
      <section className={`grid gap-5 ${company.name?.trim() ? "md:grid-cols-3" : "md:grid-cols-2"}`}>{company.name?.trim() && <Metric label="Negócio" value={company.name} icon={<Building2 />} />}<Metric label="Avaliações" value={String(assessments.length).padStart(2, "0")} icon={<ClipboardCheck />} /><div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6"><div className="flex items-center justify-between text-[#a65e3f]"><span className="text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">Último status</span><RefreshCw className="h-4 w-4" /></div><p className="mt-4 truncate font-serif text-2xl">{latest ? statusLabel(latest.status, latest.paymentStatus) : "Ainda não iniciado"}</p><button onClick={() => setEditingCompany(true)} className="mt-3 text-xs font-semibold text-[#a65e3f] hover:underline">Editar dados e contatos</button></div></section>
      <section className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6 sm:p-8"><div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Histórico</p><h2 className="mt-2 font-serif text-3xl">Suas avaliações</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[#776e68]">Cada Diagnóstico é uma fotografia do momento da empresa. Uma nova avaliação é um documento independente, com novo pagamento, recomendada após 90 dias. Esse é o tempo para a estratégia amadurecer: as ações definidas a partir do diagnóstico precisam ser executadas e gerar efeitos mensuráveis. Uma nova leitura antes disso tende a repetir o mesmo cenário.</p></div>{freeUsed ? <Button onClick={() => setLocation(`/resultado/${freeUsed}`)} className="shrink-0 rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">Quero o relatório completo<ArrowRight className="ml-2 h-4 w-4" /></Button> : <Button onClick={() => createAssessment.mutate()} disabled={!canCreateAssessment || createAssessment.isPending || Boolean(latest?.status === "draft")} className="shrink-0 rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]"><Plus className="mr-2 h-4 w-4" /> Criar novo Diagnóstico</Button>}</div>{isAdmin && <div className="mt-5 rounded-2xl border border-dashed border-[#a65e3f]/40 bg-white p-4 text-sm leading-6 text-[#625851]"><strong className="text-[#a65e3f]">Modo administradora:</strong> você pode criar diagnósticos de teste a qualquer momento, sem a regra dos 90 dias. Eles aparecem como “Teste” no painel e não entram nas métricas.</div>}{freeUsed && <div className="mt-5 rounded-2xl border border-[#a65e3f]/20 bg-[#f1e8e1] p-4 text-sm leading-6 text-[#625851]">{FREE_USED_MESSAGE} O seu resultado inicial continua disponível na sua área.</div>}{nextAssessmentDate && !canCreateAssessment && !isAdmin && <div className="mt-5 rounded-2xl border border-[#a65e3f]/20 bg-[#f1e8e1] p-4 text-sm leading-6 text-[#625851]">Uma nova avaliação estará disponível a partir de <strong>{nextAssessmentDate.toLocaleDateString("pt-BR")}</strong>. Para revisar cenários, prioridades ou decisões antes desse prazo, <a className="font-semibold text-[#a65e3f] underline" href="https://wa.me/5514996755751?text=Ol%C3%A1%2C%20Taynara!%20Quero%20agendar%20um%20Planejamento%20Estrat%C3%A9gico%20para%20revisar%20meu cen%C3%A1rio.">agende o Planejamento Estratégico Inteligente</a>.</div>}{latest?.status === "draft" && <div className="mt-5 rounded-2xl border border-[#2a2622]/10 bg-[#faf8f5] p-4 text-sm text-[#625851]">Você possui um diagnóstico em andamento. Finalize-o antes de iniciar uma nova avaliação.</div>}{assessments.length === 0 ? <div className="mt-8 rounded-2xl bg-[#faf8f5] p-8 text-center"><p className="font-medium">Seu primeiro diagnóstico ainda não começou.</p><p className="mt-2 text-sm text-[#776e68]">Responda às perguntas no seu ritmo e salve para continuar depois.</p></div> : <div className="mt-7 space-y-3">{assessments.map(item => <button key={item.id} onClick={() => setLocation(item.status === "draft" ? `/diagnostico?id=${item.id}` : `/resultado/${item.id}`)} className="flex w-full items-center justify-between gap-4 rounded-2xl border border-[#2a2622]/10 p-4 text-left transition hover:border-[#a65e3f]/40 hover:bg-[#faf8f5]"><div><p className="font-semibold">Diagnóstico Estratégico 360º{item.isTest && <span className="ml-2 rounded-full bg-[#ece7f6] px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-[0.12em] text-[#5b4a86]">Teste</span>}</p><p className="mt-1 text-sm text-[#776e68]">{item.submittedAt ? `Concluído em ${new Date(item.submittedAt).toLocaleDateString("pt-BR")}` : `Atualizado em ${item.updatedAt ? new Date(item.updatedAt).toLocaleDateString("pt-BR") : ""}`}</p></div><div className="flex items-center gap-3"><Badge variant={item.status === "approved" ? "default" : "outline"}>{statusLabel(item.status, item.paymentStatus)}</Badge><ArrowRight className="h-4 w-4 text-[#a65e3f]" /></div></button>)}</div>}<a className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#a65e3f]" href={requestEmail("Solicitação administrativa | Diagnóstico Estratégico 360º", "Olá, Taynara.\n\nGostaria de solicitar uma correção ou análise excepcional do meu Diagnóstico.\n\nEmpresa:\nAvaliação:\nMotivo:\n\nObrigado.")}><Mail className="h-4 w-4" /> Solicitar correção ou análise de mudança relevante</a></section>
          </>}
    </div>
  </AppShell>;
}

function CompanyForm({ form, setForm, onSubmit, pending, editing }: { form: { name: string; responsibleName: string; email: string; phone: string; socialUrl: string; sector: string; size: string }; setForm: React.Dispatch<React.SetStateAction<typeof form>>; onSubmit: () => void; pending: boolean; editing?: boolean }) {
  return <div className="min-h-screen bg-[#faf8f5] px-5 py-12 lg:px-10"><div className="mx-auto max-w-2xl"><div className="mb-10"><a href="/" className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Diagnóstico Estratégico 360º</a><h1 className="mt-5 font-serif text-5xl tracking-[-0.04em]">{editing ? "Atualize os dados da empresa." : <>Antes de começar,<br /><span className="text-[#a65e3f]">vamos conhecer a empresa.</span></>}</h1><p className="mt-5 text-lg leading-8 text-[#776e68]">{editing ? "Mantenha os dados estáveis e os contatos atualizados." : "Informe os dados estáveis da empresa. O contexto estratégico será preenchido dentro de cada novo diagnóstico."}</p></div><form onSubmit={event => { event.preventDefault(); onSubmit(); }} className="space-y-6 rounded-[2rem] border border-[#2a2622]/10 bg-white p-6 shadow-sm sm:p-9"><Field label="Nome da empresa ou do negócio"><Input required value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} placeholder="Ex.: Clínica Bem Viver ou Ana Souza Nutrição" /></Field><Field label="Seu nome completo"><Input required value={form.responsibleName} onChange={event => setForm(current => ({ ...current, responsibleName: event.target.value }))} placeholder="Ex.: Ana Souza" /></Field><div className="grid gap-5 sm:grid-cols-2"><Field label="E-mail"><Input type="email" value={form.email} onChange={event => setForm(current => ({ ...current, email: event.target.value }))} placeholder="contato@empresa.com" /></Field><Field label="Telefone / WhatsApp"><Input required type="tel" value={form.phone} onChange={event => setForm(current => ({ ...current, phone: event.target.value }))} placeholder="(14) 99999-9999" /></Field></div><Field label="Instagram"><Input required minLength={2} type="text" inputMode="url" autoCapitalize="none" value={form.socialUrl} onChange={event => setForm(current => ({ ...current, socialUrl: event.target.value }))} placeholder="@seuperfil" /></Field><Field label="Setor de atuação"><select required value={form.sector} onChange={event => setForm(current => ({ ...current, sector: event.target.value }))} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">{sectors.map(item => <option key={item}>{item}</option>)}</select></Field><Field label="Como você trabalha hoje?"><select value={form.size} onChange={event => setForm(current => ({ ...current, size: event.target.value }))} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">{(sizes.includes(form.size) ? sizes : [form.size, ...sizes]).map(item => <option key={item}>{item}</option>)}</select></Field><Button disabled={pending} className="h-12 w-full rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">{pending ? "Salvando…" : editing ? "Salvar dados" : "Salvar e acessar diagnóstico"}<ArrowRight className="ml-2 h-4 w-4" /></Button></form></div></div>;
}

function AppShell({ children, user, logout, current }: { children: React.ReactNode; user: { name?: string | null; email?: string | null }; logout: () => Promise<void>; current: string }) { return <div className="min-h-screen bg-[#faf8f5] text-[#2a2622]"><header className="border-b border-[#2a2622]/10 bg-[#faf8f5]/90 px-5 py-4 backdrop-blur-xl lg:px-10"><div className="mx-auto flex max-w-7xl items-center justify-between"><a href="/" className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-xs font-bold text-white">D3</span><span><span className="block font-serif leading-none">Diagnóstico</span><span className="block text-[9px] font-bold uppercase tracking-[0.22em] text-[#a65e3f]">360</span></span></a><div className="flex items-center gap-4"><span className="hidden text-sm text-[#776e68] sm:block">{current}</span><button onClick={() => void logout()} className="flex items-center gap-2 rounded-full border border-[#2a2622]/10 px-3 py-2 text-xs font-semibold hover:bg-white"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#eadfd6] text-[#a65e3f]">{user.name?.charAt(0).toUpperCase() ?? "U"}</span><span className="hidden sm:block">Sair</span><LogOut className="h-3.5 w-3.5" /></button></div></div></header>{children}</div>; }
function Metric({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) { return <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6"><div className="flex items-center justify-between text-[#a65e3f]"><span className="text-xs font-bold uppercase tracking-[0.17em] text-[#776e68]">{label}</span>{icon}</div><p className="mt-6 truncate font-serif text-2xl">{value}</p></div>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block"><span className="mb-2 block text-sm font-semibold">{label}</span>{children}</label>; }
function statusLabel(status: string, paymentStatus?: string | null) { if (status === "draft") return "Em andamento"; if (status === "approved") return "Relatório liberado"; if (paymentStatus === "paid") return "Em revisão final (até 72h)"; return status === "in_review" ? "Em revisão" : "Enviado"; }
function Loading() { return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5]"><div className="text-center"><div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#eadfd6] border-t-[#a65e3f]" /><p className="mt-4 text-sm text-[#776e68]">Carregando sua área…</p></div></div>; }

/** Aparece quando a consultora publica o Planejamento Estratégico Inteligente da empresa. */
function PlanningCard() {
  const [, setLocation] = useLocation();
  const plans = trpc.planning.mine.useQuery(undefined, { retry: false });
  const plan = plans.data?.[0];
  if (!plan) return null;
  return <section className="flex flex-col justify-between gap-5 rounded-[2rem] border border-[#a65e3f]/25 bg-[#f8eee8] p-7 sm:flex-row sm:items-center"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Planejamento Estratégico Inteligente</p><h2 className="mt-2 font-serif text-3xl">Seu plano estratégico está disponível</h2><p className="mt-2 text-sm leading-6 text-[#6b625c]">Objetivos, metas, iniciativas priorizadas, plano de ação e roadmap{plan.publishedAt ? `, publicado em ${new Date(plan.publishedAt).toLocaleDateString("pt-BR")}` : ""}.</p></div><Button onClick={() => setLocation(`/planejamento/${plan.id}`)} className="shrink-0 rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]">Abrir planejamento <ArrowRight className="ml-2 h-4 w-4" /></Button></section>;
}



/** Topo da Minha área quando o diagnóstico foi liberado e o planejamento ainda não foi contratado: um único convite, em destaque. */
function NextStepHero({ name, onStart, onReport }: { name?: string | null; onStart: () => void; onReport?: () => void }) {
  const steps = [
    { icon: CalendarDays, title: "Sessão de clareza", text: "validamos o diagnóstico juntos" },
    { icon: Target, title: "Metas e prioridades", text: "o que fazer primeiro e como medir" },
    { icon: Map, title: "Plano de ação e roadmap", text: "quem faz o quê e até quando" },
  ];
  return (
    <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#a65e3f] via-[#b56b4a] to-[#c98a66] p-7 text-white shadow-xl sm:p-12">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10" aria-hidden />
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/80">{name ? `Olá, ${name}! · ` : ""}Próximo passo</p>
      <h1 className="mt-4 max-w-2xl font-serif text-4xl leading-tight tracking-[-0.02em] sm:text-5xl">Seu diagnóstico está pronto. Vamos montar o seu plano?</h1>
      <ol className="mt-8 grid max-w-3xl gap-3 sm:grid-cols-3">
        {steps.map(({ icon: Icon, title, text }, index) => (
          <li key={title} className="rounded-2xl bg-white/12 p-4 backdrop-blur-sm">
            <div className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-bold text-[#a65e3f]">{index + 1}</span><Icon className="h-4 w-4 text-white/80" /></div>
            <p className="mt-3 text-sm font-semibold">{title}</p>
            <p className="mt-0.5 text-xs text-white/80">{text}</p>
          </li>
        ))}
      </ol>
      <div className="mt-9 flex flex-wrap items-center gap-5">
        <button type="button" onClick={onStart} className="inline-flex items-center gap-3 rounded-full bg-white px-8 py-4 text-lg font-semibold text-[#86472f] shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl">Montar meu planejamento <ArrowRight className="h-5 w-5" /></button>
        {onReport && <button type="button" onClick={onReport} className="text-sm font-semibold text-white/85 underline underline-offset-4 hover:text-white">Rever meu diagnóstico</button>}
      </div>
    </section>
  );
}