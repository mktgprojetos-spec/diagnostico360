import { INSIGHT_LABELS, clipText, newDistinctQuestions, newId, rankProblems, type Insight, type PlanData } from "@shared/planning";
import { Check, FileText, Loader2, Sparkles, Upload, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { ReviewItem } from "@shared/diagnosticReview";
import { DiagnosticReviewSection } from "./review";
import { AddButton, AreaField, DeleteButton, Empty, GhostButton, Label, Pill, PrimaryButton, Section, SelectField, TextField, type TabProps } from "./ui";

type Source = { id: number; kind: "transcript" | "note" | "document"; title: string; size: number; preview: string; processedAt: Date | string | null; createdAt: Date | string };

const KIND_LABEL = { transcript: "Transcrição", note: "Anotação solta", document: "Documento" } as const;

/** Para onde cada tipo de insight vai quando aceito. */
const DESTINATION: Partial<Record<Insight["type"], string>> = {
  forca: "Forças (SWOT)", fraqueza: "Fraquezas (SWOT)", oportunidade: "Oportunidades (SWOT)", ameaca: "Ameaças (SWOT)",
  problema: "Prioridade dos problemas (GUT)", dor: "Prioridade dos problemas (GUT)", causa: "Causas dos problemas (Ishikawa)", objetivo: "Metas", oferta: "Produtos e serviços", restricao: "Riscos", contradicao: "Pergunta de confirmação",
};

export function applyInsight(data: PlanData, insight: Insight, problemId?: string): PlanData {
  const origin = { kind: "sessao" as const, refId: insight.id, label: INSIGHT_LABELS[insight.type] };
  const mark = (d: PlanData, appliedTo: string): PlanData => ({ ...d, insights: d.insights.map(i => i.id === insight.id ? { ...i, status: "aceito" as const, appliedTo } : i) });
  const swotMap = { forca: "S", fraqueza: "W", oportunidade: "O", ameaca: "T" } as const;
  if (insight.type in swotMap) {
    const quadrant = swotMap[insight.type as keyof typeof swotMap];
    return mark({ ...data, swot: [...data.swot, { id: newId(), quadrant, text: insight.text, weight: 2, origin }] }, `swot:${quadrant}`);
  }
  if (insight.type === "problema" || insight.type === "dor") return mark({ ...data, problems: [...data.problems, { id: newId(), title: clipText(insight.text, 300), description: insight.evidence ? `Na sessão: “${clipText(insight.evidence, 600)}”` : "", g: 3, u: 3, t: 3, validated: true, origin }] }, "gut");
  if (insight.type === "causa" && problemId) {
    const has = data.ishikawa.some(d => d.problemId === problemId);
    const cause = { id: newId(), category: "metodo" as const, text: insight.text, isRoot: false };
    const ishikawa = has ? data.ishikawa.map(d => d.problemId === problemId ? { ...d, causes: [...d.causes, cause] } : d) : [...data.ishikawa, { problemId, causes: [cause] }];
    return mark({ ...data, ishikawa }, `ishikawa:${problemId}`);
  }
  if (insight.type === "objetivo") return mark({ ...data, objectives: data.objectives.length >= 8 ? data.objectives : [...data.objectives, { id: newId(), title: clipText(insight.text, 300), description: insight.evidence ? `Na sessão: “${clipText(insight.evidence, 600)}”` : "", perspective: "clientes", dimensionIds: [], kpis: [] }] }, "objetivo");
  if (insight.type === "oferta") return mark({ ...data, offerings: [...data.offerings, { id: newId(), name: clipText(insight.text, 120), revenue: 0, marketGrowth: 0, relativeShare: 1, attractiveness: {}, strength: {}, notes: insight.evidence ? `Na sessão: “${clipText(insight.evidence, 600)}”` : "" }] }, "portfolio");
  if (insight.type === "restricao") return mark({ ...data, risks: [...data.risks, { id: newId(), initiativeId: "", text: insight.text, probability: 2, impact: 2, mitigation: "", owner: "" }] }, "risco");
  if (insight.type === "contradicao") return mark({ ...data, questions: [...data.questions, { id: newId(), text: `Confirmar: ${insight.text}`, purpose: "Resolver contradição com o diagnóstico", linkedTo: "contradicao", status: "pendente", answer: "", fromAI: true }] }, "pergunta");
  return mark(data, "registro");
}

export function SessionTab({ data, update, readOnly, planId, sources, refetch, reviewItems }: TabProps & { planId: number; sources: Source[]; refetch: () => void; reviewItems: ReviewItem[] }) {
  // Perguntas estratégicas e lacunas já estão no questionário de validação: o roteiro não as repete.
  const reviewQuestionTexts = useMemo(() => reviewItems.filter(item => item.kind === "pergunta" || item.kind === "lacuna").map(item => item.text), [reviewItems]);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Source["kind"]>("transcript");
  const [content, setContent] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [causeTarget, setCauseTarget] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<"pendente" | "aceito" | "descartado">("pendente");

  const addSource = trpc.planning.addSource.useMutation({ onSuccess: () => { setTitle(""); setContent(""); refetch(); toast.success("Material salvo."); }, onError: e => toast.error(e.message) });
  const deleteSource = trpc.planning.deleteSource.useMutation({ onSuccess: () => refetch(), onError: e => toast.error(e.message) });
  const organize = trpc.planning.organize.useMutation({
    onSuccess: result => {
      update(d => ({
        ...d,
        insights: [...d.insights, ...result.insights],
        questions: [...d.questions, ...newDistinctQuestions(d.questions, result.questions, reviewQuestionTexts)],
        context: { ...d.context, consultantNotes: result.summary ? `${result.summary}${d.context.consultantNotes ? `\n\n— Anterior —\n${d.context.consultantNotes}` : ""}`.slice(0, 8000) : d.context.consultantNotes },
      }));
      setSelected([]);
      setFilter("pendente");
      refetch();
      toast.success(`${result.insights.length} insights e ${result.questions.length} perguntas para revisar.${result.truncated ? " O material era longo e foi cortado no limite." : ""}`);
    },
    onError: e => toast.error(e.message),
  });
  const suggest = trpc.planning.suggestQuestions.useMutation({ onSuccess: questions => {
    const fresh = newDistinctQuestions(data.questions, questions, reviewQuestionTexts);
    update(d => ({ ...d, questions: [...d.questions, ...newDistinctQuestions(d.questions, fresh, reviewQuestionTexts)] }));
    const skipped = questions.length - fresh.length;
    toast.success(fresh.length ? `${fresh.length} perguntas adicionadas ao roteiro.${skipped ? ` ${skipped} parecidas com as que já existem ficaram de fora.` : ""}` : "As perguntas sugeridas repetiam o roteiro ou o questionário; nada novo foi adicionado.");
  }, onError: e => toast.error(e.message) });

  const problems = rankProblems(data.problems);
  const insights = useMemo(() => data.insights.filter(i => i.status === filter), [data.insights, filter]);
  // Aceite em lote: todos os insights pendentes de um mesmo tipo vão para o destino de uma vez.
  const pendingByType = useMemo(() => {
    const groups = new Map<Insight["type"], number>();
    for (const insight of data.insights) if (insight.status === "pendente") groups.set(insight.type, (groups.get(insight.type) ?? 0) + 1);
    return [...groups.entries()].sort((a, b) => b[1] - a[1]);
  }, [data.insights]);
  const acceptAllOfType = (type: Insight["type"]) => {
    const total = data.insights.filter(i => i.status === "pendente" && i.type === type).length;
    update(d => d.insights.filter(i => i.status === "pendente" && i.type === type).reduce((acc, insight) => applyInsight(acc, insight, causeTarget[insight.id] ?? problems[0]?.id), d));
    toast.success(`${total} insight(s) do tipo “${INSIGHT_LABELS[type]}” aceitos${DESTINATION[type] ? ` e enviados para ${DESTINATION[type]}` : ""}.`);
  };
  const counts = { pendente: data.insights.filter(i => i.status === "pendente").length, aceito: data.insights.filter(i => i.status === "aceito").length, descartado: data.insights.filter(i => i.status === "descartado").length };
  const pendingQuestions = data.questions.filter(q => q.status !== "respondida");
  const answered = data.questions.filter(q => q.status === "respondida");

  const readFile = async (file: File) => {
    if (file.size > 3_000_000) { toast.error("Arquivo muito grande (máx. 3 MB). Envie a transcrição em .txt."); return; }
    if (/\.(docx|pdf)$/i.test(file.name)) { toast.error("Exporte a transcrição como .txt ou copie e cole o texto aqui."); return; }
    setContent(await file.text());
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ""));
    if (/\.(vtt|srt)$/i.test(file.name)) setKind("transcript");
  };

  return (
    <div className="space-y-5">
      <Section guide="sessao" description="Reunião online com transcrição para levantar o que não aparece no questionário. Suba a transcrição e as anotações soltas (prints de conversas, áudios transcritos, observações). A IA organiza o material em insights; você decide o que entra nas matrizes.">
        <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
          {!readOnly && (
            <form className="space-y-3 rounded-2xl border border-[#2a2622]/10 bg-[#faf8f5] p-4" onSubmit={event => { event.preventDefault(); if (!content.trim()) return; addSource.mutate({ planId, kind, title: title.trim() || `${KIND_LABEL[kind]} ${new Date().toLocaleDateString("pt-BR")}`, content }); }}>
              <div className="grid gap-2 sm:grid-cols-[1fr_11rem]"><TextField value={title} onChange={setTitle} placeholder="Título (ex.: Sessão de clareza 02/12)" /><SelectField value={kind} onChange={setKind} options={(Object.keys(KIND_LABEL) as Source["kind"][]).map(k => ({ value: k, label: KIND_LABEL[k] }))} /></div>
              <AreaField value={content} onChange={setContent} rows={7} placeholder="Cole aqui a transcrição ou as anotações soltas…" />
              <div className="flex flex-wrap items-center gap-2">
                <PrimaryButton type="submit" disabled={!content.trim() || addSource.isPending}>{addSource.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Salvar material</PrimaryButton>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#2a2622]/15 bg-white px-3 py-2 text-xs font-semibold"><Upload className="h-3.5 w-3.5" /> Enviar arquivo (.txt, .vtt, .srt, .md)<input type="file" accept=".txt,.vtt,.srt,.md,.csv" className="hidden" onChange={event => { const file = event.target.files?.[0]; if (file) void readFile(file); event.target.value = ""; }} /></label>
                {content && <span className="text-xs text-[#776e68]">{content.length.toLocaleString("pt-BR")} caracteres</span>}
              </div>
              <p className="text-[11px] leading-5 text-[#776e68]">Google Meet, Zoom e Teams exportam a transcrição em .txt ou .vtt. Evite subir dados pessoais de terceiros (CPF, saúde, dados bancários).</p>
            </form>
          )}
          <div>
            <div className="flex items-center justify-between"><Label>Materiais ({sources.length})</Label>
              {!readOnly && <PrimaryButton disabled={!selected.length || organize.isPending} onClick={() => organize.mutate({ planId, sourceIds: selected })}>{organize.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} {organize.isPending ? "Organizando… pode levar até 2 minutos" : `Organizar com IA ${selected.length ? `(${selected.length})` : ""}`}</PrimaryButton>}
            </div>
            {!sources.length ? <Empty>Nenhum material ainda.</Empty> : (
              <ul className="mt-2 space-y-2">
                {sources.map(source => (
                  <li key={source.id} className="flex items-start gap-3 rounded-xl border border-[#2a2622]/10 p-3">
                    {!readOnly && <input type="checkbox" className="mt-1" checked={selected.includes(source.id)} onChange={event => setSelected(prev => event.target.checked ? [...prev, source.id] : prev.filter(x => x !== source.id))} aria-label={`Selecionar ${source.title}`} />}
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#a65e3f]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{source.title}</p>
                      <p className="text-[11px] text-[#776e68]">{KIND_LABEL[source.kind]} · {source.size.toLocaleString("pt-BR")} caracteres · {new Date(source.createdAt).toLocaleDateString("pt-BR")} {source.processedAt ? "· organizado pela IA" : ""}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-[#6b625c]">{source.preview}</p>
                    </div>
                    <DeleteButton readOnly={readOnly} onClick={() => { if (confirmDelete()) deleteSource.mutate({ planId, sourceId: source.id }); }} />
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4"><Label>Leitura da sessão (resumo da IA, editável)</Label><AreaField value={data.context.consultantNotes} onChange={consultantNotes => update(d => ({ ...d, context: { ...d.context, consultantNotes } }))} readOnly={readOnly} rows={6} placeholder="Depois de organizar os materiais, a leitura aparece aqui. Edite livremente." /></div>
          </div>
        </div>
      </Section>

      <DiagnosticReviewSection data={data} update={update} readOnly={readOnly} items={reviewItems} />

      <Section eyebrow="Etapa 2" title="Insights para revisar" description="Cada insight traz o trecho que o sustenta. Aceitar envia o item para a matriz indicada; descartar mantém o registro fora do plano."
        actions={<div className="flex gap-1">{(["pendente", "aceito", "descartado"] as const).map(f => <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${filter === f ? "bg-[#2a2622] text-white" : "bg-[#f1e8e1] text-[#6b625c]"}`}>{f === "pendente" ? "Pendentes" : f === "aceito" ? "Aceitos" : "Descartados"} ({counts[f]})</button>)}</div>}>
        {filter === "pendente" && !readOnly && pendingByType.length > 0 && (
          <div className="mb-4 rounded-2xl bg-[#faf8f5] p-3">
            <p className="text-xs font-semibold text-[#4a433e]">Aceitar todos de um tipo <span className="font-normal text-[#776e68]">— revise o texto antes, se precisar; cada um vai para o destino indicado.</span></p>
            <div className="mt-2 flex flex-wrap gap-2">
              {pendingByType.map(([type, total]) => {
                const blocked = type === "causa" && !problems.length;
                return <button key={type} type="button" disabled={blocked} title={blocked ? "Cadastre um problema na GUT primeiro." : DESTINATION[type] ? `Enviar para ${DESTINATION[type]}` : "Guardar no registro do plano"} onClick={() => acceptAllOfType(type)} className="inline-flex items-center gap-1 rounded-full border border-emerald-700/30 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-40"><Check className="h-3.5 w-3.5" /> {INSIGHT_LABELS[type]} ({total})</button>;
              })}
            </div>
          </div>
        )}
        {!insights.length ? <Empty>{filter === "pendente" ? "Nenhum insight pendente. Selecione materiais e clique em “Organizar com IA”." : "Nada aqui."}</Empty> : (
          <ul className="grid gap-3 md:grid-cols-2">
            {insights.map(insight => (
              <li key={insight.id} className="rounded-2xl border border-[#2a2622]/10 p-4">
                <div className="flex items-center justify-between gap-2"><Pill tone={insight.type === "contradicao" || insight.type === "necessidade_oculta" ? "accent" : "neutral"}>{INSIGHT_LABELS[insight.type]}</Pill><span className="text-[11px] text-[#776e68]">{DESTINATION[insight.type] ? `→ ${DESTINATION[insight.type]}` : "→ Registro do plano"}</span></div>
                {filter === "pendente" && !readOnly ? <div className="mt-2"><AreaField value={insight.text} rows={2} onChange={text => update(d => ({ ...d, insights: d.insights.map(i => i.id === insight.id ? { ...i, text } : i) }))} /></div> : <p className="mt-2 text-sm leading-6">{insight.text}</p>}
                {insight.evidence && <blockquote className="mt-2 border-l-2 border-[#a65e3f]/40 pl-3 text-xs italic leading-5 text-[#6b625c]">“{insight.evidence}”</blockquote>}
                {filter === "pendente" && !readOnly && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {insight.type === "causa" && (problems.length ? <SelectField value={causeTarget[insight.id] ?? problems[0].id} onChange={v => setCauseTarget(prev => ({ ...prev, [insight.id]: v }))} options={problems.map(p => ({ value: p.id, label: `Causa de: ${p.title}` }))} className="max-w-[14rem] text-xs" /> : <span className="text-xs text-amber-800">Cadastre um problema na GUT primeiro.</span>)}
                    <button type="button" disabled={insight.type === "causa" && !problems.length} onClick={() => update(d => applyInsight(d, insight, causeTarget[insight.id] ?? problems[0]?.id))} className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"><Check className="h-3.5 w-3.5" /> Aceitar</button>
                    <GhostButton onClick={() => update(d => ({ ...d, insights: d.insights.map(i => i.id === insight.id ? { ...i, status: "descartado" as const } : i) }))}><X className="h-3 w-3" /> Descartar</GhostButton>
                  </div>
                )}
                {filter !== "pendente" && !readOnly && <div className="mt-2"><GhostButton onClick={() => update(d => ({ ...d, insights: d.insights.map(i => i.id === insight.id ? { ...i, status: "pendente" as const } : i) }))}>Voltar para pendentes</GhostButton>{insight.status === "aceito" && <span className="ml-2 text-[11px] text-[#776e68]">Aplicado em: {insight.appliedTo}. Se precisar desfazer, remova o item na matriz.</span>}</div>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section eyebrow="Etapa 3" title="Roteiro de perguntas" description="Perguntas de aprofundamento geradas a partir do diagnóstico (uma por dimensão mais frágil, desafio e expectativa) e dos materiais. Lacunas e perguntas estratégicas do relatório já estão no questionário de validação, e a IA não sugere perguntas parecidas com as que já existem. Registre a resposta durante a reunião: as respostas alimentam a IA nas próximas análises."
        actions={!readOnly && <><GhostButton disabled={suggest.isPending} onClick={() => suggest.mutate({ planId })}>{suggest.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} Sugerir perguntas com IA</GhostButton><AddButton onClick={() => update(d => ({ ...d, questions: [...d.questions, { id: newId(), text: "", purpose: "", linkedTo: "manual", status: "pendente", answer: "", fromAI: false }] }))}>Pergunta</AddButton></>}>
        {!data.questions.length ? <Empty>Sem perguntas no roteiro.</Empty> : (
          <div className="space-y-3">
            {[...pendingQuestions, ...answered].map((question, index) => (
              <div key={question.id} className={`rounded-2xl border p-4 ${question.status === "respondida" ? "border-emerald-200 bg-emerald-50/30" : "border-[#2a2622]/10"}`}>
                <div className="flex items-start gap-3">
                  <span className="font-serif text-lg text-[#a65e3f]">{index + 1}</span>
                  <div className="min-w-0 flex-1 space-y-2">
                    {readOnly ? <p className="font-semibold">{question.text}</p> : <AreaField value={question.text} rows={2} onChange={text => update(d => ({ ...d, questions: d.questions.map(q => q.id === question.id ? { ...q, text } : q) }))} placeholder="Pergunta" />}
                    {question.purpose && <p className="text-xs text-[#776e68]">Para quê: {question.purpose}{question.fromAI ? " · sugerida pela IA" : ""}</p>}
                    <AreaField value={question.answer} rows={2} readOnly={readOnly} placeholder="Resposta do cliente (anote palavras exatas quando forem reveladoras)" onChange={answer => update(d => ({ ...d, questions: d.questions.map(q => q.id === question.id ? { ...q, answer, status: answer.trim() ? "respondida" : q.status === "respondida" ? "feita" : q.status } : q) }))} />
                  </div>
                  <DeleteButton readOnly={readOnly} onClick={() => update(d => ({ ...d, questions: d.questions.filter(q => q.id !== question.id) }))} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

function confirmDelete() {
  // eslint-disable-next-line no-alert
  return typeof window === "undefined" ? true : window.confirm("Excluir este material? Os insights já aceitos continuam no plano.");
}
