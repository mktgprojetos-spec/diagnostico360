/**
 * Execução do plano: andamento das metas, pontuação do cronograma (pontos, níveis,
 * conquistas e sequência semanal) e exportação para a agenda (.ics e Google Agenda).
 * Funções puras, usadas pela área de trabalho, pelo painel do cliente e pelo servidor.
 */
import { planEndDate, type Action, type PlanData } from "./planning";
import { approvedProjects, attackOrder, type ProjectView } from "./planDecisions";

/* Andamento das metas ---------------------------------------------------- */

export type GoalStage = "a_decidir" | "decidida" | "em_execucao" | "concluida";
export const GOAL_STAGES: Record<GoalStage, { label: string; hint: string }> = {
  a_decidir: { label: "A decidir", hint: "ainda sem projeto aprovado" },
  decidida: { label: "Decidida", hint: "projetos aprovados, execução ainda não começou" },
  em_execucao: { label: "Em execução", hint: "pelo menos uma etapa começou" },
  concluida: { label: "Concluída", hint: "todas as etapas feitas" },
};
export const GOAL_STAGE_ORDER: GoalStage[] = ["decidida", "em_execucao", "concluida"];

export type GoalView = { id: string; title: string; index: number; stage: GoalStage; projects: ProjectView[]; steps: number; done: number; start: string; end: string };

export function goalProgress(plan: PlanData): GoalView[] {
  const projects = attackOrder(approvedProjects(plan));
  return plan.objectives.map((objective, index) => {
    const list = projects.filter(p => p.initiative.objectiveId === objective.id);
    const actions = list.flatMap(p => p.actions);
    const done = actions.filter(a => a.status === "concluida").length;
    const started = actions.some(a => a.status === "em_andamento" || a.status === "concluida");
    const stage: GoalStage = !list.length ? "a_decidir" : actions.length > 0 && done === actions.length ? "concluida" : started ? "em_execucao" : "decidida";
    const starts = list.map(p => p.start).filter(Boolean).sort();
    const ends = list.map(p => p.end).filter(Boolean).sort();
    return { id: objective.id, title: objective.title, index, stage, projects: list, steps: actions.length, done, start: starts[0] ?? "", end: ends[ends.length - 1] ?? "" };
  });
}

export function goalCounts(plan: PlanData) {
  const goals = goalProgress(plan);
  const count = (stage: GoalStage) => goals.filter(g => g.stage === stage).length;
  return { total: goals.length, a_decidir: count("a_decidir"), decidida: count("decidida"), em_execucao: count("em_execucao"), concluida: count("concluida") };
}

/* Marcar etapa ----------------------------------------------------------- */

export const todayIso = (now = new Date()) => new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** Muda a situação de uma etapa e registra o dia em que foi concluída. */
export function setActionStatus(plan: PlanData, actionId: string, status: Action["status"], today = todayIso()): PlanData {
  return {
    ...plan,
    actions: plan.actions.map(a => a.id !== actionId ? a : { ...a, status, doneAt: status === "concluida" ? (a.status === "concluida" && a.doneAt ? a.doneAt : today) : "" }),
  };
}

/* Pontuação -------------------------------------------------------------- */

export const POINTS = { step: 10, onTime: 5, project: 20, goal: 50 } as const;
export const LEVELS = [
  { min: 0, name: "Largada" },
  { min: 30, name: "Em movimento" },
  { min: 80, name: "Ritmo firme" },
  { min: 150, name: "Tração" },
  { min: 250, name: "Alta performance" },
  { min: 400, name: "Plano cumprido" },
] as const;

export type Badge = { id: string; label: string; hint: string; earned: boolean };

const isLate = (a: Action, today: string) => a.status !== "concluida" && !!a.end && a.end < today;
const onTime = (a: Action) => a.status === "concluida" && (!a.end || !a.doneAt || a.doneAt <= a.end);

