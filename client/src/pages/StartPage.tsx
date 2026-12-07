import { useEffect, useState } from "react";
import { Redirect, useLocation } from "wouter";
import { ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { COMPANY_SIZES, SECTORS } from "@shared/diagnostic";

const SIZE_HINTS: Record<string, string> = {
  [COMPANY_SIZES[0]]: "Você cuida de tudo: atendimento, entrega, divulgação e finanças.",
  [COMPANY_SIZES[1]]: "Você conduz o negócio e conta com ajuda pontual.",
  [COMPANY_SIZES[2]]: "Uma pequena equipe divide as tarefas.",
};

/** Passo rápido depois do e-mail: como a pessoa trabalha e o setor. Depois disso, direto para as perguntas. */
export default function StartPage() {
  const [, setLocation] = useLocation();
  const { user, loading } = useAuth();
  const company = trpc.company.current.useQuery(undefined, { enabled: Boolean(user) });
  const list = trpc.assessment.list.useQuery(undefined, { enabled: Boolean(user) });
  const [size, setSize] = useState<string>(COMPANY_SIZES[0]);
  const [sector, setSector] = useState<string>("");
  const [personName, setPersonName] = useState("");
  const [businessName, setBusinessName] = useState("");

  useEffect(() => {
    if (company.data?.size && (COMPANY_SIZES as readonly string[]).includes(company.data.size)) setSize(company.data.size);
    if (company.data?.sector && (SECTORS as readonly string[]).includes(company.data.sector)) setSector(company.data.sector);
    if (company.data?.responsibleName) setPersonName(company.data.responsibleName);
    if (company.data?.name) setBusinessName(company.data.name);
  }, [company.data]);

  const create = trpc.assessment.create.useMutation({ onSuccess: assessment => setLocation(`/diagnostico?id=${assessment.id}`), onError: error => toast.error(error.message) });
  const quickStart = trpc.company.quickStart.useMutation({ onSuccess: () => create.mutate(), onError: error => toast.error(error.message) });

  if (loading || (user && (company.isLoading || list.isLoading))) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] text-sm text-[#776e68]">Preparando…</div>;
  if (!user) return <Redirect to="/#comecar" />;

  const draft = list.data?.find(item => item.status === "draft");
  if (draft) return <Redirect to={`/diagnostico?id=${draft.id}`} />;
  if (list.data?.some(item => item.status !== "draft")) return <Redirect to="/app" />;

  const pending = quickStart.isPending || create.isPending;
  return <div className="min-h-screen bg-[#faf8f5] px-5 py-10 text-[#2a2622] sm:py-16">
    <div className="mx-auto max-w-2xl">
      <a href="/" className="flex items-center gap-3 text-sm font-semibold text-[#a65e3f]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-xs font-bold text-white">D3</span>Diagnóstico 360</a>
      <p className="mt-10 text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Antes das perguntas</p>
      <h1 className="mt-3 font-serif text-4xl tracking-[-0.03em] sm:text-5xl">Como você trabalha hoje?</h1>
      <p className="mt-3 text-lg leading-8 text-[#776e68]">Assim as perguntas e as recomendações falam a língua da sua realidade.</p>

      <form className="mt-8 space-y-8" onSubmit={event => { event.preventDefault(); if (personName.trim().length < 2) { toast.error("Conte como você se chama."); return; } if (!sector) { toast.error("Escolha o setor do seu negócio."); return; } quickStart.mutate({ size: size as (typeof COMPANY_SIZES)[number], sector: sector as (typeof SECTORS)[number], responsibleName: personName.trim(), businessName: businessName.trim() || undefined }); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="text-sm font-semibold">Como você se chama?</span>
            <input value={personName} onChange={event => setPersonName(event.target.value)} autoComplete="name" required maxLength={180} placeholder="Seu nome" className="mt-2 h-12 w-full rounded-xl border border-[#2a2622]/15 bg-white px-4 text-base outline-none focus:border-[#a65e3f]" /></label>
          <label className="block"><span className="text-sm font-semibold">Nome do seu negócio</span>
            <input value={businessName} onChange={event => setBusinessName(event.target.value)} autoComplete="organization" maxLength={180} placeholder="Ou o nome com que você atende" className="mt-2 h-12 w-full rounded-xl border border-[#2a2622]/15 bg-white px-4 text-base outline-none focus:border-[#a65e3f]" /></label>
        </div>
        <div className="grid gap-3" role="radiogroup" aria-label="Como você trabalha hoje?">
          {COMPANY_SIZES.map(option => <button type="button" role="radio" aria-checked={size === option} key={option} onClick={() => setSize(option)} className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${size === option ? "border-[#a65e3f] bg-[#f1e8e1]" : "border-[#2a2622]/10 bg-white hover:border-[#a65e3f]/50"}`}>
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${size === option ? "border-[#a65e3f] bg-[#a65e3f] text-white" : "border-[#2a2622]/25"}`}>{size === option && <Check className="h-3 w-3" />}</span>
            <span><span className="block font-semibold">{option}</span>{SIZE_HINTS[option] && <span className="mt-0.5 block text-sm text-[#776e68]">{SIZE_HINTS[option]}</span>}</span>
          </button>)}
        </div>
        <label className="block"><span className="text-sm font-semibold">Setor do seu negócio</span>
          <select value={sector} onChange={event => setSector(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-[#2a2622]/15 bg-white px-4 text-base outline-none focus:border-[#a65e3f]"><option value="" disabled>Escolha uma opção</option>{SECTORS.map(item => <option key={item}>{item}</option>)}</select>
        </label>
        <button type="submit" disabled={pending} className="inline-flex h-13 w-full items-center justify-center gap-2 rounded-full bg-[#a65e3f] px-7 py-3.5 text-base font-semibold text-white transition hover:bg-[#86472f] disabled:opacity-60 sm:w-auto">{pending ? "Preparando as perguntas…" : "Começar as 24 perguntas"}<ArrowRight className="h-4 w-4" /></button>
        <p className="text-sm text-[#776e68]">Leva cerca de 5 minutos. Você pode parar e continuar depois.</p>
      </form>
    </div>
  </div>;
}
