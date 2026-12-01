import { useSearch } from "wouter";
import { EmailStartForm } from "@/components/EmailStartForm";
import { startLogin } from "@/const";

/** Entrada para quem já fez o diagnóstico: recebe um link de acesso no e-mail. */
export default function SignInPage() {
  const params = new URLSearchParams(useSearch());
  const expired = params.get("expirado") === "1";
  const next = params.get("next") || "/app";
  return <div className="min-h-screen bg-[#faf8f5] px-5 py-10 text-[#2a2622] sm:py-16">
    <div className="mx-auto max-w-xl">
      <a href="/" className="flex items-center gap-3 text-sm font-semibold text-[#a65e3f]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-xs font-bold text-white">D3</span>Diagnóstico 360</a>
      <h1 className="mt-10 font-serif text-4xl tracking-[-0.03em] sm:text-5xl">Acesse sua área</h1>
      <p className="mt-3 text-lg leading-8 text-[#776e68]">Informe o e-mail que você usou no diagnóstico. Se ele já tiver cadastro, enviamos um link de acesso, sem senha.</p>
      {expired && <p className="mt-5 rounded-2xl bg-[#fbeee6] p-4 text-sm text-[#86472f]">Esse link expirou ou já não é válido. Peça um novo abaixo.</p>}
      <div className="mt-8"><EmailStartForm next={next.startsWith("/") ? next : "/app"} cta="Receber link de acesso" showConsent={false} /></div>
      <p className="mt-10 text-xs text-[#a39a93]">Administração: <button type="button" onClick={() => startLogin()} className="underline underline-offset-2">entrar com Manus</button> ou <a href="/admin-login" className="underline underline-offset-2">usuário e senha</a>.</p>
    </div>
  </div>;
}