/** Segunda-feira da semana de uma data (AAAA-MM-DD). */
function weekStart(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

/** Semanas seguidas (até a atual ou a anterior) com pelo menos uma etapa concluída. */
export function weeklyStreak(actions: Action[], today = todayIso()) {
  const weeks = new Set(actions.filter(a => a.status === "concluida" && a.doneAt).map(a => weekStart(a.doneAt)));
  if (!weeks.size) return 0;
  const cursor = new Date(`${weekStart(today)}T00:00:00Z`);
  if (!weeks.has(cursor.toISOString().slice(0, 10))) cursor.setUTCDate(cursor.getUTCDate() - 7);
  let streak = 0;
  while (weeks.has(cursor.toISOString().slice(0, 10))) { streak++; cursor.setUTCDate(cursor.getUTCDate() - 7); }
  return streak;
}

export function planScore(plan: PlanData, today = todayIso()) {
  const projects = approvedProjects(plan);
  const actions = projects.flatMap(p => p.actions);
  const done = actions.filter(a => a.status === "concluida");
  const doneOnTime = done.filter(onTime);
  const projectsDone = projects.filter(p => p.actions.length > 0 && p.actions.every(a => a.status === "concluida"));
  const goalsDone = goalProgress(plan).filter(g => g.stage === "concluida");
  const points = done.length * POINTS.step + doneOnTime.length * POINTS.onTime + projectsDone.length * POINTS.project + goalsDone.length * POINTS.goal;
  const maxPoints = actions.length * (POINTS.step + POINTS.onTime) + projects.filter(p => p.actions.length).length * POINTS.project + plan.objectives.filter(o => projects.some(p => p.initiative.objectiveId === o.id)).length * POINTS.goal;
  const levelIndex = LEVELS.reduce((acc, level, i) => (points >= level.min ? i : acc), 0);
  const next = LEVELS[levelIndex + 1];
  const late = actions.filter(a => isLate(a, today)).length;
  const streak = weeklyStreak(actions, today);
  const pct = actions.length ? done.length / actions.length : 0;
  const badges: Badge[] = [
    { id: "primeiro", label: "Primeiro passo", hint: "Concluir a primeira etapa", earned: done.length >= 1 },
    { id: "em-dia", label: "Em dia", hint: "Concluir 3 etapas dentro do prazo", earned: doneOnTime.length >= 3 },
    { id: "sequencia", label: "Constância", hint: "3 semanas seguidas concluindo etapas", earned: streak >= 3 },
    { id: "projeto", label: "Projeto entregue", hint: "Concluir todas as etapas de um projeto", earned: projectsDone.length >= 1 },
    { id: "metade", label: "Meio do caminho", hint: "Concluir metade das etapas do plano", earned: pct >= 0.5 },
    { id: "meta", label: "Meta alcançada", hint: "Concluir todos os projetos de uma meta", earned: goalsDone.length >= 1 },
    { id: "final", label: "Plano cumprido", hint: "Concluir todas as etapas", earned: actions.length > 0 && done.length === actions.length },
  ];
  return {
    points, maxPoints, level: LEVELS[levelIndex].name, levelIndex, levels: LEVELS.length,
    nextLevel: next ? { name: next.name, missing: next.min - points, progress: (points - LEVELS[levelIndex].min) / (next.min - LEVELS[levelIndex].min) } : null,
    steps: actions.length, done: done.length, doneOnTime: doneOnTime.length, late, streak, badges,
  };
}

/** Pontos que uma etapa rende ao ser concluída hoje (para mostrar antes do clique). */
export function stepReward(action: Action, today = todayIso()) {
  return POINTS.step + (!action.end || today <= action.end ? POINTS.onTime : 0);
}

/* Agenda ----------------------------------------------------------------- */

const icsDate = (iso: string) => iso.replace(/-/g, "");
const nextDay = (iso: string) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
const icsText = (text: string) => text.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

/** Dobra linhas longas como pede o formato iCalendar (75 caracteres). */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) { out.push(rest.slice(0, 74)); rest = ` ${rest.slice(74)}`; }
  out.push(rest);
  return out.join("\r\n");
}

/** Evento de dia inteiro no prazo de cada etapa (data final; sem ela, a inicial). */
export function planCalendarIcs(plan: PlanData, opts: { planId: number | string; companyName?: string | null; stamp?: Date }) {
  const projects = approvedProjects(plan);
  const stamp = (opts.stamp ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Taynara Campos//Planejamento Estrategico//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${icsText(`Plano estratégico${opts.companyName ? ` · ${opts.companyName}` : ""}`)}`];
  for (const project of projects) {
    for (const action of project.actions) {
      const date = action.end || action.start;
      if (!date || action.status === "concluida") continue;
      const description = [`Projeto: ${project.title}`, action.who && `Responsável: ${action.who}`, action.how && `Como: ${action.how}`, action.start && action.end && action.start !== action.end ? `Período: ${action.start.split("-").reverse().join("/")} a ${action.end.split("-").reverse().join("/")}` : ""].filter(Boolean).join("\n");
      lines.push("BEGIN:VEVENT", `UID:plano-${opts.planId}-${action.id}@taynaracampos.com.br`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${icsDate(date)}`, `DTEND;VALUE=DATE:${icsDate(nextDay(date))}`,
        fold(`SUMMARY:${icsText(`Prazo: ${action.what}`)}`), fold(`DESCRIPTION:${icsText(description)}`), "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", `DESCRIPTION:${icsText(`Amanhã: ${action.what}`)}`, "END:VALARM", "END:VEVENT");
    }
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

/** Link “Adicionar ao Google Agenda” para uma etapa (evento de dia inteiro no prazo). */
export function googleCalendarLink(action: Action, projectTitle: string) {
  const date = action.end || action.start;
  if (!date) return "";
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Prazo: ${action.what}`,
    dates: `${icsDate(date)}/${icsDate(nextDay(date))}`,
    details: [`Projeto: ${projectTitle}`, action.who && `Responsável: ${action.who}`, action.how].filter(Boolean).join("\n"),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/* Calendário ------------------------------------------------------------- */

export type CalendarItem = { action: Action; project: ProjectView; date: string; late: boolean };

/** Etapas por mês (no dia do prazo), para o calendário do cronograma. */
export function calendarItems(plan: PlanData, today = todayIso()): CalendarItem[] {
  return approvedProjects(plan).flatMap(project => project.actions.filter(a => a.end || a.start).map(action => ({ action, project, date: action.end || action.start, late: isLate(action, today) })))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const planRange = (plan: PlanData) => ({ start: plan.context.startDate, end: planEndDate(plan.context) });
