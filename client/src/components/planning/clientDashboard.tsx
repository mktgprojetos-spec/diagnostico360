import { PLAN_TIERS, planEndDate, roadmapMonths, type Action, type PlanData, type PlanPeriod } from "@shared/planning";
import { approvedProjects, attackOrder } from "@shared/planDecisions";
import { ArrowRight, CalendarDays, Check, CircleDot, Flag, MapPin, User } from "lucide-react";
import { useMemo, useState } from "react";

/**
 * Painel do cliente: só o essencial para decidir e executar.
 * Onde o plano quer chegar, o que fazer agora, as metas e os projetos na ordem.
 * Sem investimentos detalhados, carga de horas, alertas ou histórico (ficam com a consultora).
 */

const STATUS: Record<Action["status"], { label: string; color: string; bg: string }> = {
  nao_iniciada: { label: "A começar", color: "#4F6A86", bg: "#EEF2F6" },
  em_andamento: { label: "Em andamento", color: "#A65E3F", bg: "#F8EEE8" },
  concluida: { label: "Concluída", color: "#2F6B4F", bg: "#EAF4EE" },
  bloqueada: { label: "Travada", color: "#B3443A", bg: "#FBEDEB" },
};

const day = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "") : "");
const month = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(".", "").replace(" de ", "/") : "");
const todayIso = () => new Date().toISOString().slice(0, 10);

