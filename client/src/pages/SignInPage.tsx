import { useState } from "react";
import { useSearch } from "wouter";
import { KeyRound } from "lucide-react";
import { EmailStartForm } from "@/components/EmailStartForm";
import { startLogin } from "@/const";

/** Entrada para quem já fez o diagnóstico: recebe um link de acesso no e-mail. */
export default function SignInPage() {
  const params = new URLSearchParams(useSearch());
  const expired = params.get("expirado") === "1";
  const next = params.get("next") || "/app";
  const [forgot, setForgot] = useState(params.get("senha") === "1");
  return <div className="min-h-screen bg-[#faf8f5] px-5 py-10 text-[#2a2622] sm:py-16">
    <div className="mx-auto max-w-xl">
      <a href="/" className="flex items-center gap-3 text-sm font-semibold text-[#a65e3f]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-xs font-bold text-white">D3</span>Diagnóstico 360</a>
      <h1 className="mt-10 font-serif text-4xl tracking-[-0.03em] sm:text-5xl">Acesse sua área</h1>
      <p className="mt-3 text-lg leading-8 text-[#776e68]">Informe o e-mail que você usou no diagnóstico. Se ele já tiver cadastro, enviamos um link de acesso, sem senha.</p>
      {expired && <p className="mt-5 rounded-2xl bg-[#fbeee6] p-4 text-sm text-[#86472f]">Esse link expirou ou já não é válido. Peça um novo abaixo.</p>}
      <div className="mt-8"><EmailStartForm next={next.startsWith("/") ? next : "/app"} cta="Receber link de acesso" showConsent={false} /></div>
      <button type="button" onClick={() => setForgot(value => !value)} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#a65e3f] underline-offset-4 hover:underline"><KeyRound className="h-4 w-4" /> Esqueci minha senha</button>
      {forgot && <div className="mt-3 rounded-2xl border border-[#a65e3f]/20 bg-white p-5 text-sm leading-6 text-[#5f5650]">
        <p className="font-semibold text-[#2a2622]">Aqui você não precisa de senha 🙂</p>
        <p className="mt-2">O acesso é feito por um link que enviamos para o seu e-mail. Para entrar:</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Digite acima o <strong>mesmo e-mail</strong> que você usou no diagnóstico e clique em “Receber link de acesso”.</li>
          <li>Abra o e-mail <strong>“Seu acesso ao Diagnóstico Estratégico 360º”</strong> e clique em “Acessar meu diagnóstico”. O link vale por 30 minutos.</li>
          <li>Não chegou em 2 minutos? Procure no spam ou lixo eletrônico (no Hotmail e no Outlook ele costuma cair lá).</li>
        </ol>
        <p className="mt-3">Fez o diagnóstico com outro e-mail ou não lembra qual usou? <a href={`https://wa.me/5514996755751?text=${encodeURIComponent("Olá, Taynara! Não estou conseguindo acessar o meu Diagnóstico 360º.")}`} target="_blank" rel="noreferrer" className="font-semibold text-[#a65e3f] underline underline-offset-2">Fale comigo no WhatsApp</a> que eu te ajudo.</p>
      </div>}
      <p className="mt-10 text-xs text-[#a39a93]">Administração: <button type="button" onClick={() => startLogin()} className="underline underline-offset-2">entrar com Manus</button> ou <a href="/admin-login" className="underline underline-offset-2">usuário e senha</a>.</p>
    </div>
  </div>;
}
