import type React from "react";
import { ORIGIN_LABELS, TOOL_GUIDE, type GuideKey, type Origin, type PlanData, type PlanPeriod } from "@shared/planning";
import { Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

export type Updater = (fn: (data: PlanData) => PlanData) => void;
/** period: prazo contratado (null = ainda não contratado; undefined = sem restrição). */
export type TabProps = { data: PlanData; update: Updater; readOnly?: boolean; period?: PlanPeriod | null };

export const ink = { text: "#2a2622", muted: "#776e68", accent: "#a65e3f", soft: "#f1e8e1", page: "#faf8f5" };

/** guide: usa o glossário — selo do método, nome simples e a pergunta que a ferramenta responde. */
export function Section({ eyebrow, title, description, actions, children, guide }: { eyebrow?: string; title?: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; guide?: GuideKey }) {
  const info = guide ? TOOL_GUIDE[guide] : null;
  eyebrow = eyebrow ?? info?.technical;
  title = title ?? info?.name ?? "";
  return (
    <section className="rounded-[1.75rem] border border-[#2a2622]/10 bg-white p-5 sm:p-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="max-w-3xl">
          {eyebrow && <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#a65e3f]">{eyebrow}</p>}
          <h2 className="mt-1 font-serif text-2xl tracking-[-0.02em] sm:text-3xl">{title}</h2>
          {info && <p className="mt-2 text-sm font-semibold leading-6 text-[#4a433e]">{info.question}</p>}
          {description && <div className="mt-2 text-sm leading-6 text-[#776e68]">{description}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-[#2a2622]/15 bg-[#faf8f5] p-6 text-center text-sm leading-6 text-[#776e68]">{children}</div>;
}

export function OriginBadge({ origin }: { origin: Origin }) {
  return (
    <span title={origin.label ?? ORIGIN_LABELS[origin.kind]} className="inline-flex max-w-full items-center whitespace-normal break-words rounded-xl bg-[#f1e8e1] px-2 py-0.5 text-[10px] font-semibold uppercase leading-4 tracking-wide text-[#86472f]">
      {/* Iniciativa vinda do mapa: mostra a origem real (ex.: "Diagnóstico 360º · Não efetivado: Vendas") */}
      {origin.kind === "oportunidade" && origin.label?.includes(" · ") ? origin.label : <>{ORIGIN_LABELS[origin.kind]}{origin.label && origin.kind !== "manual" ? ` · ${origin.label}` : ""}</>}
    </span>
  );
}

const fieldClass = "w-full rounded-xl border border-[#2a2622]/12 bg-white px-3 py-2 text-sm text-[#2a2622] outline-none transition focus:border-[#a65e3f] focus:ring-2 focus:ring-[#a65e3f]/15 disabled:bg-[#faf8f5] disabled:text-[#6b625c]";

export function TextField({ value, onChange, placeholder, readOnly, className = "", type = "text" }: { value: string | number; onChange: (value: string) => void; placeholder?: string; readOnly?: boolean; className?: string; type?: string }) {
  return <input type={type} value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} disabled={readOnly} className={`${fieldClass} ${className}`} />;
}

export function NumberField({ value, onChange, readOnly, className = "", step = "any", min }: { value: number; onChange: (value: number) => void; readOnly?: boolean; className?: string; step?: string; min?: number }) {
  return <input type="number" inputMode="decimal" step={step} min={min} value={Number.isFinite(value) ? value : 0} onChange={event => onChange(event.target.value === "" ? 0 : Number(event.target.value))} disabled={readOnly} className={`${fieldClass} ${className}`} />;
}

/** Texto longo: cresce com o conteúdo (nada fica escondido atrás da barra de rolagem). */
export function AreaField({ value, onChange, placeholder, readOnly, rows = 3 }: { value: string; onChange: (value: string) => void; placeholder?: string; readOnly?: boolean; rows?: number }) {
  return <textarea value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} disabled={readOnly} rows={rows} style={{ fieldSizing: "content", minHeight: `${rows * 1.5 + 1}rem` } as React.CSSProperties} className={`${fieldClass} resize-y leading-6`} />;
}

/** Título de uma linha que quebra em várias quando é longo, em vez de cortar o texto. */
export function TitleField({ value, onChange, placeholder, readOnly, className = "" }: { value: string; onChange: (value: string) => void; placeholder?: string; readOnly?: boolean; className?: string }) {
  return <textarea value={value} rows={1} onChange={event => onChange(event.target.value.replace(/\n/g, " "))} onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} placeholder={placeholder} disabled={readOnly} style={{ fieldSizing: "content" } as React.CSSProperties} className={`${fieldClass} resize-none leading-6 ${className}`} />;
}

export function SelectField<T extends string>({ value, onChange, options, readOnly, className = "" }: { value: T; onChange: (value: T) => void; options: ReadonlyArray<{ value: T; label: string }>; readOnly?: boolean; className?: string }) {
  return (
    <select value={value} title={options.find(option => option.value === value)?.label} onChange={event => onChange(event.target.value as T)} disabled={readOnly} className={`${fieldClass} ${className}`}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  );
}

/** Seletor de nota 1–N com botões (mais rápido que um select durante a sessão). */
export function ScorePicker({ value, onChange, max = 5, readOnly, labels }: { value: number; onChange: (value: number) => void; max?: number; readOnly?: boolean; labels?: string[] }) {
  return (
    <div className="inline-flex rounded-full border border-[#2a2622]/12 bg-white p-0.5" role="radiogroup">
      {Array.from({ length: max }, (_, index) => index + 1).map(score => (
        <button key={score} type="button" role="radio" aria-checked={value === score} title={labels?.[score - 1]} disabled={readOnly} onClick={() => onChange(score)}
          className={`h-7 w-7 rounded-full text-xs font-semibold transition ${value === score ? "bg-[#a65e3f] text-white" : "text-[#6b625c] hover:bg-[#f1e8e1]"} disabled:cursor-default`}>
          {score}
        </button>
      ))}
    </div>
  );
}

export function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#776e68]" title={hint}>{children}</span>;
}

export function AddButton({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="inline-flex items-center gap-1.5 rounded-full border border-[#a65e3f]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#a65e3f] transition hover:bg-[#f1e8e1] disabled:opacity-50">
      <Plus className="h-3.5 w-3.5" /> {children}
    </button>
  );
}

export function PrimaryButton({ onClick, children, disabled, type = "button" }: { onClick?: () => void; children: ReactNode; disabled?: boolean; type?: "button" | "submit" }) {
  return <button type={type} onClick={onClick} disabled={disabled} className="inline-flex items-center gap-2 rounded-full bg-[#a65e3f] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#86472f] disabled:opacity-50">{children}</button>;
}

export function GhostButton({ onClick, children, disabled, title }: { onClick: () => void; children: ReactNode; disabled?: boolean; title?: string }) {
  return <button type="button" title={title} onClick={onClick} disabled={disabled} className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2622]/12 bg-white px-3 py-1.5 text-xs font-semibold text-[#6b625c] transition hover:bg-[#f1e8e1] disabled:opacity-50">{children}</button>;
}

export function DeleteButton({ onClick, readOnly, label = "Excluir" }: { onClick: () => void; readOnly?: boolean; label?: string }) {
  if (readOnly) return null;
  return <button type="button" aria-label={label} title={label} onClick={onClick} className="rounded-full p-1.5 text-[#9b8f87] transition hover:bg-red-50 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>;
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "good" | "warn" | "bad" }) {
  const tones = { neutral: "bg-[#f1e8e1] text-[#6b625c]", accent: "bg-[#a65e3f] text-white", good: "bg-emerald-50 text-emerald-800", warn: "bg-amber-50 text-amber-800", bad: "bg-red-50 text-red-800" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tones[tone]}`}>{children}</span>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-[#2a2622]/10 bg-white p-4">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#776e68]">{label}</p>
      <p className="mt-2 font-serif text-3xl leading-none tracking-[-0.02em]">{value}</p>
      {hint && <p className="mt-2 text-xs leading-5 text-[#776e68]">{hint}</p>}
    </div>
  );
}

/** Atualiza um item de uma lista do plano por id. */
export function patchItem<K extends keyof PlanData>(key: K, itemId: string, patch: Record<string, unknown>) {
  return (data: PlanData): PlanData => ({ ...data, [key]: (data[key] as Array<{ id: string }>).map(item => item.id === itemId ? { ...item, ...patch } : item) });
}
export function removeItem<K extends keyof PlanData>(key: K, itemId: string) {
  return (data: PlanData): PlanData => ({ ...data, [key]: (data[key] as Array<{ id: string }>).filter(item => item.id !== itemId) });
}
