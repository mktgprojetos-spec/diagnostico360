import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

/**
 * Compartilha só o resumo (perfil, nota geral e dimensões). O relatório completo continua privado.
 * O link só é criado quando a pessoa clica.
 */
export function ShareResult({ assessmentId, compact = false }: { assessmentId: number; compact?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const share = trpc.assessment.share.useMutation({
    onSuccess: async ({ token }) => {
      const link = `https://diagnostico.taynaracampos.com.br/r/${token}`;
      setUrl(link);
      const text = "Fiz o Diagnóstico Estratégico 360º e descobri o que está travando o meu negócio. Faça o seu:";
      if (navigator.share) { try { await navigator.share({ title: "Diagnóstico Estratégico 360º", text, url: link }); return; } catch { /* a pessoa cancelou: mostra as opções abaixo */ } }
    },
    onError: error => toast.error(error.message),
  });
  const copy = async () => { if (!url) return; try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { toast.error("Não foi possível copiar. Selecione o link e copie."); } };
  const whatsapp = url ? `https://wa.me/?text=${encodeURIComponent(`Fiz o Diagnóstico Estratégico 360º e descobri o que está travando o meu negócio. Veja o meu resultado e faça o seu: ${url}`)}` : "";

  return <div className={compact ? "" : "mt-6"}>
    {!url ? <button type="button" onClick={() => share.mutate({ id: assessmentId })} disabled={share.isPending} className="inline-flex items-center gap-2 rounded-full border border-[#a65e3f]/40 bg-white px-4 py-2 text-sm font-semibold text-[#a65e3f] hover:bg-[#f1e8e1] disabled:opacity-60"><Share2 className="h-4 w-4" />{share.isPending ? "Gerando link…" : "Compartilhar meu resultado"}</button>
      : <div className="max-w-xl rounded-2xl border border-[#2a2622]/10 bg-white p-4">
        <p className="text-xs leading-5 text-[#776e68]">Quem abrir o link vê só o seu perfil e as notas, sem suas respostas, seus dados ou o relatório completo.</p>
        <div className="mt-3 flex gap-2"><input readOnly value={url} onFocus={event => event.target.select()} className="h-10 min-w-0 flex-1 rounded-full border border-[#2a2622]/15 bg-[#faf8f5] px-4 text-xs" aria-label="Link do resultado" /><button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2622]/15 px-3 text-xs font-semibold">{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Copiado" : "Copiar"}</button></div>
        <a href={whatsapp} target="_blank" rel="noreferrer" className="mt-3 inline-flex rounded-full bg-[#a65e3f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#86472f]">Enviar pelo WhatsApp</a>
      </div>}
  </div>;
}
