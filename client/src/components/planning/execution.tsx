import { executionLabel, formatBRL, newId, planEndDate, rankInitiatives, riskLevel, tierAllows, type Action, type Initiative, type PlanData } from "@shared/planning";
import { approvedProjects, attackOrder } from "@shared/planDecisions";
import { calendarItems, googleCalendarLink, planCalendarIcs, planScore, setActionStatus, stepReward, todayIso } from "@shared/planProgress";
import { AlertTriangle, Award, BookOpen, CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight, Download, Flame, Lock, Plus, Search, ShieldAlert, Sparkles, Trophy, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { ACTION_LIBRARY, CHANNEL_LABELS, guessLibraryGoal, libraryView, type LibraryAction } from "@shared/actionLibrary";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AddButton, AreaField, DeleteButton, Empty, NumberField, Section, SelectField, TextField, TitleField, patchItem, removeItem, type TabProps } from "./ui";
import { GoalsRoadmap } from "./dashboard";

/* Base ----------------------------------------------------------------------------------- */

export const STEP_STATUS: Record<Action["status"], { label: string; color: string; bg: string }> = {
  nao_iniciada: { label: "A começar", color: "#4F6A86", bg: "#EEF2F6" },
  em_andamento: { label: "Em andamento", color: "#A65E3F", bg: "#F8EEE8" },
  concluida: { label: "Concluída", color: "#2F6B4F", bg: "#EAF4EE" },
  bloqueada: { label: "Travada", color: "#B3443A", bg: "#FBEDEB" },
};
const LATE = { label: "Atrasada", color: "#B3443A", bg: "#FBEDEB" };
export const PROJECT_COLORS = ["#2F6B4F", "#A65E3F", "#5E8FB0", "#C9885F", "#7A9E8B", "#8C6BA8", "#B59A3C", "#6B625C"];

const day = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "") : "");
const isLate = (a: Action, today: string) => a.status !== "concluida" && !!a.end && a.end < today;
const statusOf = (a: Action, today: string) => (isLate(a, today) && a.status !== "bloqueada" ? LATE : STEP_STATUS[a.status]);

export type StatusSetter = (actionId: string, status: Action["status"]) => void;

/** Comemora a etapa concluída: pontos ganhos e, se for o caso, o novo nível. */
export function celebrate(before: PlanData, after: PlanData, actionId: string) {
  const action = before.actions.find(a => a.id === actionId);
  if (!action) return;
  const a = planScore(before), b = planScore(after);
  const gained = b.points - a.points;
  if (gained > 0) toast.success(`+${gained} pontos · ${action.what.slice(0, 60)}`, { description: b.levelIndex > a.levelIndex ? `Novo nível: ${b.level}!` : b.nextLevel ? `Faltam ${b.nextLevel.missing} pontos para ${b.nextLevel.name}.` : "Plano cumprido!" });
  const newBadges = b.badges.filter(x => x.earned && !a.badges.find(y => y.id === x.id)?.earned);
  for (const badge of newBadges) toast(`Conquista desbloqueada: ${badge.label}`, { description: badge.hint, icon: <Trophy className="h-4 w-4 text-[#A8701A]" /> });
}

/* Placar: nível, pontos, sequência e conquistas -------------------------------------------- */

