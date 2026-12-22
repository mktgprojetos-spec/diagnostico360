import { useParams } from "wouter";
import { trpc } from "@/lib/trpc";
import { EmailStartForm } from "@/components/EmailStartForm";
import { GaugeChart, RadarChart } from "@/components/ScoreCharts";
import { LEVELS, getProfile, levelFor, profileStage } from "@shared/profiles";

/** Página pública do resumo compartilhado, com convite para fazer o próprio diagnóstico. */
export default function SharedResultPage() {
  const { token } = useParams<{ token: string }>();
  const query = trpc.share.get.useQuery({ token }, { retry: false });

  if (query.isLoading) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] text-sm text-[#776e68]">Carregando resultado…</div>;
  const data = query.data;
  const profile = data ? getProfile(data.overallScore, data.dimensions) : null;

  return <div lang="pt-BR" className="min-h-screen bg-[#faf8f5] px-5 py-10 text-[#2a2622] sm:py-14">
    <div className="mx-auto max-w-5xl">
      <a href="/" className="flex items-center gap-3 text-sm font-semibold text-[#a65e3f]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-xs font-bold text-white">D3</span>Diagnóstico Estratégico 360º</a>
      {!data || !profile ? <div className="mt-16 text-center"><h1 className="font-serif text-4xl">Este resultado não está disponível.</h1><p className="mt-3 text-[#776e68]">Mas você pode descobrir o que está travando o seu negócio em 5 minutos.</p><div className="mx-auto mt-8 flex justify-center"><EmailStartForm /></div></div> : <>
        <div className="mt-10 text-center"><span className="rounded-full border border-[#2a2622]/10 bg-white px-4 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#776e68]">Resultado compartilhado{data.sector ? ` · ${data.sector}` : ""}</span><h1 className="mt-5 font-serif text-5xl tracking-[-0.03em] sm:text-6xl" style={{ color: LEVELS[levelFor(data.overallScore)].text }}>{profile.name}</h1>{profileStage(data.overallScore) && <p className="mt-2 text-sm font-semibold uppercase tracking-[0.16em] text-[#776e68]">Momento: {profileStage(data.overallScore)}</p>}</div>
        <div className="mt-10 grid gap-5 md:grid-cols-[.9fr_1.1fr]">
          <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6"><p className="font-semibold">Índice geral</p><div className="mt-3 flex justify-center"><GaugeChart score={data.overallScore} /></div><p className="mt-3 text-justify leading-7 [hyphens:auto] text-[#514943]">{profile.summary}</p></div>
          <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6"><p className="font-semibold">Raio-x em 8 dimensões</p><RadarChart dimensions={data.dimensions} /></div>
        </div>
        <section className="mt-10 overflow-hidden rounded-[2rem] bg-[#1f1b18] p-8 text-white sm:p-10">
          <h2 className="max-w-xl font-serif text-3xl leading-tight sm:text-4xl">Você trabalha muito, mas sente que o seu negócio não sai do lugar?</h2>
          <p className="mt-4 max-w-xl leading-7 text-[#dfd5ce]">Descubra o seu perfil em 5 minutos. São 24 perguntas e o resultado inicial é gratuito.</p>
          <div className="mt-6"><EmailStartForm dark /></div>
        </section>
      </>}
    </div>
  </div>;
}
