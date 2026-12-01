import { DIAGNOSTIC_SCALE, SCORE_BANDS, getDiagnosticDimensions, questionText, type WorkMode } from "@shared/diagnostic";

type Answer = { questionId: string; value: number | null };
type Dim = { id: string; title: string; score: number | null; label: string; answered: number; total: number };
type Result = {
  overallScore: number | null;
  confidenceLabel: string;
  completionPercent: number;
  dimensions: Dim[];
  priorities: Array<{ dimensionId: string; score: number }>;
  strengths: Array<{ title: string; score: number }>;
};

const scaleLabel = (value: number | null | undefined) =>
  value === null || value === undefined ? "N/I" : DIAGNOSTIC_SCALE.find(item => item.value === value)?.label ?? String(value);

/**
 * Parâmetros das notas, visível somente na pré-visualização da administradora.
 * Mostra como cada número do relatório foi calculado, para revisar antes de aprovar.
 */
export function AdminScoringPanel({ result, answers, version, workMode = "team" }: { result: Result; answers: Answer[]; version?: string | null; workMode?: WorkMode }) {
  const definition = getDiagnosticDimensions(version ?? undefined);
  const answerOf = (id: string) => answers.find(answer => answer.questionId === id)?.value;
  const scored = result.dimensions.filter(dim => dim.score !== null);
  const spread = scored.length ? Math.max(...scored.map(d => d.score!)) - Math.min(...scored.map(d => d.score!)) : 0;
  const eligible = result.dimensions.filter(dim => dim.answered >= 3 && dim.score !== null);
  const priorityRank = new Map(result.priorities.map((p, index) => [p.dimensionId, index + 1]));
  const strengthTitles = new Set(result.strengths.map(s => s.title));
  const notInformed = answers.filter(a => a.value === null).length + definition.reduce((sum, d) => sum + d.questions.filter(q => !answers.some(a => a.questionId === q.id)).length, 0);

  const alerts: string[] = [];
  if (result.overallScore === null) alerts.push("Sem nota geral: menos de 6 dimensões com 3 respostas pontuadas.");
  if (notInformed > 0) alerts.push(`${notInformed} pergunta(s) sem resposta pontuada (N/I): não entram na média da dimensão.`);
  if (scored.length > 1 && spread < 10) alerts.push(`Notas muito próximas (diferença de ${spread} pontos): o relatório trata o desafio como transversal, sem uma dimensão dominante.`);
  if (result.confidenceLabel !== "Alta") alerts.push(`Confiança ${result.confidenceLabel.toLowerCase()}: leia as conclusões com mais cautela.`);

  return <section className="print:hidden mx-auto mb-6 max-w-4xl px-5">
    <details open className="rounded-[1.5rem] border-2 border-dashed border-[#a65e3f]/40 bg-white p-6">
      <summary className="cursor-pointer select-none text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Parâmetros das notas · visível só para administradoras · {workMode === "solo" ? "perguntas para quem trabalha sozinho" : "perguntas para empresas com equipe"}</summary>

      <div className="mt-5 grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl bg-[#faf8f5] p-4"><p className="text-xs text-[#776e68]">Nota geral</p><p className="mt-1 font-mono text-2xl font-semibold">{result.overallScore ?? "—"}</p></div>
        <div className="rounded-2xl bg-[#faf8f5] p-4"><p className="text-xs text-[#776e68]">Confiança</p><p className="mt-1 text-lg font-semibold">{result.confidenceLabel}</p></div>
        <div className="rounded-2xl bg-[#faf8f5] p-4"><p className="text-xs text-[#776e68]">Respondido</p><p className="mt-1 font-mono text-2xl font-semibold">{result.completionPercent}%</p></div>
        <div className="rounded-2xl bg-[#faf8f5] p-4"><p className="text-xs text-[#776e68]">Diferença entre maior e menor nota</p><p className="mt-1 font-mono text-2xl font-semibold">{scored.length ? spread : "—"}</p></div>
      </div>

      {alerts.length > 0 && <ul className="mt-4 space-y-1 rounded-2xl bg-[#fbeee6] p-4 text-sm text-[#86472f]">{alerts.map(alert => <li key={alert}>⚠ {alert}</li>)}</ul>}

      <div className="mt-6 grid gap-5 text-sm leading-6 text-[#4a423d] md:grid-cols-2">
        <div>
          <p className="font-semibold text-[#2a2622]">Escala de cada resposta</p>
          <ul className="mt-2 space-y-1">{DIAGNOSTIC_SCALE.map(item => <li key={String(item.value)}><span className="inline-block w-8 font-mono font-semibold text-[#a65e3f]">{item.value ?? "N/I"}</span>{item.label} <span className="text-[#776e68]">· {item.description}</span></li>)}</ul>
        </div>
        <div>
          <p className="font-semibold text-[#2a2622]">Faixas da nota (0 a 100)</p>
          <ul className="mt-2 space-y-1">{SCORE_BANDS.map(band => <li key={band.label}><span className="inline-block w-16 font-mono font-semibold text-[#a65e3f]">{band.min}–{band.max}</span>{band.label}</li>)}</ul>
        </div>
      </div>

      <div className="mt-5 rounded-2xl bg-[#faf8f5] p-4 text-sm leading-6 text-[#4a423d]">
        <p className="font-semibold text-[#2a2622]">Como os números são calculados</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><strong>Nota da dimensão</strong> = média das respostas pontuadas × 25 (N/I fica fora da média).</li>
          <li><strong>Nota geral</strong> = média das dimensões com pelo menos 3 respostas pontuadas; só existe se houver 6 ou mais dimensões assim ({eligible.length} neste diagnóstico).</li>
          <li><strong>Confiança</strong>: Alta com 90%+ respondido e todas as dimensões completas; Moderada com 70%+ e 6+ dimensões; senão Baixa.</li>
          <li><strong>Prioridades</strong>: as 5 dimensões com menor nota, em ordem crescente.</li>
          <li><strong>Pontos fortes</strong>: até 3 dimensões com nota 50 ou mais que não estejam entre as prioridades.</li>
          <li><strong>Padrão central</strong>: a dimensão de menor nota; se a diferença entre a maior e a menor nota for menor que 10, o desafio é tratado como transversal.</li>
        </ul>
      </div>

      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-[#2a2622]/10 text-xs uppercase tracking-wider text-[#776e68]"><tr><th className="pb-2">Dimensão</th><th className="pb-2">Respostas</th><th className="pb-2">Cálculo</th><th className="pb-2">Nota</th><th className="pb-2">Faixa</th><th className="pb-2">No relatório</th></tr></thead>
          <tbody>{result.dimensions.map(dim => {
            const questions = definition.find(d => d.id === dim.id)?.questions ?? [];
            const values = questions.map(q => answerOf(q.id));
            const numeric = values.filter((v): v is number => typeof v === "number");
            const formula = numeric.length ? `(${numeric.join(" + ")}) ÷ ${numeric.length} × 25` : "sem respostas pontuadas";
            const rank = priorityRank.get(dim.id);
            const role = rank ? `Prioridade ${rank}` : strengthTitles.has(dim.title) ? "Ponto forte" : "—";
            return <tr key={dim.id} className="border-b border-[#2a2622]/10 align-top">
              <td className="py-3 pr-3 font-semibold">{dim.title}</td>
              <td className="py-3 pr-3"><div className="space-y-1">{questions.map(q => <div key={q.id} className="text-xs leading-5 text-[#6b625c]" title={questionText(q, workMode, version ?? undefined)}><span className="font-mono font-semibold text-[#a65e3f]">{q.id}</span> {answerOf(q.id) ?? "N/I"} · {scaleLabel(answerOf(q.id))}</div>)}</div></td>
              <td className="py-3 pr-3 font-mono text-xs text-[#6b625c]">{formula}</td>
              <td className="py-3 pr-3 font-mono text-base font-semibold">{dim.score ?? "—"}</td>
              <td className="py-3 pr-3 text-xs">{dim.label}</td>
              <td className="py-3 text-xs font-semibold text-[#a65e3f]">{role}</td>
            </tr>;
          })}</tbody>
        </table>
        <p className="mt-2 text-xs text-[#776e68]">Passe o mouse sobre o código da pergunta para ver o texto completo.</p>
      </div>
    </details>
  </section>;
}