export function Scoreboard({ data, compact }: { data: PlanData; compact?: boolean }) {
  const score = planScore(data);
  if (!score.steps) return null;
  return (
    <section className="overflow-hidden rounded-[1.75rem] bg-[#2a2622] text-white">
      <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-center">
        <div className="flex items-center gap-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#E8B9A0] text-[#2a2622]">
            <Trophy className="h-7 w-7" />
            <span className="absolute -bottom-2 -right-2 rounded-full bg-white px-1.5 text-[11px] font-bold text-[#2a2622]">{score.levelIndex + 1}/{score.levels}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#E8B9A0]">Nível {score.levelIndex + 1}</p>
            <p className="font-serif text-2xl leading-tight">{score.level}</p>
            {score.nextLevel ? (
              <div className="mt-2">
                <div className="h-2 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full bg-[#8FD1AE] transition-all duration-700" style={{ width: `${Math.max(4, score.nextLevel.progress * 100)}%` }} /></div>
                <p className="mt-1 text-xs text-white/70">Faltam {score.nextLevel.missing} pontos para <strong className="text-white">{score.nextLevel.name}</strong></p>
              </div>
            ) : <p className="mt-1 text-xs text-[#8FD1AE]">Nível máximo alcançado</p>}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-white/[.07] p-3"><p className="font-serif text-3xl leading-none">{score.points}</p><p className="mt-1 text-[11px] text-white/70">pontos</p></div>
          <div className="rounded-2xl bg-white/[.07] p-3"><p className="flex items-center justify-center gap-1 font-serif text-3xl leading-none"><Flame className={`h-5 w-5 ${score.streak ? "text-[#F2C98A]" : "text-white/30"}`} />{score.streak}</p><p className="mt-1 text-[11px] text-white/70">semana{score.streak === 1 ? "" : "s"} seguida{score.streak === 1 ? "" : "s"}</p></div>
          <div className="rounded-2xl bg-white/[.07] p-3"><p className="font-serif text-3xl leading-none">{score.done}<span className="text-base text-white/50">/{score.steps}</span></p><p className="mt-1 text-[11px] text-white/70">etapas feitas</p></div>
        </div>
      </div>
      {!compact && (
        <div className="border-t border-white/10 bg-white/[.03] px-5 py-4 sm:px-6">
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-white/60">Conquistas · {score.badges.filter(b => b.earned).length} de {score.badges.length}</p>
          <ul className="flex flex-wrap gap-2">
            {score.badges.map(badge => (
              <li key={badge.id} title={badge.hint} className={`flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-xs font-semibold ${badge.earned ? "bg-[#F2C98A] text-[#2a2622]" : "bg-white/[.06] text-white/45"}`}>
                <span className={`flex h-6 w-6 items-center justify-center rounded-full ${badge.earned ? "bg-[#2a2622] text-[#F2C98A]" : "bg-white/10"}`}>{badge.earned ? <Award className="h-3.5 w-3.5" /> : <Lock className="h-3 w-3" />}</span>
                {badge.label}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="border-t border-white/10 px-5 py-2.5 text-[11px] text-white/55 sm:px-6">Cada etapa concluída vale 10 pontos (+5 se dentro do prazo). Projeto entregue: +20. Meta alcançada: +50.</p>
    </section>
  );
}

/* Missões: as próximas etapas com o botão de concluir --------------------------------------- */

export function Missions({ data, onStatus, readOnly, limit = 5, title = "Missões da vez", hint = "Atrasadas e travadas primeiro, depois o que vence antes" }: { data: PlanData; onStatus?: StatusSetter; readOnly?: boolean; limit?: number; title?: string; hint?: string }) {
  const today = todayIso();
  const projects = attackOrder(approvedProjects(data));
  const colorOf = (id: string) => PROJECT_COLORS[Math.max(0, projects.findIndex(p => p.id === id)) % PROJECT_COLORS.length];
  const rank = (a: Action) => (a.status === "bloqueada" ? 0 : isLate(a, today) ? 1 : a.status === "em_andamento" ? 2 : 3);
  const open = projects.flatMap(p => p.actions.map(a => ({ a, p }))).filter(x => x.a.status !== "concluida")
    .sort((x, y) => rank(x.a) - rank(y.a) || (x.a.end || x.a.start || "9999").localeCompare(y.a.end || y.a.start || "9999"));
  const list = open.slice(0, limit);
  const doneRecently = projects.flatMap(p => p.actions).filter(a => a.status === "concluida" && a.doneAt).sort((a, b) => b.doneAt.localeCompare(a.doneAt)).slice(0, 3);
  return (
    <section>
      <h2 className="flex flex-wrap items-baseline gap-x-3 px-1 font-serif text-2xl">{title} <span className="hidden font-sans text-sm text-[#776e68] sm:inline">{hint}</span></h2>
      {!list.length ? (
        <p className="mt-3 flex items-center gap-2 rounded-[1.5rem] bg-[#EAF4EE] p-5 font-semibold text-[#2F6B4F]"><Check className="h-5 w-5" /> Tudo feito por aqui. Nenhuma etapa pendente.</p>
      ) : (
        <ol className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map(({ a, p }, index) => {
            const status = statusOf(a, today);
            const reward = stepReward(a, today);
            return (
              <li key={a.id} className={`group flex flex-col rounded-[1.5rem] bg-white p-5 shadow-[0_0_0_1px_rgba(42,38,34,0.08)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-18px_rgba(42,38,34,.5)] ${index === 0 ? "ring-2 ring-[#A65E3F]" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: colorOf(p.id) }}><span className="h-2.5 w-2.5 rounded-full" style={{ background: colorOf(p.id) }} /><span className="line-clamp-1">{p.title}</span></span>
                  <span className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: status.bg, color: status.color }}>{status.label}</span>
                </div>
                <p className="mt-3 text-[17px] font-semibold leading-snug">{a.what}</p>
                <p className="mt-1 text-sm text-[#6b625c]">{[a.who, a.end && `até ${day(a.end)}`].filter(Boolean).join(" · ")}</p>
                <div className="mt-auto flex items-center gap-2 pt-4">
                  {onStatus && !readOnly ? (
                    <>
                      <button type="button" onClick={() => onStatus(a.id, "concluida")} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#2F6B4F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#245740] active:scale-[.98]"><Check className="h-4 w-4" /> Concluir <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px]">+{reward}</span></button>
                      {a.status === "nao_iniciada" && <button type="button" onClick={() => onStatus(a.id, "em_andamento")} className="rounded-full border border-[#2a2622]/12 px-3 py-2.5 text-xs font-semibold text-[#4a433e] hover:bg-[#f1e8e1]">Comecei</button>}
                    </>
                  ) : <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F6B4F]"><Sparkles className="h-3.5 w-3.5" /> vale +{reward} pontos</span>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {open.length > list.length && <p className="mt-2 px-1 text-xs text-[#776e68]">+{open.length - list.length} etapa(s) depois destas.</p>}
      {doneRecently.length > 0 && (
        <p className="mt-3 flex flex-wrap items-center gap-2 px-1 text-xs text-[#6b625c]"><span className="font-semibold text-[#2F6B4F]">Feitas recentemente:</span>
          {doneRecently.map(a => <span key={a.id} className="inline-flex items-center gap-1 rounded-full bg-[#EAF4EE] px-2.5 py-1 text-[#2F6B4F]"><Check className="h-3 w-3" />{a.what.slice(0, 40)}{a.what.length > 40 ? "…" : ""}{onStatus && !readOnly && <button type="button" aria-label="Desfazer" title="Desfazer" onClick={() => onStatus(a.id, "em_andamento")} className="ml-0.5 opacity-50 hover:opacity-100"><X className="h-3 w-3" /></button>}</span>)}
        </p>
      )}
    </section>
  );
}

/* Calendário ------------------------------------------------------------------------------- */

const WEEKDAYS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

export function downloadIcs(data: PlanData, planId: number | string, companyName?: string | null) {
  const blob = new Blob([planCalendarIcs(data, { planId, companyName })], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "plano-estrategico.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PlanCalendar({ data, onStatus, readOnly, planId, companyName }: { data: PlanData; onStatus?: StatusSetter; readOnly?: boolean; planId: number | string; companyName?: string | null }) {
  const today = todayIso();
  const items = useMemo(() => calendarItems(data, today), [data, today]);
  const projects = attackOrder(approvedProjects(data));
  const colorOf = (id: string) => PROJECT_COLORS[Math.max(0, projects.findIndex(p => p.id === id)) % PROJECT_COLORS.length];
  const firstMonth = (data.context.startDate || today).slice(0, 7);
  const lastMonth = (planEndDate(data.context) || today).slice(0, 7);
  const initial = today.slice(0, 7) < firstMonth ? firstMonth : today.slice(0, 7) > lastMonth ? lastMonth : today.slice(0, 7);
  const [month, setMonth] = useState(initial);
  const [picked, setPicked] = useState<string | null>(null);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  const cells = Array.from({ length: Math.ceil((offset + daysIn) / 7) * 7 }, (_, i) => { const d = i - offset + 1; return d >= 1 && d <= daysIn ? `${month}-${String(d).padStart(2, "0")}` : ""; });
  const shift = (delta: number) => { const d = new Date(Date.UTC(y, m - 1 + delta, 1)); setMonth(d.toISOString().slice(0, 7)); setPicked(null); };
  const raw = first.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  const label = raw.charAt(0).toUpperCase() + raw.slice(1);
  const selected = items.find(i => i.action.id === picked) ?? null;
  const inMonth = items.filter(i => i.date.startsWith(month));
  // Etapas que começam neste mês (com prazo em outro mês ou em outro dia) também aparecem no calendário, no dia do início.
  const startsAt = (it: (typeof items)[number]) => it.action.start && it.action.start !== it.date ? it.action.start : null;
  const startingInMonth = items.filter(i => startsAt(i)?.startsWith(month));
  const track = trpc.journey.track.useMutation();

  return (
    <section className="rounded-[1.75rem] bg-white p-5 shadow-[0_0_0_1px_rgba(42,38,34,0.08)] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => shift(-1)} aria-label="Mês anterior" className="rounded-full border border-[#2a2622]/12 p-2 hover:bg-[#f1e8e1]"><ChevronLeft className="h-4 w-4" /></button>
          <h2 className="min-w-[11rem] text-center font-serif text-2xl">{label}</h2>
          <button type="button" onClick={() => shift(1)} aria-label="Próximo mês" className="rounded-full border border-[#2a2622]/12 p-2 hover:bg-[#f1e8e1]"><ChevronRight className="h-4 w-4" /></button>
          {month !== today.slice(0, 7) && today.slice(0, 7) >= firstMonth && today.slice(0, 7) <= lastMonth && <button type="button" onClick={() => { setMonth(today.slice(0, 7)); setPicked(null); }} className="ml-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[#a65e3f] hover:bg-[#f8eee8]">Hoje</button>}
        </div>
        <button type="button" onClick={() => { downloadIcs(data, planId, companyName); if (typeof planId === "number") track.mutate({ event: "agenda_baixada", planId }); toast.success("Agenda baixada. Abra o arquivo para importar no Google, Outlook ou iPhone."); }}
          className="inline-flex items-center gap-2 rounded-full bg-[#2a2622] px-4 py-2.5 text-sm font-semibold text-white hover:bg-black"><Download className="h-4 w-4" /> Levar para minha agenda</button>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">{WEEKDAYS.map(w => <span key={w}>{w}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((date, i) => {
          if (!date) return <span key={i} className="min-h-[5.5rem] rounded-xl bg-[#faf8f5]/50" />;
          const list = [...items.filter(it => it.date === date).map(it => ({ ...it, isStart: false })), ...items.filter(it => startsAt(it) === date).map(it => ({ ...it, isStart: true }))];
          const isToday = date === today;
          const weekend = i % 7 >= 5;
          return (
            <div key={date} className={`min-h-[5.5rem] rounded-xl p-1.5 ${isToday ? "bg-[#f8eee8] ring-2 ring-[#A65E3F]" : weekend ? "bg-[#faf8f5]" : "bg-[#faf8f5]/70"}`}>
              <span className={`block text-right text-[11px] font-semibold ${isToday ? "text-[#A65E3F]" : "text-[#9b8f87]"}`}>{Number(date.slice(8))}</span>
              <div className="mt-0.5 space-y-1">
                {list.slice(0, 3).map(it => {
                  const done = it.action.status === "concluida";
                  const color = colorOf(it.project.id);
                  return (
                    <button key={`${it.action.id}-${it.isStart ? "inicio" : "prazo"}`} type="button" onClick={() => setPicked(picked === it.action.id ? null : it.action.id)} title={it.action.what}
                      className={`flex w-full items-center gap-1 truncate rounded-md px-1.5 py-1 text-left text-[10px] font-semibold leading-tight transition ${picked === it.action.id ? "ring-2 ring-[#2a2622]" : ""}`}
                      style={{ background: done ? "#EAF4EE" : it.late ? "#FBEDEB" : `${color}22`, color: done ? "#2F6B4F" : it.late ? "#B3443A" : "#2a2622", borderLeft: `3px solid ${done ? "#2F6B4F" : it.late ? "#B3443A" : color}` }}>
                      {done && <Check className="h-3 w-3 shrink-0" />}<span className="truncate">{it.isStart ? "Início: " : ""}{it.action.what}</span>
                    </button>
                  );
                })}
                {list.length > 3 && <span className="block px-1 text-[10px] font-semibold text-[#776e68]">+{list.length - 3}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {selected ? (
        <div className="mt-4 grid gap-4 rounded-[1.25rem] bg-[#faf8f5] p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" style={{ borderLeft: `5px solid ${colorOf(selected.project.id)}` }}>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: colorOf(selected.project.id) }}>{selected.project.title}</p>
            <p className="mt-1 font-semibold leading-snug">{selected.action.what}</p>
            <p className="mt-1 text-sm text-[#6b625c]">{[selected.action.who, selected.action.start && selected.action.end && selected.action.start !== selected.action.end ? `${day(selected.action.start)} a ${day(selected.action.end)}` : `prazo ${day(selected.date)}`, statusOf(selected.action, today).label].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onStatus && !readOnly && selected.action.status !== "concluida" && <button type="button" onClick={() => onStatus(selected.action.id, "concluida")} className="inline-flex items-center gap-1.5 rounded-full bg-[#2F6B4F] px-4 py-2 text-sm font-semibold text-white"><Check className="h-4 w-4" /> Concluir +{stepReward(selected.action, today)}</button>}
            {selected.action.status !== "concluida" && googleCalendarLink(selected.action, selected.project.title) && <a href={googleCalendarLink(selected.action, selected.project.title)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2622]/12 bg-white px-4 py-2 text-sm font-semibold text-[#2a2622]"><CalendarPlus className="h-4 w-4" /> Google Agenda</a>}
          </div>
        </div>
      ) : (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6b625c]">
          <span>{inMonth.length || startingInMonth.length ? `${[inMonth.length ? `${inMonth.length} prazo(s)` : "", startingInMonth.length ? `${startingInMonth.length} início(s)` : ""].filter(Boolean).join(" e ")} neste mês. Toque numa etapa para ${onStatus && !readOnly ? "ver e concluir" : "ver os detalhes"}.` : "Nenhuma etapa começa ou vence neste mês."}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#2F6B4F]" /> concluída</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#B3443A]" /> atrasada</span>
        </p>
      )}
      <p className="mt-2 text-[11px] text-[#9b8f87]">“Levar para minha agenda” baixa um arquivo com os prazos e um lembrete na véspera. Se as datas mudarem, baixe de novo.</p>
    </section>
  );
}

/* Cronograma da área de trabalho ------------------------------------------------------------ */

export function RoadmapTab({ data, update, readOnly, planId, companyName }: TabProps & { planId: number; companyName?: string | null }) {
  const [view, setView] = useState<"calendario" | "linha">("calendario");
  const onStatus: StatusSetter = (actionId, status) => { if (status === "concluida") celebrate(data, setActionStatus(data, actionId, status), actionId); update(d => setActionStatus(d, actionId, status)); };
  const hasSteps = approvedProjects(data).some(p => p.actions.length);
  return (
    <div className="space-y-5">
      <Section guide="roadmap" description="Os prazos de cada etapa no calendário, com pontos a cada etapa concluída. O cliente vê o mesmo placar e pode marcar as etapas dele no painel."
        actions={<div className="flex rounded-full bg-[#f1e8e1] p-1 text-sm">{(["calendario", "linha"] as const).map(v => <button key={v} type="button" onClick={() => setView(v)} className={`rounded-full px-4 py-1.5 font-semibold ${view === v ? "bg-white shadow-sm" : "text-[#6b625c]"}`}>{v === "calendario" ? "Calendário" : "Linha do tempo"}</button>)}</div>}>
        {!hasSteps ? <Empty>Aprove projetos e defina as datas das etapas no plano de ação para montar o cronograma.</Empty> : <Scoreboard data={data} />}
      </Section>
      {hasSteps && <Missions data={data} onStatus={onStatus} readOnly={readOnly} limit={3} title="Próximas missões" />}
      {hasSteps && (view === "calendario" ? <PlanCalendar data={data} onStatus={onStatus} readOnly={readOnly} planId={planId} companyName={companyName} /> : <GoalsRoadmap data={data} title="Linha do tempo das metas" />)}
    </div>
  );
}

/* Plano de ação: tabela interativa ----------------------------------------------------------- */

type Filter = "todas" | "atrasada" | Action["status"];

export function ActionPlanTab({ data, update, readOnly, period }: TabProps) {
  const today = todayIso();
  const planEnd = planEndDate(data.context);
  const projects = attackOrder(approvedProjects(data));
  const colorOf = (id: string) => PROJECT_COLORS[Math.max(0, projects.findIndex(p => p.id === id)) % PROJECT_COLORS.length];
  const [filter, setFilter] = useState<Filter>("todas");
  const [project, setProject] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [library, setLibrary] = useState<string | null>(null);
  const all = projects.flatMap(p => p.actions);
  const count = (f: Filter) => all.filter(a => f === "todas" || (f === "atrasada" ? isLate(a, today) : a.status === f)).length;
  const matches = (a: Action) => (filter === "todas" || (filter === "atrasada" ? isLate(a, today) : a.status === filter)) && (!query || a.what.toLowerCase().includes(query.toLowerCase()) || a.who.toLowerCase().includes(query.toLowerCase()));
  const missing = all.filter(a => !a.who || !a.start || !a.end).length;
  const total = all.reduce((s, a) => s + a.howMuch, 0);
  const addAction = (initiative: Initiative) => { const id = newId(); update(d => ({ ...d, actions: [...d.actions, { id, initiativeId: initiative.id, what: "Nova etapa", why: "", where: "", who: "", start: "", end: "", how: "", howMuch: 0, resources: "", status: "nao_iniciada", hours: 0, doneAt: "" }] })); setOpen(id); };
  const addFromLibrary = (initiative: Initiative, item: LibraryAction) => {
    update(d => ({ ...d, actions: [...d.actions, { id: newId(), initiativeId: initiative.id, what: item.title, why: `Indicadores: ${item.kpis}`, where: CHANNEL_LABELS[item.channel], who: "", start: "", end: "", how: item.tip, howMuch: 0, resources: initiative.execution === "interna" ? "" : executionLabel(initiative), status: "nao_iniciada", hours: 0, doneAt: "" }] }));
    toast.success(`Etapa incluída: ${item.title}`);
  };
  const setStatus = (id: string, status: Action["status"]) => { if (status === "concluida") celebrate(data, setActionStatus(data, id, status), id); update(d => setActionStatus(d, id, status)); };
  const filters: Filter[] = ["todas", "nao_iniciada", "em_andamento", "concluida", "bloqueada", "atrasada"];

  return (
    <div className="space-y-5">
      <Section guide="acao" description="Clique numa etapa para ver e editar o quê, por quê, onde, quem, quando, como e quanto.">
        {!projects.length ? <Empty>Aprove projetos em Projetos prioritários para montar o plano de ação.</Empty> : (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-2xl bg-[#2a2622] p-4 text-white"><p className="text-[11px] font-bold uppercase tracking-[0.12em] text-white/60">Etapas</p><p className="mt-1 font-serif text-3xl leading-none">{count("concluida")}<span className="text-lg text-white/50"> de {all.length} feitas</span></p><div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full bg-[#8FD1AE]" style={{ width: `${all.length ? (count("concluida") / all.length) * 100 : 0}%` }} /></div></div>
              <div className="rounded-2xl bg-[#faf8f5] p-4"><p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Investimento previsto</p><p className="mt-1 font-serif text-3xl leading-none">{formatBRL(total)}</p></div>
              <div className={`rounded-2xl p-4 ${missing || count("atrasada") ? "bg-amber-50" : "bg-[#EAF4EE]"}`}><p className={`text-[11px] font-bold uppercase tracking-[0.12em] ${missing || count("atrasada") ? "text-amber-900" : "text-[#2F6B4F]"}`}>Atenção</p><p className="mt-1 text-sm leading-6">{missing ? <><strong>{missing}</strong> sem responsável ou data</> : "Todas com responsável e datas"}{count("atrasada") ? <><br /><strong>{count("atrasada")}</strong> atrasada(s)</> : null}</p></div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar por situação">
                {filters.map(f => { const n = count(f); if (f !== "todas" && !n) return null; const st = f === "todas" ? null : f === "atrasada" ? LATE : STEP_STATUS[f]; return (
                  <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${filter === f ? "bg-[#2a2622] text-white" : "bg-[#f3efeb] text-[#4a433e] hover:bg-[#eadfd6]"}`}>
                    {st && <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: st.color }} />}{f === "todas" ? "Todas" : st!.label} · {n}
                  </button>
                ); })}
              </div>
              <div className="ml-auto flex flex-wrap gap-2">
                <select value={project} onChange={e => setProject(e.target.value)} aria-label="Projeto" className="rounded-full border border-[#2a2622]/12 bg-white px-3 py-1.5 text-xs font-semibold"><option value="">Todos os projetos</option>{projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
                <label className="flex items-center gap-1.5 rounded-full border border-[#2a2622]/12 bg-white px-3 py-1.5 text-xs"><Search className="h-3.5 w-3.5 text-[#776e68]" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar etapa ou pessoa" aria-label="Buscar" className="w-36 bg-transparent outline-none" /></label>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[1.25rem] border border-[#2a2622]/10">
              <table className="w-full min-w-[880px] border-collapse text-sm">
                <thead><tr className="bg-[#faf8f5] text-left text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]"><th className="w-36 px-3 py-2.5">Situação</th><th className="px-3 py-2.5">Etapa</th><th className="w-36 px-3 py-2.5">Quem</th><th className="w-[15.5rem] px-3 py-2.5">Quando</th><th className="w-28 px-3 py-2.5 text-right">Quanto</th><th className="w-10" /></tr></thead>
                {projects.filter(p => !project || p.id === project).map(p => {
                  const rows = p.actions.filter(matches);
                  if (!rows.length && (filter !== "todas" || query)) return null;
                  const done = p.actions.filter(a => a.status === "concluida").length;
                  return (
                    <tbody key={p.id}>
                      <tr className="border-t border-[#2a2622]/10" style={{ background: `${colorOf(p.id)}10` }}>
                        <td colSpan={6} className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="h-3 w-3 rounded-full" style={{ background: colorOf(p.id) }} />
                            <span className="font-semibold">{p.title}</span>
                            <span className="text-xs text-[#6b625c]">{p.objectiveTitle && `Meta: ${p.objectiveTitle}`}{p.initiative.execution !== "interna" ? ` · ${executionLabel(p.initiative)}` : ""}</span>
                            <span className="ml-auto flex items-center gap-2 text-xs text-[#6b625c]"><span className="h-1.5 w-20 overflow-hidden rounded-full bg-white"><span className="block h-full rounded-full" style={{ width: `${p.actions.length ? (done / p.actions.length) * 100 : 0}%`, background: colorOf(p.id) }} /></span>{done}/{p.actions.length}</span>
                            {!readOnly && <button type="button" onClick={() => setLibrary(p.id)} aria-haspopup="dialog" className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm ${library === p.id ? "bg-[#2a2622] text-white" : "bg-white text-[#a65e3f]"}`}><BookOpen className="h-3 w-3" /> Cardápio</button>}
                            {!readOnly && <button type="button" onClick={() => addAction(p.initiative)} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#a65e3f] shadow-sm"><Plus className="h-3 w-3" /> Etapa</button>}
                          </div>
                        </td>
                      </tr>

                      {rows.map(a => <ActionTableRow key={a.id} action={a} color={colorOf(p.id)} today={today} planEnd={planEnd} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} onStatus={setStatus} update={update} readOnly={readOnly} />)}
                    </tbody>
                  );
                })}
              </table>
            </div>
          </div>
        )}
      </Section>
      {library && !readOnly && (() => {
        const project = projects.find(p => p.id === library);
        return project ? <LibraryPanel objectiveTitle={project.objectiveTitle ?? ""} existing={project.actions.map(a => a.what)} onAdd={item => addFromLibrary(project.initiative, item)} onClose={() => setLibrary(null)} /> : null;
      })()}
      {(period === undefined || tierAllows(period, "riscos")) && <RiskMatrix data={data} update={update} readOnly={readOnly} />}
    </div>
  );
}

function ActionTableRow({ action, color, today, planEnd, open, onToggle, onStatus, update, readOnly }: { action: Action; color: string; today: string; planEnd: string; open: boolean; onToggle: () => void; onStatus: StatusSetter; update: TabProps["update"]; readOnly?: boolean }) {
  const set = (patch: Partial<Action>) => update(patchItem("actions", action.id, patch));
  const st = statusOf(action, today);
  const beyond = Boolean(planEnd && ((action.end && action.end > planEnd) || (action.start && action.start > planEnd)));
  const cellInput = "w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-sm outline-none hover:border-[#2a2622]/12 focus:border-[#a65e3f] focus:bg-white";
  return (
    <>
      <tr className={`border-t border-[#2a2622]/8 transition hover:bg-[#faf8f5] ${action.status === "concluida" ? "text-[#776e68]" : ""}`}>
        <td className="px-3 py-1.5">
          <label className="relative inline-flex items-center">
            <span className="sr-only">Situação</span>
            <select value={action.status} disabled={readOnly} onChange={e => onStatus(action.id, e.target.value as Action["status"])} className="appearance-none rounded-full py-1 pl-3 pr-7 text-xs font-semibold outline-none" style={{ background: st.bg, color: st.color }}>
              {Object.entries(STEP_STATUS).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3" style={{ color: st.color }} />
          </label>
          {isLate(action, today) && action.status !== "bloqueada" && <span className="ml-1 text-[10px] font-bold uppercase text-[#B3443A]">atrasada</span>}
        </td>
        <td className="px-1 py-1.5">
          <div className="flex items-center gap-2">
            <span className="h-6 w-1 shrink-0 rounded-full" style={{ background: color }} />
            <button type="button" onClick={onToggle} className={`px-2 py-1 text-left font-medium leading-snug hover:text-[#a65e3f] ${action.status === "concluida" ? "line-through decoration-[#2F6B4F]/50" : ""}`}>{action.what}</button>
          </div>
        </td>
        <td className={`px-1 py-1.5 ${!action.who ? "bg-amber-50/70" : ""}`}>{readOnly ? <span className="px-2">{action.who || "—"}</span> : <input value={action.who} onChange={e => set({ who: e.target.value })} placeholder="Quem?" aria-label="Responsável" className={cellInput} />}</td>
        <td className={`px-1 py-1.5 ${!action.start || !action.end || beyond ? "bg-amber-50/70" : ""}`}>
          {readOnly ? <span className="px-2">{action.start ? `${day(action.start)} → ${day(action.end || action.start)}` : "—"}</span> : (
            <div className="flex items-center gap-1">
              <input type="date" value={action.start} onChange={e => set({ start: e.target.value })} aria-label="Início" className={`${cellInput} px-1 text-xs`} />
              <span className="text-[#9b8f87]">→</span>
              <input type="date" value={action.end} onChange={e => set({ end: e.target.value })} aria-label="Fim" className={`${cellInput} px-1 text-xs`} />
            </div>
          )}
        </td>
        <td className="px-3 py-1.5 text-right tabular-nums">{action.howMuch ? formatBRL(action.howMuch) : <span className="text-[#9b8f87]">—</span>}</td>
        <td className="px-1"><button type="button" onClick={onToggle} aria-expanded={open} aria-label={open ? "Fechar detalhes" : "Ver detalhes"} className="rounded-full p-1.5 text-[#6b625c] hover:bg-[#f1e8e1]"><ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} /></button></td>
      </tr>
      {open && (
        <tr className="bg-[#faf8f5]/70">
          <td colSpan={6} className="px-4 pb-4 pt-2">
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_14rem]">
              <label className="block md:col-span-3"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">O quê</span><TitleField value={action.what} onChange={what => set({ what })} readOnly={readOnly} className="font-semibold" /></label>
              <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Por quê</span><AreaField value={action.why} onChange={why => set({ why })} readOnly={readOnly} rows={2} /></label>
              <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Como</span><AreaField value={action.how} onChange={how => set({ how })} readOnly={readOnly} rows={2} placeholder="Passos, método" /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="col-span-2 block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Onde</span><TextField value={action.where} onChange={where => set({ where })} placeholder="Área, canal" readOnly={readOnly} /></label>
                <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Quanto (R$)</span><NumberField value={action.howMuch} min={0} onChange={howMuch => set({ howMuch })} readOnly={readOnly} /></label>
                <label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Horas/mês</span><NumberField value={action.hours} min={0} onChange={hours => set({ hours: Math.max(0, Math.round(hours)) })} readOnly={readOnly} /></label>
              </div>
              <label className="block md:col-span-2"><span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]">Recursos</span><TextField value={action.resources} onChange={resources => set({ resources })} readOnly={readOnly} /></label>
              <div className="flex items-end justify-end"><DeleteButton readOnly={readOnly} label="Excluir etapa" onClick={() => update(removeItem("actions", action.id))} /></div>
            </div>
            {beyond && <p className="mt-2 text-xs font-semibold text-amber-900">Esta etapa vai além do fim do plano ({planEnd.split("-").reverse().join("/")}). Encurte as datas ou contrate um prazo maior.</p>}
          </td>
        </tr>
      )}
    </>
  );
}

/* Riscos: matriz probabilidade × impacto --------------------------------------------------- */

const RISK_CELL = (p: number, i: number) => { const v = p * i; return v >= 6 ? { bg: "#F6D9D5", color: "#B3443A", label: "Alto" } : v >= 3 ? { bg: "#FBEBD0", color: "#A8701A", label: "Médio" } : { bg: "#E3F1E8", color: "#2F6B4F", label: "Baixo" }; };

export function RiskMatrix({ data, update, readOnly }: TabProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const risks = [...data.risks].sort((a, b) => riskLevel(b).value - riskLevel(a).value);
  const number = new Map(risks.map((r, i) => [r.id, i + 1]));
  const selected = risks.find(r => r.id === picked) ?? null;
  const approved = rankInitiatives(data.initiatives.filter(i => i.status === "aprovada"));
  const high = risks.filter(r => riskLevel(r).level === "alto");
  const unprotected = high.filter(r => !r.mitigation.trim() || !r.owner.trim()).length;
  const add = () => { const id = newId(); update(d => ({ ...d, risks: [...d.risks, { id, initiativeId: "", text: "Novo risco", probability: 2, impact: 2, mitigation: "", owner: "" }] })); setPicked(id); };
  return (
    <Section guide="riscos" description="Clique num quadrado para mover o risco selecionado. Riscos no vermelho precisam de prevenção e responsável." actions={!readOnly && <AddButton onClick={add}>Risco</AddButton>}>
      {!risks.length ? <Empty>Registre o que pode atrapalhar os projetos (capacidade, dinheiro, dependências, mercado).</Empty> : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div>
            <div className={`mb-3 flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold ${unprotected ? "bg-[#FBEDEB] text-[#B3443A]" : "bg-[#EAF4EE] text-[#2F6B4F]"}`}>
              {unprotected ? <AlertTriangle className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
              {unprotected ? `${unprotected} risco(s) alto(s) sem prevenção ou responsável` : high.length ? "Riscos altos com prevenção e responsável" : "Nenhum risco alto"}
            </div>
            <div className="grid grid-cols-[1.5rem_repeat(3,minmax(0,1fr))] gap-1.5">
              {[3, 2, 1].map(p => (
                <div key={p} className="contents">
                  <span className="flex items-center justify-center text-[10px] font-bold uppercase text-[#776e68]">{["", "baixa", "média", "alta"][p][0].toUpperCase()}</span>
                  {[1, 2, 3].map(i => {
                    const cell = RISK_CELL(p, i);
                    const here = risks.filter(r => r.probability === p && r.impact === i);
                    const canMove = !!selected && !readOnly;
                    return (
                      <div key={i} role={canMove ? "button" : undefined} tabIndex={canMove ? 0 : undefined} onClick={() => canMove && update(patchItem("risks", selected!.id, { probability: p, impact: i }))}
                        onKeyDown={e => { if (canMove && e.key === "Enter") update(patchItem("risks", selected!.id, { probability: p, impact: i })); }}
                        className={`flex min-h-[5rem] flex-wrap content-center items-center justify-center gap-1.5 rounded-xl p-2 transition ${canMove ? "cursor-pointer hover:ring-2 hover:ring-[#2a2622]/30" : ""}`} style={{ background: cell.bg }} title={`Probabilidade ${p} · impacto ${i} = ${p * i}`}>
                        {here.map(r => (
                          <button key={r.id} type="button" onClick={e => { e.stopPropagation(); setPicked(picked === r.id ? null : r.id); }} title={r.text}
                            className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white shadow transition ${picked === r.id ? "scale-110 ring-[3px] ring-[#2a2622] ring-offset-2" : ""}`} style={{ background: cell.color }}>{number.get(r.id)}</button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))}
              <span />
              {["baixo", "médio", "alto"].map(l => <span key={l} className="text-center text-[10px] font-bold uppercase tracking-wide text-[#776e68]">{l}</span>)}
            </div>
            <div className="ml-6 mt-1 flex justify-between text-[10px] font-bold uppercase tracking-[0.12em] text-[#776e68]"><span>↑ Chance de acontecer</span><span>Impacto →</span></div>
          </div>
          <div className="space-y-2">
            {selected && (
              <div className="space-y-2.5 rounded-[1.25rem] border-2 p-4" style={{ borderColor: RISK_CELL(selected.probability, selected.impact).color }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ background: RISK_CELL(selected.probability, selected.impact).bg, color: RISK_CELL(selected.probability, selected.impact).color }}>Risco {number.get(selected.id)} · {RISK_CELL(selected.probability, selected.impact).label}</span>
                  <span className="flex items-center gap-1"><DeleteButton readOnly={readOnly} onClick={() => { update(removeItem("risks", selected.id)); setPicked(null); }} /><button type="button" aria-label="Fechar" onClick={() => setPicked(null)} className="rounded-full p-1.5 hover:bg-[#f1e8e1]"><X className="h-4 w-4" /></button></span>
                </div>
                <TitleField value={selected.text} onChange={text => update(patchItem("risks", selected.id, { text }))} readOnly={readOnly} className="font-semibold" />
                <AreaField value={selected.mitigation} onChange={mitigation => update(patchItem("risks", selected.id, { mitigation }))} readOnly={readOnly} rows={2} placeholder="Como prevenir ou reduzir" />
                <div className="grid grid-cols-2 gap-2">
                  <TextField value={selected.owner} onChange={owner => update(patchItem("risks", selected.id, { owner }))} placeholder="Responsável" readOnly={readOnly} />
                  <SelectField value={selected.initiativeId} onChange={initiativeId => update(patchItem("risks", selected.id, { initiativeId }))} options={[{ value: "", label: "Plano geral" }, ...approved.map(i => ({ value: i.id, label: i.title }))]} readOnly={readOnly} />
                </div>
              </div>
            )}
            <ol className="space-y-1.5">
              {risks.map(r => { const cell = RISK_CELL(r.probability, r.impact); return (
                <li key={r.id}><button type="button" onClick={() => setPicked(picked === r.id ? null : r.id)} className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${picked === r.id ? "bg-[#2a2622] text-white" : "hover:bg-[#faf8f5]"}`}>
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: cell.color }}>{number.get(r.id)}</span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold leading-snug">{r.text}</span><span className={`mt-0.5 block text-xs ${picked === r.id ? "text-white/70" : "text-[#6b625c]"}`}>{r.mitigation ? `Prevenção: ${r.mitigation}` : <span className="text-[#B3443A]">sem prevenção definida</span>}{r.owner ? ` · ${r.owner}` : ""}</span></span>
                </button></li>
              ); })}
            </ol>
          </div>
        </div>
      )}
    </Section>
  );
}



/**
 * Cardápio de oportunidades (janela): três ações recomendadas para o tipo de meta, em destaque,
 * e as demais numa lista curta. Incluir cria a etapa no plano com indicador e dica.
 */
function LibraryPanel({ objectiveTitle, existing, onAdd, onClose }: { objectiveTitle: string; existing: string[]; onAdd: (item: LibraryAction) => void; onClose: () => void }) {
  const [goalId, setGoalId] = useState(() => guessLibraryGoal(objectiveTitle));
  const [products, setProducts] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const added = new Set(existing.map(t => t.trim().toLowerCase()));
  const view = libraryView(goalId, products);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const AddButton = ({ item, full }: { item: LibraryAction; full?: boolean }) => {
    const done = added.has(item.title.toLowerCase());
    return full
      ? <button type="button" disabled={done} onClick={() => onAdd(item)} className={`mt-auto inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold ${done ? "bg-[#EAF4EE] text-[#2F6B4F]" : "bg-[#a65e3f] text-white hover:bg-[#86472f]"}`}>{done ? <><Check className="h-4 w-4" /> No plano</> : <><Plus className="h-4 w-4" /> Adicionar ao plano</>}</button>
      : <button type="button" disabled={done} onClick={() => onAdd(item)} aria-label={done ? `${item.title} já está no plano` : `Adicionar ${item.title}`} className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${done ? "bg-[#EAF4EE] text-[#2F6B4F]" : "text-[#a65e3f] hover:bg-[#f8eee8]"}`}>{done ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-4 w-4" />}</button>;
  };
  const channelTag = (item: LibraryAction) => <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${item.channel === "online" ? "bg-[#eef2f6] text-[#4f6a86]" : item.channel === "offline" ? "bg-[#f8eee8] text-[#86472f]" : "bg-[#EAF4EE] text-[#2F6B4F]"}`}>{CHANNEL_LABELS[item.channel]}</span>;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#2a2622]/40 p-4 sm:p-10" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Cardápio de oportunidades" className="w-full max-w-5xl rounded-[1.75rem] bg-[#faf8f5] p-6 shadow-2xl sm:p-9">
        <div className="flex items-start justify-between gap-3">
          <label className="text-xs font-bold uppercase tracking-[0.16em] text-[#a65e3f]">Cardápio ·{" "}
            <select value={goalId} onChange={event => { setGoalId(event.target.value); setOpenId(null); }} aria-label="Tipo de meta" className="cursor-pointer bg-transparent font-bold uppercase tracking-[0.16em] text-[#a65e3f] outline-none">
              {ACTION_LIBRARY.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </label>
          <button type="button" onClick={onClose} aria-label="Fechar cardápio" className="rounded-full p-1.5 text-[#776e68] hover:bg-[#f3efeb]"><X className="h-5 w-5" /></button>
        </div>
        <h2 className="mt-2 font-serif text-3xl">Recomendadas para esta meta</h2>
        <p className="mt-1 text-sm text-[#776e68]">{objectiveTitle || view.goal.question} · comece por estas</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {view.recommended.map(item => (
            <div key={item.id} className="flex flex-col gap-3 rounded-2xl border border-[#2a2622]/10 bg-white p-5">
              <span className="self-start">{channelTag(item)}</span>
              <p className="font-serif text-xl leading-snug">{item.title}</p>
              <p className="text-sm leading-6 text-[#6b625c]">{item.benefit}</p>
              <p className="border-t border-[#2a2622]/10 pt-3 text-xs leading-5"><strong>Medir:</strong> {item.kpis}</p>
              <AddButton item={item} full />
            </div>
          ))}
        </div>
        {view.others.length > 0 && (
          <>
            <p className="mt-7 text-sm font-semibold">Outras ações <span className="font-normal text-[#776e68]">({view.others.length})</span></p>
            <ul className="mt-1 gap-x-8 md:columns-2">
              {view.others.map(item => {
                const isOpen = openId === item.id;
                return (
                  <li key={item.id} className="break-inside-avoid border-b border-[#2a2622]/10">
                    <div className="flex items-center gap-2 py-2.5">
                      <button type="button" onClick={() => setOpenId(isOpen ? null : item.id)} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm">
                        <span className="truncate">{item.title}</span>{channelTag(item)}
                      </button>
                      <AddButton item={item} />
                    </div>
                    {isOpen && <p className="pb-3 text-xs leading-5 text-[#6b625c]">{item.benefit} <strong className="text-[#2a2622]">Medir:</strong> {item.kpis}.</p>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {(view.hiddenProducts > 0 || products) && <button type="button" onClick={() => setProducts(!products)} className="mt-5 text-xs font-semibold text-[#86472f] underline underline-offset-4">{products ? "Esconder ações para quem vende produtos" : `Mostrar ações para quem vende produtos (${view.hiddenProducts})`}</button>}
      </div>
    </div>
  );
}