export function ClientDashboard({ data, period, onOpenReport }: { data: PlanData; period?: PlanPeriod | null; onOpenReport?: () => void }) {
  const today = todayIso();
  const months = roadmapMonths(data.context.startDate, data.context.horizonMonths);
  const end = planEndDate(data.context);
  const current = months.findIndex(m => m.key === today.slice(0, 7));
  const started = !!data.context.startDate && today >= data.context.startDate;
  const finished = !!end && today > end;
  const projects = attackOrder(approvedProjects(data));
  const projectOf = (id: string) => projects.find(p => p.id === id);
  const actions = projects.flatMap(p => p.actions);
  const done = actions.filter(a => a.status === "concluida").length;
  const late = (a: Action) => a.status !== "concluida" && !!a.end && a.end < today;

  // O que fazer agora: travadas e atrasadas primeiro, depois o que está em andamento e o que começa antes.
  const rank = (a: Action) => (a.status === "bloqueada" ? 0 : late(a) ? 1 : a.status === "em_andamento" ? 2 : 3);
  const focus = actions.filter(a => a.status !== "concluida").sort((a, b) => rank(a) - rank(b) || (a.start || "9999").localeCompare(b.start || "9999")).slice(0, 3);

  const lead = data.objectives[0]?.title;
  const tier = period ? PLAN_TIERS[period] : null;

  return (
    <div className="space-y-6">
      {/* Para onde vamos */}
      <section className="grid gap-6 rounded-[2rem] bg-[#2a2622] p-6 text-white sm:p-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#E8B9A0]">Seu plano{tier ? ` · ${tier.label}` : ""}{end ? ` · até ${month(end)}` : ""}</p>
          <h1 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">{lead ? lead : "Seu plano estratégico"}</h1>
          {data.objectives.length > 1 && <p className="mt-2 text-sm text-white/70">e mais {data.objectives.length - 1} meta{data.objectives.length > 2 ? "s" : ""} para o período</p>}
        </div>
        <div>
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold">{finished ? "Plano concluído" : started ? `Mês ${current + 1} de ${months.length}` : `Começa em ${day(data.context.startDate)}`}</span>
            <span className="text-white/60">{done} de {actions.length} etapas feitas</span>
          </div>
          <div className="mt-3 flex gap-1" aria-label="Meses do plano">
            {months.map((m, i) => (
              <span key={m.key} className="flex-1">
                <span className="block h-2.5 rounded-full" style={{ background: finished || (started && i < current) ? "#8FD1AE" : started && i === current ? "#E8B9A0" : "rgba(255,255,255,.15)" }} />
                {(months.length <= 6 || i % 3 === 0) && <span className={`mt-1.5 block text-[10px] uppercase tracking-wide ${started && i === current ? "font-bold text-white" : "text-white/50"}`}>{m.label.replace(/\.? de /, "/").replace(".", "")}</span>}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* O que fazer agora */}
      <section>
        <h2 className="flex items-baseline gap-3 px-1 font-serif text-2xl">O que fazer agora <span className="hidden font-sans text-sm text-[#776e68] sm:inline">as próximas etapas do plano</span></h2>
        {!focus.length ? (
          <p className="mt-3 flex items-center gap-2 rounded-[1.5rem] bg-[#EAF4EE] p-5 font-semibold text-[#2F6B4F]"><Check className="h-5 w-5" /> Tudo em dia. Nenhuma etapa pendente.</p>
        ) : (
          <ol className="mt-3 grid gap-3 md:grid-cols-3">
            {focus.map((action, index) => {
              const status = late(action) && action.status !== "bloqueada" ? { label: "Atrasada", color: "#B3443A", bg: "#FBEDEB" } : STATUS[action.status];
              const project = projectOf(action.initiativeId);
              return (
                <li key={action.id} className={`flex flex-col rounded-[1.5rem] bg-white p-5 shadow-[0_0_0_1px_rgba(42,38,34,0.08)] ${index === 0 ? "ring-2 ring-[#A65E3F]" : ""}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-3xl leading-none text-[#A65E3F]">{index + 1}</span>
                    <span className="rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: status.bg, color: status.color }}>{status.label}</span>
                  </div>
                  <p className="mt-3 text-[17px] font-semibold leading-snug">{action.what}</p>
                  {project && <p className="mt-1 text-xs text-[#776e68]">Projeto: {project.title}</p>}
                  <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-4 text-sm text-[#4a433e]">
                    {action.who && <span className="flex items-center gap-1.5"><User className="h-4 w-4 text-[#A65E3F]" />{action.who}</span>}
                    {action.end && <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-[#A65E3F]" />até {day(action.end)}</span>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <GoalsMap data={data} projects={projects} months={months} current={finished ? months.length : started ? current : -1} today={today} />

        {/* Como vamos chegar */}
        <section>
          <h2 className="px-1 font-serif text-2xl">Os projetos, em ordem</h2>
          <ol className="mt-3 grid gap-2.5 md:grid-cols-2">
            {projects.map((project, index) => {
              const total = project.actions.length;
              const finishedSteps = project.actions.filter(a => a.status === "concluida").length;
              const hasLate = project.actions.some(late);
              const pct = total ? finishedSteps / total : 0;
              return (
                <li key={project.id} className="flex items-center gap-4 rounded-[1.5rem] bg-white p-4 shadow-[0_0_0_1px_rgba(42,38,34,0.08)]">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-serif text-lg ${pct === 1 ? "bg-[#2F6B4F] text-white" : index === 0 ? "bg-[#2a2622] text-white" : "bg-[#f1e8e1] text-[#2a2622]"}`}>{pct === 1 ? <Check className="h-5 w-5" /> : index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{project.title}</span>
                    <span className="mt-2 flex items-center gap-3">
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#f1e8e1]"><span className="block h-full rounded-full" style={{ width: `${Math.max(pct * 100, pct ? 6 : 0)}%`, background: hasLate ? "#B3443A" : "#2F6B4F" }} /></span>
                      <span className="shrink-0 text-xs text-[#6b625c]">{finishedSteps} de {total} {total === 1 ? "etapa" : "etapas"}</span>
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-[#776e68]">
                      {project.start && <span>{month(project.start)}{project.end && project.end.slice(0, 7) !== project.start.slice(0, 7) ? ` → ${month(project.end)}` : ""}</span>}
                      {project.owner && <span>{project.owner}</span>}
                      {hasLate && <span className="font-semibold text-[#B3443A]">tem etapa atrasada</span>}
                    </span>
                  </span>
                </li>
              );
            })}
            {!projects.length && <li className="rounded-[1.5rem] bg-white p-5 text-sm text-[#776e68]">Os projetos aparecem aqui quando o plano for aprovado.</li>}
          </ol>
        </section>

      {onOpenReport && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[1.5rem] bg-[#f1e8e1] p-5">
          <p className="flex items-center gap-2.5 text-sm text-[#4a433e]"><CircleDot className="h-4 w-4 text-[#A65E3F]" /> Quer entender o porquê de cada escolha? Está tudo no relatório completo.</p>
          <button type="button" onClick={onOpenReport} className="inline-flex items-center gap-2 rounded-full bg-[#2a2622] px-5 py-2.5 text-sm font-semibold text-white">Ver relatório <ArrowRight className="h-4 w-4" /></button>
        </section>
      )}
    </div>
  );
}

/* Mapa das metas --------------------------------------------------------------------------- */

const GOAL_COLORS = ["#A65E3F", "#2F6B4F", "#4F6A86", "#A8701A", "#8C6BA8"];
type Project = ReturnType<typeof approvedProjects>[number];

/**
 * Um caminho do primeiro ao último mês do plano até a chegada (as metas).
 * Cada projeto é uma parada no mês em que termina; escolher uma meta acende só os projetos dela.
 */
function GoalsMap({ data, projects, months, current, today }: { data: PlanData; projects: Project[]; months: ReturnType<typeof roadmapMonths>; current: number; today: string }) {
  const [goal, setGoal] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const colorOf = (objectiveId: string) => { const i = data.objectives.findIndex(o => o.id === objectiveId); return i >= 0 ? GOAL_COLORS[i % GOAL_COLORS.length] : "#8A817B"; };
  const order = new Map(projects.map((p, i) => [p.id, i + 1]));

  // Caminho: uma parada por mês e a chegada, em onda suave.
  const n = Math.max(1, months.length);
  const W = 1000, left = 50, right = 120;
  const step = (W - left - right) / n;
  const stackOf = (p: Project) => (p.end || p.start || "").slice(0, 7);
  const tallest = Math.max(1, ...Array.from(projects.reduce((m, p) => m.set(stackOf(p), (m.get(stackOf(p)) ?? 0) + 1), new Map<string, number>()).values()));
  const base = 100 + (tallest - 1) * 46;
  const H = base + 120;
  const points = [...months.map((_, i) => ({ x: left + i * step, y: base + Math.sin(i * 1.1) * 30 })), { x: W - right + 40, y: base - 10 }];
  const path = points.reduce((acc, p, i, all) => {
    if (i === 0) return `M ${p.x} ${p.y}`;
    const prev = all[i - 1];
    const mx = (prev.x + p.x) / 2;
    return `${acc} C ${mx} ${prev.y}, ${mx} ${p.y}, ${p.x} ${p.y}`;
  }, "");
  const progress = current < 0 ? 0 : Math.min(1, (current + 0.5) / points.length);

  // Projetos no mês em que terminam; vários no mesmo mês sobem em fila.
  const stops = useMemo(() => {
    const used = new Map<number, number>();
    return projects.map(p => {
      const key = stackOf(p);
      let idx = months.findIndex(m => m.key === key);
      if (idx < 0) idx = key && months.length && key > months[months.length - 1].key ? months.length - 1 : 0;
      const level = used.get(idx) ?? 0;
      used.set(idx, level + 1);
      const total = p.actions.length, finished = p.actions.filter(a => a.status === "concluida").length;
      return { project: p, idx, level, done: total > 0 && finished === total, total, finished, late: p.actions.some(a => a.status !== "concluida" && !!a.end && a.end < today), outside: !!p.end && months.length > 0 && p.end.slice(0, 7) > months[months.length - 1].key };
    });
  }, [projects, months, today]);

  const selected = stops.find(s => s.project.id === picked) ?? null;
  const visible = (s: (typeof stops)[number]) => !goal || s.project.initiative.objectiveId === goal;
  const activeGoal = data.objectives.find(o => o.id === goal) ?? null;
  const nextStep = selected?.project.actions.filter(a => a.status !== "concluida").sort((a, b) => (a.start || "9999").localeCompare(b.start || "9999"))[0];

  return (
    <section className="rounded-[2rem] bg-white p-5 shadow-[0_0_0_1px_rgba(42,38,34,0.08)] sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-serif text-2xl">Mapa das metas</h2>
        <p className="text-sm text-[#776e68]">Escolha uma meta para ver o caminho até ela.</p>
      </div>

      {/* As metas: destino de cada caminho */}
      <div className="mt-4 grid gap-2.5" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(15rem, 1fr))` }} role="tablist" aria-label="Metas">
        {data.objectives.map((objective, index) => {
          const on = goal === objective.id;
          const color = GOAL_COLORS[index % GOAL_COLORS.length];
          const kpi = objective.kpis.find(k => k.baseline || k.target);
          const count = stops.filter(s => s.project.initiative.objectiveId === objective.id).length;
          return (
            <button key={objective.id} type="button" role="tab" aria-selected={on} onClick={() => { setGoal(on ? null : objective.id); setPicked(null); }}
              className="rounded-[1.25rem] border-2 p-4 text-left transition hover:-translate-y-0.5" style={{ borderColor: on ? color : "transparent", background: on ? "#fff" : "#faf8f5", boxShadow: on ? `0 8px 24px -12px ${color}` : undefined }}>
              <span className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white" style={{ background: color }}><Flag className="h-3.5 w-3.5" /></span>
                <span className="min-w-0">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color }}>Meta {index + 1} · {count} projeto{count === 1 ? "" : "s"}</span>
                  <span className="mt-0.5 block font-semibold leading-snug">{objective.title}</span>
                </span>
              </span>
              {kpi && (
                <span className="mt-3 flex items-center gap-2 text-sm">
                  <span className="rounded-lg bg-[#f1e8e1] px-2 py-1 font-semibold">{kpi.baseline || "—"}</span>
                  <span className="h-0.5 flex-1 rounded-full" style={{ background: `linear-gradient(90deg, #d9cfc7, ${color})` }} />
                  <span className="rounded-lg px-2 py-1 font-semibold text-white" style={{ background: color }}>{kpi.target || "—"}</span>
                </span>
              )}
              {kpi?.name && <span className="mt-1.5 block text-xs text-[#776e68]">{kpi.name}{kpi.deadline ? ` · até ${month(kpi.deadline)}` : ""}</span>}
            </button>
          );
        })}
      </div>

      {/* O caminho */}
      <div className="-mx-2 mt-4 overflow-x-auto px-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[720px]" role="group" aria-label="Caminho do plano, mês a mês, até as metas">
          <path d={path} fill="none" stroke="#efe7df" strokeWidth={26} strokeLinecap="round" />
          <path d={path} fill="none" stroke="#8FD1AE" strokeWidth={26} strokeLinecap="round" pathLength={1000} strokeDasharray={`${progress * 1000} 1000`} />
          <path d={path} fill="none" stroke="#fff" strokeWidth={2} strokeDasharray="8 10" />
          {months.map((m, i) => (
            <g key={m.key}>
              <circle cx={points[i].x} cy={points[i].y} r={6} fill={i <= current ? "#2F6B4F" : "#fff"} stroke={i <= current ? "#2F6B4F" : "#cfc3b8"} strokeWidth={2.5} />
              <text x={points[i].x} y={points[i].y + 36} textAnchor="middle" fontSize={13} fontWeight={i === current ? 700 : 500} fill={i === current ? "#2a2622" : "#8a817b"}>{m.label.replace(/\.? de /, "/").replace(".", "")}</text>
            </g>
          ))}
          {/* Chegada */}
          <g>
            <circle cx={points[n].x} cy={points[n].y} r={30} fill={activeGoal ? colorOf(activeGoal.id) : "#2a2622"} />
            <path d={`M ${points[n].x - 8} ${points[n].y + 11} V ${points[n].y - 13} L ${points[n].x + 11} ${points[n].y - 6} L ${points[n].x - 8} ${points[n].y + 1}`} fill="none" stroke="#fff" strokeWidth={2.5} strokeLinejoin="round" />
            <text x={points[n].x} y={points[n].y + 52} textAnchor="middle" fontSize={13} fontWeight={700} fill="#2a2622">{activeGoal ? (activeGoal.kpis.find(k => k.target)?.target ?? "Chegada") : "Chegada"}</text>
          </g>
          {/* Você está aqui */}
          {current >= 0 && current < months.length && (
            <g aria-label="Você está aqui">
              <rect x={points[current].x - 52} y={points[current].y + 46} width={104} height={24} rx={12} fill="#2a2622" />
              <text x={points[current].x} y={points[current].y + 62} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff" letterSpacing={0.5}>VOCÊ ESTÁ AQUI</text>
            </g>
          )}
          {/* Paradas: os projetos */}
          {stops.map(s => {
            const p = points[s.idx];
            const cy = p.y - 56 - s.level * 46;
            const color = colorOf(s.project.initiative.objectiveId);
            const on = picked === s.project.id;
            const dim = !visible(s);
            return (
              <g key={s.project.id} role="button" tabIndex={0} aria-label={`Projeto ${order.get(s.project.id)}: ${s.project.title}`} aria-pressed={on}
                onClick={() => setPicked(on ? null : s.project.id)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPicked(on ? null : s.project.id); } }}
                className="cursor-pointer outline-none" style={{ opacity: dim ? 0.18 : 1, transition: "opacity .3s" }}>
                <line x1={p.x} y1={p.y - 8} x2={p.x} y2={cy + 18} stroke={color} strokeWidth={2} strokeDasharray="3 4" />
                {on && <circle cx={p.x} cy={cy} r={27} fill="none" stroke="#2a2622" strokeWidth={3} />}
                <circle cx={p.x} cy={cy} r={20} fill={s.done ? "#2F6B4F" : "#fff"} stroke={s.late ? "#B3443A" : color} strokeWidth={4} />
                {s.total > 0 && !s.done && <circle cx={p.x} cy={cy} r={20} fill="none" stroke={color} strokeWidth={4} pathLength={100} strokeDasharray={`${(s.finished / s.total) * 100} 100`} transform={`rotate(-90 ${p.x} ${cy})`} opacity={0.35} />}
                {s.done
                  ? <path d={`M ${p.x - 7} ${cy} l 5 5 l 9 -10`} fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                  : <text x={p.x} y={cy + 5} textAnchor="middle" fontSize={15} fontWeight={700} fill={color}>{order.get(s.project.id)}</text>}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legenda e detalhe da parada escolhida */}
      {selected ? (
        <div className="mt-3 grid gap-4 rounded-[1.5rem] p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" style={{ background: "#faf8f5", borderLeft: `6px solid ${colorOf(selected.project.initiative.objectiveId)}` }}>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: colorOf(selected.project.initiative.objectiveId) }}>Projeto {order.get(selected.project.id)}{selected.project.objectiveTitle ? ` · leva à meta: ${selected.project.objectiveTitle}` : ""}</p>
            <p className="mt-1 font-serif text-xl leading-snug">{selected.project.title}</p>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#4a433e]">
              <span>{selected.finished} de {selected.total} {selected.total === 1 ? "etapa feita" : "etapas feitas"}</span>
              {selected.project.start && <span>{month(selected.project.start)} → {month(selected.project.end || selected.project.start)}</span>}
              {selected.project.owner && <span>{selected.project.owner}</span>}
              {selected.late && <span className="font-semibold text-[#B3443A]">tem etapa atrasada</span>}
              {selected.outside && <span className="font-semibold text-[#A8701A]">termina depois do fim do plano</span>}
            </p>
          </div>
          {nextStep && (
            <div className="rounded-2xl bg-white p-4 sm:max-w-xs">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Próximo passo</p>
              <p className="mt-1 text-sm font-semibold leading-snug">{nextStep.what}</p>
              {nextStep.end && <p className="mt-1 text-xs text-[#776e68]">até {day(nextStep.end)}{nextStep.who ? ` · ${nextStep.who}` : ""}</p>}
            </div>
          )}
        </div>
      ) : (
        <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#6b625c]">
          <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#A65E3F]" /> Toque numa parada para ver o projeto</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-[#2F6B4F]" /> concluído</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-[3px] border-[#B3443A] bg-white" /> com etapa atrasada</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-6 rounded-full bg-[#8FD1AE]" /> caminho já percorrido</span>
        </p>
      )}
    </section>
  );
}
