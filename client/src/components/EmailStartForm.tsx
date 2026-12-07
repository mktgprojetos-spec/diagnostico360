import { useState } from "react";
import { useLocation } from "wouter";
import { ArrowRight, Mail, MailCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";

/**
 * Começo sem conta: a pessoa informa só o e-mail.
 * E-mail novo segue direto para o diagnóstico; e-mail já cadastrado recebe um link de acesso.
 */
export function EmailStartForm({ next = "/comecar", cta = "Começar diagnóstico", dark = false, showConsent = true }: { next?: string; cta?: string; dark?: boolean; showConsent?: boolean }) {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const start = trpc.access.start.useMutation({
    onSuccess: async result => {
      if (result.status === "ready") { await utils.auth.me.invalidate(); setLocation(next); }
      else if (result.status === "check_email") { if (sentTo) setMessage("Enviamos um novo link. Confira a caixa de entrada e o spam."); setSentTo(result.email); }
      else if (result.status === "send_failed") setMessage("Não conseguimos enviar o link agora. Tente de novo em instantes ou fale comigo pelo WhatsApp que eu libero seu acesso.");
      else setMessage(`Enviamos um link há pouco. Aguarde ${result.seconds}s para pedir outro.`);
    },
    onError: () => setMessage("Confira o e-mail digitado e tente de novo."),
  });

  const muted = dark ? "text-[#dfd5ce]" : "text-[#776e68]";

  if (sentTo) return <div className={`rounded-2xl border p-5 ${dark ? "border-white/15 bg-white/5" : "border-[#a65e3f]/20 bg-white"}`}>
    <p className="flex items-center gap-2 font-semibold"><MailCheck className="h-5 w-5 text-[#a65e3f]" /> Este e-mail já tem cadastro.</p>
    <p className={`mt-2 text-sm leading-6 ${muted}`}>Enviamos um link de acesso para <strong>{sentTo}</strong>. Abra seu e-mail e clique em “Acessar meu diagnóstico”. Não chegou em 2 minutos? Procure no spam ou lixo eletrônico (no Hotmail e Outlook ele costuma cair lá).</p>
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
      <button type="button" disabled={start.isPending} onClick={() => { setMessage(null); start.mutate({ email: sentTo, marketingConsent: consent, next }); }} className="text-sm font-semibold text-[#a65e3f] underline underline-offset-4 disabled:opacity-50">{start.isPending ? "Reenviando…" : "Reenviar link"}</button>
      <button type="button" onClick={() => { setSentTo(null); setMessage(null); }} className="text-sm font-semibold text-[#a65e3f] underline underline-offset-4">Usar outro e-mail</button>
      <a href={`https://wa.me/5514996755751?text=${encodeURIComponent("Olá, Taynara! Não estou conseguindo acessar o meu Diagnóstico 360º.")}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[#a65e3f] underline underline-offset-4">Preciso de ajuda</a>
    </div>
    {message && <p className="mt-2 text-sm font-semibold text-[#a65e3f]">{message}</p>}
  </div>;

  return <form onSubmit={event => { event.preventDefault(); setMessage(null); start.mutate({ email, marketingConsent: consent, next }); }} className="w-full max-w-xl">
    <div className={`flex flex-col gap-2 rounded-[1.4rem] border p-2 sm:flex-row sm:rounded-full ${dark ? "border-white/15 bg-white/10" : "border-[#2a2622]/15 bg-white shadow-sm"}`}>
      <label className="flex flex-1 items-center gap-2 px-3"><Mail className={`h-4 w-4 shrink-0 ${dark ? "text-[#e8b79f]" : "text-[#a65e3f]"}`} /><span className="sr-only">Seu melhor e-mail</span><input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="seu@email.com" autoComplete="email" className={`h-11 w-full bg-transparent text-base outline-none ${dark ? "text-white placeholder:text-white/50" : "placeholder:text-[#a39a93]"}`} /></label>
      <button type="submit" disabled={start.isPending} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#a65e3f] px-6 text-sm font-semibold text-white transition hover:bg-[#86472f] disabled:opacity-60">{start.isPending ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Preparando seu acesso…</> : cta}<ArrowRight className="h-4 w-4" /></button>
    </div>
    {showConsent && <label className={`mt-3 flex items-start gap-2 text-xs leading-5 ${muted}`}><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} className="mt-0.5 accent-[#a65e3f]" />Quero receber conteúdos e novidades por e-mail. Você pode sair quando quiser.</label>}
    {message && <p className="mt-2 text-sm font-semibold text-[#a65e3f]">{message}</p>}
    <p className={`mt-2 text-xs ${muted}`}>Sem senha e sem cartão para começar. Usamos seu e-mail para enviar o resultado.</p>
  </form>;
}
