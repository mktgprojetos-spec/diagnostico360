import { useEffect, useState } from "react";
import { MessageCircle, PlayCircle } from "lucide-react";
import { isHttpsUrl, videoEmbedUrl } from "@shared/video";

const TALK_URL = `https://wa.me/5514996755751?text=${encodeURIComponent("Olá, Taynara! Assisti ao vídeo do meu Diagnóstico 360º e quero conversar sobre os próximos passos.")}`;

/**
 * Devolutiva em vídeo, incluída no diagnóstico. A especialista cola o link na
 * pré-visualização; o cliente assiste no topo do relatório e pode rever quando quiser.
 */
export function SpecialistVideo({ url, editable, saving, onSave, title, intro }: { url?: string; editable: boolean; saving?: boolean; onSave: (next: string | undefined) => void; title?: React.ReactNode; intro?: React.ReactNode }) {
  const [draft, setDraft] = useState(url ?? "");
  useEffect(() => setDraft(url ?? ""), [url]);
  const embed = videoEmbedUrl(url);
  const draftEmbed = videoEmbedUrl(draft);
  const draftValid = draft.trim() === "" || isHttpsUrl(draft);

  if (!url && !editable) return null;

  return <section id="video" className="scroll-mt-24 border-b border-[#2a2622]/10 py-10">
    <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Leitura especializada</p>
    {title ?? <h2 className="mt-3 font-serif text-3xl">A leitura especializada do seu diagnóstico</h2>}
    {intro ?? <p className="mt-3 leading-7 text-[#776e68]">Gravei este vídeo depois de revisar o seu relatório. Assista quando puder; ele fica salvo aqui para você rever sempre que quiser.</p>}

    {editable && <div className="print:hidden mt-5 rounded-2xl border-2 border-dashed border-[#a65e3f]/40 bg-[#fffaf6] p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-[#a65e3f]">Link do vídeo · só você vê este campo</p>
      <p className="mt-1 text-xs leading-5 text-[#776e68]">Cole o link do YouTube (não listado), Google Drive (com acesso “qualquer pessoa com o link”), Loom ou Vimeo. Sem link, esta seção não aparece para o cliente.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input value={draft} onChange={event => setDraft(event.target.value)} placeholder="https://youtu.be/…" className="h-10 min-w-0 flex-1 rounded-full border border-[#2a2622]/15 bg-white px-4 text-sm outline-none focus:border-[#a65e3f]" />
        <button type="button" disabled={saving || !draftValid || draft.trim() === (url ?? "")} onClick={() => onSave(draft.trim() || undefined)} className="rounded-full bg-[#a65e3f] px-4 text-xs font-semibold text-white hover:bg-[#86472f] disabled:opacity-50">{saving ? "Salvando…" : "Salvar vídeo"}</button>
        {url && <button type="button" disabled={saving} onClick={() => onSave(undefined)} className="rounded-full border border-[#2a2622]/15 px-4 text-xs font-semibold text-[#6b625c]">Remover</button>}
      </div>
      {!draftValid && <p className="mt-2 text-xs font-semibold text-red-700">Cole um link que comece com https://</p>}
      {draftValid && draft.trim() && !draftEmbed && <p className="mt-2 text-xs text-[#86472f]">Este link não pode ser exibido dentro do relatório. O cliente verá um botão para abrir o vídeo.</p>}
    </div>}

    {url && (embed
      ? <div className="mt-6 overflow-hidden rounded-2xl bg-black print:hidden"><div className="relative w-full pt-[56.25%]"><iframe src={embed} title="Devolutiva em vídeo" className="absolute inset-0 h-full w-full" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div></div>
      : <a href={url} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#a65e3f] px-5 py-2.5 text-sm font-semibold text-[#a65e3f] print:hidden"><PlayCircle className="h-4 w-4" /> Assistir ao vídeo</a>)}
    {url && <p className="hidden text-sm text-[#776e68] print:block">Vídeo da devolutiva: {url}</p>}

    {(url || editable) && <div className="mt-6 flex flex-col gap-3 rounded-2xl bg-[#f1e8e1] p-5 sm:flex-row sm:items-center sm:justify-between print:hidden">
      <p className="!text-left text-sm leading-6 text-[#514943]">Ficou com dúvidas ou quer transformar este diagnóstico em plano? Fale comigo.</p>
      <a href={TALK_URL} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#a65e3f] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#86472f]"><MessageCircle className="h-4 w-4" /> Fale comigo</a>
    </div>}
  </section>;
}
