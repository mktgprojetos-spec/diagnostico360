import { useState } from "react";
import { Pencil } from "lucide-react";

/**
 * Texto do relatório que a administradora pode editar na pré-visualização.
 * Fora da pré-visualização, mostra apenas o texto (editado ou automático).
 * Em listas, cada linha do texto vira um item.
 */
export function EditableText({
  value,
  fallback,
  editable,
  saving,
  onSave,
  render,
  rows = 4,
  hint,
}: {
  value?: string;
  fallback: string;
  editable: boolean;
  saving?: boolean;
  onSave: (next: string | undefined) => void;
  render: (text: string) => React.ReactNode;
  rows?: number;
  hint?: string;
}) {
  const [editing, setEditing] = useState(false);
  const current = value && value.trim() ? value : fallback;
  const [draft, setDraft] = useState(current);
  const edited = Boolean(value && value.trim());

  if (!editable) return <>{render(current)}</>;

  if (editing) {
    return <div className="print:hidden rounded-2xl border-2 border-[#a65e3f]/40 bg-[#fffaf6] p-3">
      <textarea value={draft} onChange={event => setDraft(event.target.value)} rows={rows} className="w-full resize-y rounded-xl border border-[#2a2622]/15 bg-white p-3 text-sm leading-6 text-[#2a2622] outline-none focus:border-[#a65e3f]" />
      {(hint || rows > 1) && <p className="mt-1 text-xs text-[#776e68]">{hint ?? "Enter quebra a linha. Comece a linha com “-” para criar um item com marcador."}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={saving} onClick={() => { onSave(draft.trim() === fallback.trim() ? undefined : draft); setEditing(false); }} className="rounded-full bg-[#a65e3f] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#86472f]">{saving ? "Salvando…" : "Salvar"}</button>
        <button type="button" onClick={() => { setDraft(current); setEditing(false); }} className="rounded-full border border-[#2a2622]/15 px-4 py-1.5 text-xs font-semibold text-[#6b625c]">Cancelar</button>
        {edited && <button type="button" disabled={saving} onClick={() => { onSave(undefined); setDraft(fallback); setEditing(false); }} className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#776e68] underline-offset-2 hover:underline">Voltar ao texto automático</button>}
      </div>
    </div>;
  }

  return <div className="group relative rounded-xl outline-dashed outline-1 outline-offset-4 outline-transparent hover:outline-[#a65e3f]/40">
    {render(current)}
    <button type="button" onClick={() => { setDraft(current); setEditing(true); }} className="print:hidden mt-1 inline-flex items-center gap-1 rounded-full border border-[#a65e3f]/30 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#a65e3f] hover:bg-[#f1e8e1]"><Pencil className="h-3 w-3" /> Editar{edited && <span className="ml-1 rounded-full bg-[#a65e3f] px-1.5 text-[9px] uppercase text-white">editado</span>}</button>
  </div>;
}

export const toLines = (text: string) => text.split("\n").map(line => line.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
