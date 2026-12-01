type Company = {
  name?: string | null;
  responsibleName?: string | null;
  email?: string | null;
  phone?: string | null;
  socialUrl?: string | null;
  sector?: string | null;
  size?: string | null;
  stage?: string | null;
  challenge?: string | null;
} | null | undefined;

type Assessment = {
  paymentStatus?: string | null;
  paidAt?: Date | string | null;
  submittedAt?: Date | string | null;
  stripePaymentIntentId?: string | null;
  status?: string | null;
};

const fmt = (date?: Date | string | null) => date ? new Date(date).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const digits = (phone?: string | null) => (phone ?? "").replace(/\D/g, "");

/** Dados cadastrais do cliente, visível só para administradoras. */
export function ClientDataCard({ company, owner, assessment }: { company: Company; owner?: { name?: string | null; email?: string | null } | null; assessment: Assessment }) {
  const phone = digits(company?.phone);
  const waNumber = phone ? (phone.startsWith("55") ? phone : `55${phone}`) : "";
  const social = company?.socialUrl?.trim();
  const socialHref = social ? (social.startsWith("http") ? social : social.startsWith("@") ? `https://instagram.com/${social.slice(1)}` : `https://${social}`) : "";
  const origin = assessment.stripePaymentIntentId?.startsWith("cupom:") ? `Cupom ${assessment.stripePaymentIntentId.slice(6)}` : assessment.paymentStatus === "paid" ? "Mercado Pago" : "Aguardando pagamento";

  const rows: [string, React.ReactNode][] = [
    ["Responsável", company?.responsibleName || owner?.name || "—"],
    ["Empresa / negócio", company?.name || "—"],
    ["E-mail", company?.email ? <a href={`mailto:${company.email}`} className="text-[#a65e3f] underline-offset-2 hover:underline">{company.email}</a> : "—"],
    ["Telefone", company?.phone ? <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noreferrer" className="text-[#a65e3f] underline-offset-2 hover:underline">{company.phone}</a> : "—"],
    ["Instagram / LinkedIn", social ? <a href={socialHref} target="_blank" rel="noreferrer" className="break-all text-[#a65e3f] underline-offset-2 hover:underline">{social}</a> : "—"],
    ["Setor", company?.sector || "—"],
    ["Como trabalha", company?.size || "—"],
    ["Estágio", company?.stage || "—"],
    ["Conta de acesso", [owner?.name, owner?.email].filter(Boolean).join(" · ") || "—"],
    ["Liberação", origin],
    ["Enviado em", fmt(assessment.submittedAt)],
    ["Pago em", fmt(assessment.paidAt)],
  ];

  return <section className="print:hidden mx-auto mb-6 max-w-4xl px-5">
    <details open className="rounded-[1.5rem] border-2 border-dashed border-[#a65e3f]/40 bg-white p-6">
      <summary className="cursor-pointer select-none text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Dados do cliente · visível só para administradoras</summary>
      <dl className="mt-5 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => <div key={label} className="flex gap-3 border-b border-[#2a2622]/5 pb-2"><dt className="w-36 shrink-0 text-[#776e68]">{label}</dt><dd className="font-semibold text-[#2a2622]">{value}</dd></div>)}
      </dl>
      {company?.challenge && <div className="mt-4 rounded-2xl bg-[#faf8f5] p-4 text-sm leading-6"><p className="text-xs font-semibold uppercase tracking-wide text-[#a65e3f]">Desafio informado no cadastro</p><p className="mt-1 text-[#4a423d]">{company.challenge}</p></div>}
    </details>
  </section>;
}
