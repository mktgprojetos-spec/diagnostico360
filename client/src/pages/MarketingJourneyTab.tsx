import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Download, Mail, MessageCircle } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { JOURNEY_STAGE_LABEL, JOURNEY_STAGES, type JourneyEventType, type JourneyStage } from "@shared/marketingJourney";

const pct = (value: number, total: number) => (total ? `${Math.round((value / total) * 100)}%` : "—");
const when = (value: string | null) => (value ? new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");
const dayLabel = (day: string) => new Date(`${day}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });

const STAGE_TONE: Record<JourneyStage, string> = {
  erro: "bg-red-50 text-red-700",
  "na-fila": "bg-[#ece7e2] text-[#5f5650]",
  recebeu: "bg-[#f3efe9] text-[#5f5650]",
  abriu: "bg-[#e1e8f0] text-[#2f4a66]",
  clicou: "bg-[#f6e7c8] text-[#7a5a14]",
  respondeu: "bg-[#efe3f3] text-[#5b3a66]",
  "fez-diagnostico": "bg-[#e3ebe1] text-[#4a6346]",
  comprou: "bg-[#2a2622] text-white",
  saiu: "bg-red-50 text-red-700",
};
const EVENT_LABEL: Record<JourneyEventType, string> = {
  enviado: "Recebeu o e-mail", erro: "Erro no envio", abriu: "Abriu o e-mail", clicou: "Clicou no link", respondeu: "Respondeu",
  saiu: "Saiu da lista", cadastro: "Criou conta na ferramenta", diagnostico: "Concluiu o diagnóstico", compra: "Comprou o relatório completo",
};

export function JourneyTab() {
  const [campaignId, setCampaignId] = useState<number | null>(null);
  const journey = trpc.marketing.journey.useQuery({ campaignId }, { refetchInterval: 60000, refetchOnWindowFocus: true });
  const [stage, setStage] = useState<JourneyStage | "todos">("todos");
  const [tag, setTag] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const data = journey.data;

  const rows = useMemo(() => (data?.rows ?? []).filter(row =>
    (stage === "todos" || row.stage === stage) && (!tag || row.tags.includes(tag)) &&
    (!search || `${row.name ?? ""} ${row.email} ${row.company ?? ""}`.toLowerCase().includes(search.toLowerCase()))), [data, stage, tag, search]);

  if (journey.isLoading) return <p className="mt-6 text-sm text-[#776e68]">Carregando…</p>;
  if (!data) return <p className="mt-6 text-sm text-red-700">Não foi possível carregar o acompanhamento.</p>;
  const f = data.funnel;
  const steps: { label: string; value: number; base: number; hint: string }[] = [
    { label: "Receberam", value: f.sent, base: f.contacts, hint: `de ${f.contacts} no público${f.queued ? ` · ${f.queued} na fila` : ""}` },
    { label: "Abriram", value: f.opened, base: f.sent, hint: "dos que receberam" },
    { label: "Clicaram", value: f.clicked, base: f.sent, hint: "dos que receberam" },
    { label: "Fizeram o diagnóstico", value: f.diagnostic, base: f.sent, hint: "depois do e-mail" },
    { label: "Compraram o relatório", value: f.paid, base: f.sent, hint: "depois do e-mail" },
  ];
  const maxDaily = Math.max(1, ...data.daily.map(d => Math.max(d.sent, d.opened, d.clicked)));

  const exportCsv = () => {
    const header = "nome;email;empresa;listas;etapa;campanhas;aberturas;cliques;ultimo_evento;anotacoes";
    const lines = rows.map(r => [r.name ?? "", r.email, r.company ?? "", r.tags.join(","), JOURNEY_STAGE_LABEL[r.stage], r.campaigns, r.opens, r.clicks, when(r.lastAt), r.notes.join(" | ")].map(v => String(v).replace(/[;\n]/g, " ")).join(";"));
    const blob = new Blob([`\ufeff${[header, ...lines].join("\n")}`], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `acompanhamento-${stage}.csv`;
    link.click();
  };
  const whatsapp = (phone: string | null, name: string | null) => {
    const digits = (phone ?? "").replace(/\D/g, "");
    const number = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
    const first = (name ?? "").split(" ")[0];
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(`Olá${first ? `, ${first}` : ""}! Aqui é a Taynara. Tudo bem?`)}`, "_blank", "noopener");
  };

  return <section className="mt-5 space-y-5">
    <div className="flex flex-wrap items-center gap-3">
      <label className="text-sm font-semibold">Campanha</label>
      <select value={campaignId ?? ""} onChange={event => { setCampaignId(event.target.value ? Number(event.target.value) : null); setOpen(null); }} className="h-10 rounded-full border border-[#2a2622]/15 bg-white px-4 text-sm">
        <option value="">Todas as campanhas</option>
        {data.campaigns.filter(c => c.status !== "rascunho").map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <p className="text-xs text-[#776e68]">Atualiza sozinho a cada minuto. Abertura é estimada (alguns e-mails bloqueiam a imagem de rastreio; clique sempre conta como abertura).</p>
    </div>

    {f.contacts === 0 ? <div className="rounded-[1.5rem] border border-dashed border-[#2a2622]/15 bg-white p-10 text-center text-sm text-[#776e68]">Ainda não saiu nenhum e-mail. Quando a campanha começar, o funil, as listas e a jornada de cada contato aparecem aqui.</div> : <>
      {/* Funil */}
      <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-5">
        <p className="font-semibold">Funil</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{steps.map(step => <div key={step.label} className="rounded-2xl bg-[#faf8f5] p-4">
          <p className="text-xs text-[#776e68]">{step.label}</p>
          <p className="mt-1 font-serif text-3xl">{step.value}</p>
          <div className="mt-2 h-1.5 rounded-full bg-[#ece7e2]"><div className="h-1.5 rounded-full bg-[#a65e3f]" style={{ width: step.base ? `${Math.min(100, (step.value / step.base) * 100)}%` : "0%" }} /></div>
          <p className="mt-1.5 text-xs text-[#776e68]"><strong className="text-[#2a2622]">{pct(step.value, step.base)}</strong> {step.hint}</p>
        </div>)}</div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#5f5650]"><span>Responderam: <strong>{f.replied}</strong></span><span>Saíram da lista: <strong className={f.unsubscribed ? "text-red-700" : ""}>{f.unsubscribed}</strong> ({pct(f.unsubscribed, f.sent)})</span><span>Erros no envio: <strong className={f.failed ? "text-red-700" : ""}>{f.failed}</strong></span></div>
      </div>

      {/* Por lista */}
      <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-5">
        <p className="font-semibold">Comportamento por lista</p>
        <p className="text-xs text-[#776e68]">Quem está em mais de uma lista conta nas duas.</p>
        <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-[#776e68]"><tr><th className="py-2">Lista</th><th>Receberam</th><th>Abriram</th><th>Clicaram</th><th>Diagnóstico</th><th>Compraram</th><th>Saíram</th><th>Erros</th></tr></thead><tbody className="divide-y divide-[#2a2622]/8">
          {data.byTag.map(row => <tr key={row.tag} className="cursor-pointer hover:bg-[#faf8f5]" onClick={() => setTag(tag === row.tag ? "" : row.tag)}>
            <td className="py-2 font-semibold">#{row.tag}{tag === row.tag && <span className="ml-2 text-xs font-normal text-[#a65e3f]">filtrando</span>}</td>
            <td>{row.sent}</td>
            <td>{row.opened} <span className="text-xs text-[#776e68]">{pct(row.opened, row.sent)}</span></td>
            <td>{row.clicked} <span className="text-xs text-[#776e68]">{pct(row.clicked, row.sent)}</span></td>
            <td>{row.diagnostic} <span className="text-xs text-[#776e68]">{pct(row.diagnostic, row.sent)}</span></td>
            <td>{row.paid}</td>
            <td className={row.unsubscribed ? "text-red-700" : ""}>{row.unsubscribed}</td>
            <td className={row.failed ? "text-red-700" : ""}>{row.failed}</td>
          </tr>)}
        </tbody></table></div>
      </div>

      {/* Dia a dia */}
      {data.daily.length > 0 && <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-5">
        <p className="font-semibold">Dia a dia</p>
        <div className="mt-2 flex gap-4 text-xs text-[#776e68]"><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#cfc6bd]" />Receberam</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#2f4a66]" />Abriram</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#a65e3f]" />Clicaram</span></div>
        <div className="mt-3 space-y-2">{data.daily.map(d => <div key={d.day} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-xs">
          <span className="capitalize text-[#5f5650]">{dayLabel(d.day)}</span>
          <div className="space-y-0.5">{([["sent", "#cfc6bd"], ["opened", "#2f4a66"], ["clicked", "#a65e3f"]] as const).map(([key, color]) => <div key={key} className="h-1.5 rounded-full" style={{ width: `${(d[key] / maxDaily) * 100}%`, minWidth: d[key] ? 4 : 0, background: color }} />)}</div>
          <span className="whitespace-nowrap text-[#5f5650]">{d.sent} · {d.opened} · {d.clicked}{d.unsubscribed ? <span className="text-red-700"> · {d.unsubscribed} saíram</span> : null}{d.diagnostic ? <span className="text-[#4a6346]"> · {d.diagnostic} diagnóstico</span> : null}</span>
        </div>)}</div>
      </div>}

      {/* Jornada */}
      <div className="rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="font-semibold">Jornada de cada contato</p><p className="text-xs text-[#776e68]">Clique em um contato para ver a linha do tempo: e-mails, aberturas, cliques e o que fez na ferramenta depois.</p></div>
          <button type="button" onClick={exportCsv} className="flex items-center gap-1.5 rounded-full border border-[#2a2622]/15 px-4 py-2 text-xs font-semibold"><Download className="h-3.5 w-3.5" /> Baixar esta lista (.csv)</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <StageChip active={stage === "todos"} onClick={() => setStage("todos")}>Todos ({data.rows.length})</StageChip>
          {JOURNEY_STAGES.filter(s => data.stageCounts[s] > 0).map(s => <StageChip key={s} active={stage === s} onClick={() => setStage(s)}>{JOURNEY_STAGE_LABEL[s]} ({data.stageCounts[s]})</StageChip>)}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar nome, e-mail ou empresa" className="h-9 min-w-[240px] flex-1 rounded-full border border-[#2a2622]/15 px-4 text-sm" />
          <select value={tag} onChange={event => setTag(event.target.value)} className="h-9 rounded-full border border-[#2a2622]/15 bg-white px-3 text-sm"><option value="">Todas as listas</option>{data.byTag.map(t => <option key={t.tag} value={t.tag}>#{t.tag}</option>)}</select>
        </div>
        <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-[#776e68]"><tr><th className="py-2">Contato</th><th>Etapa</th><th>Listas</th><th>Aberturas</th><th>Cliques</th><th>Último movimento</th><th /></tr></thead><tbody className="divide-y divide-[#2a2622]/8">
          {rows.slice(0, 300).map(row => <Fragment key={row.contactId}>
            <tr className="cursor-pointer align-top hover:bg-[#faf8f5]" onClick={() => setOpen(open === row.contactId ? null : row.contactId)}>
              <td className="py-2 pr-2"><p className="flex items-center gap-1 font-semibold">{open === row.contactId ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}{row.name || row.email}</p><p className="pl-[18px] text-xs text-[#776e68]">{row.name ? row.email : ""}{row.company ? `${row.name ? " · " : ""}${row.company}` : ""}</p></td>
              <td className="pr-2"><span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STAGE_TONE[row.stage]}`}>{JOURNEY_STAGE_LABEL[row.stage]}</span></td>
              <td className="pr-2 text-xs text-[#5f5650]">{row.tags.map(t => `#${t}`).join(" ")}</td>
              <td className="pr-2">{row.opens || "—"}</td>
              <td className="pr-2">{row.clicks || "—"}</td>
              <td className="pr-2 text-xs">{when(row.lastAt)}</td>
              <td onClick={event => event.stopPropagation()}><div className="flex gap-1.5">
                {row.phone && <button type="button" title="WhatsApp" onClick={() => whatsapp(row.phone, row.name)} className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2a2622]/15"><MessageCircle className="h-3.5 w-3.5" /></button>}
                <a title="Escrever no Gmail" href={`https://mail.google.com/mail/?authuser=mkt.gprojetos@gmail.com&view=cm&fs=1&to=${encodeURIComponent(row.email)}`} target="_blank" rel="noreferrer" className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2a2622]/15"><Mail className="h-3.5 w-3.5" /></a>
              </div></td>
            </tr>
            {open === row.contactId && <tr><td colSpan={7} className="bg-[#faf8f5] px-4 py-3">
              <ol className="relative ml-2 space-y-2 border-l border-[#2a2622]/15 pl-4">{row.events.map((event, i) => <li key={i} className="text-xs">
                <span className={`absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full ${event.type === "saiu" || event.type === "erro" ? "bg-red-600" : event.type === "diagnostico" || event.type === "compra" || event.type === "cadastro" ? "bg-[#4a6346]" : "bg-[#a65e3f]"}`} />
                <span className="font-semibold">{EVENT_LABEL[event.type]}</span>{event.detail ? ` · ${event.detail}` : ""}{event.campaign ? <span className="text-[#776e68]"> · {event.campaign}</span> : null}<span className="text-[#776e68]"> · {when(event.at)}</span>
              </li>)}</ol>
              {row.notes.length > 0 && <p className="mt-2 text-xs text-[#5f5650]"><strong>Anotações:</strong> {row.notes.join(" · ")}</p>}
            </td></tr>}
          </Fragment>)}
          {rows.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-sm text-[#776e68]">Ninguém neste filtro.</td></tr>}
        </tbody></table>{rows.length > 300 && <p className="mt-2 text-xs text-[#776e68]">Mostrando 300 de {rows.length}. Use os filtros ou baixe a lista completa.</p>}</div>
      </div>
    </>}
  </section>;
}

function StageChip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${active ? "border-[#2a2622] bg-[#2a2622] text-white" : "border-[#2a2622]/15 bg-white text-[#5f5650]"}`}>{children}</button>;
}
