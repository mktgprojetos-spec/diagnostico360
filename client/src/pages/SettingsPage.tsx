import { useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { ArrowLeft, LogOut, Plus, Settings, ShieldAlert, Tag } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PRICE_IN_CENTS, REVIEW_SLA_HOURS } from "@shared/product";
import { PLAN_LAUNCH, PLAN_PERIODS, PLAN_TIERS, formatBRL } from "@shared/planning";

type CouponForm = { code: string; percentOff: number; expiresOn: string; maxUses: string; active: boolean; isNew: boolean };

const card = "rounded-[1.5rem] border border-[#2a2622]/10 bg-white p-6";
const input = "h-10 w-full rounded-xl border border-[#2a2622]/15 px-3 text-sm outline-none focus:border-[#a65e3f]";
const dateBr = (value: Date | string | null) => (value ? new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "Sem prazo");
const isoBrasilia = (value: Date | string | null) => (value ? new Date(new Date(value).getTime() - 3 * 3600_000).toISOString().slice(0, 10) : "");

/** Configurações da administradora: cupons, preços em vigor e saída da conta. */
export default function SettingsPage() {
  const [, setLocation] = useLocation();
  const { logout } = useAuth();
  const couponsQuery = trpc.settings.coupons.useQuery(undefined, { retry: false });
  const save = trpc.settings.saveCoupon.useMutation({ onSuccess: () => { toast.success("Cupom salvo."); setForm(null); couponsQuery.refetch(); }, onError: error => toast.error(error.message) });
  const [form, setForm] = useState<CouponForm | null>(null);

  if (couponsQuery.error) return <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6"><div className="max-w-md rounded-[2rem] border border-[#b98263]/30 bg-[#f8eee8] p-8 text-center"><ShieldAlert className="mx-auto h-8 w-8 text-[#9a573c]" /><p className="mt-4 text-sm">Esta área é só para a administradora.</p><Button className="mt-5 rounded-full" onClick={() => setLocation("/entrar")}>Entrar</Button></div></div>;

  const now = Date.now();
  const list = couponsQuery.data ?? [];
  const submit = () => {
    if (!form) return;
    const maxUses = form.maxUses.trim() ? Number(form.maxUses) : null;
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return toast.error("O limite de usos precisa ser um número inteiro a partir de 1.");
    save.mutate({ code: form.code, percentOff: form.percentOff, expiresOn: form.expiresOn || null, maxUses, active: form.active });
  };

  return <div className="min-h-screen bg-[#faf8f5] text-[#2a2622]">
    <header className="border-b border-[#2a2622]/10 bg-white px-5 py-4 lg:px-10"><div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
      <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a65e3f] text-white"><Settings className="h-4 w-4" /></span><p className="font-serif text-lg leading-none">Configurações</p></div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="rounded-full" onClick={() => setLocation("/admin")}><ArrowLeft className="mr-2 h-4 w-4" /> Painel</Button>
        <Button variant="outline" className="rounded-full" onClick={async () => { await logout(); setLocation("/entrar"); }}><LogOut className="mr-2 h-4 w-4" /> Sair da conta</Button>
      </div>
    </div></header>

    <main className="mx-auto max-w-5xl space-y-5 px-5 py-10 lg:px-10">
      <section className={card}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]"><Tag className="h-4 w-4" /> Cupons do diagnóstico</p><p className="mt-1 text-sm text-[#776e68]">Desconto no relatório completo ({formatBRL(PRICE_IN_CENTS / 100)}). Cupom de 100% libera sem custo, com a tela de confirmação para a cliente.</p></div>
          <Button className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]" onClick={() => setForm({ code: "", percentOff: 100, expiresOn: "", maxUses: "", active: true, isNew: true })}><Plus className="mr-2 h-4 w-4" /> Novo cupom</Button>
        </div>
        {couponsQuery.isLoading ? <p className="mt-5 text-sm text-[#776e68]">Carregando cupons…</p> : <div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="text-xs text-[#776e68]"><tr><th className="py-2">Código</th><th>Desconto</th><th>Válido até</th><th>Usos</th><th>Situação</th><th /></tr></thead>
          <tbody className="divide-y divide-[#2a2622]/8">{list.map(coupon => {
            const expired = coupon.expiresAt ? new Date(coupon.expiresAt).getTime() < now : false;
            const full = coupon.maxUses != null && coupon.uses >= coupon.maxUses;
            const status = !coupon.active ? "Desativado" : expired ? "Expirado" : full ? "Limite atingido" : "Ativo";
            return <tr key={coupon.code}>
              <td className="py-3 font-mono font-semibold">{coupon.code}</td>
              <td>{coupon.percentOff}%</td>
              <td>{dateBr(coupon.expiresAt)}</td>
              <td>{coupon.uses}{coupon.maxUses != null ? ` de ${coupon.maxUses}` : ""}</td>
              <td><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status === "Ativo" ? "bg-[#e4ede2] text-[#4c6a48]" : "bg-[#f1e8e1] text-[#86472f]"}`}>{status}</span></td>
              <td className="text-right"><button type="button" className="rounded-full border border-[#2a2622]/15 px-3 py-1 text-xs font-semibold hover:bg-[#f1e8e1]" onClick={() => setForm({ code: coupon.code, percentOff: coupon.percentOff, expiresOn: isoBrasilia(coupon.expiresAt), maxUses: coupon.maxUses != null ? String(coupon.maxUses) : "", active: coupon.active, isNew: false })}>Editar</button></td>
            </tr>;
          })}</tbody>
        </table><p className="mt-3 text-xs text-[#776e68]">Usos contam as liberações feitas com o código (pela cliente ou pela cortesia do painel).</p></div>}
      </section>

      <section className={card}>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Preços em vigor</p>
        <p className="mt-1 text-sm text-[#776e68]">Para mudar um preço, peça o ajuste: ele está ligado às regras de pagamento, ao contrato e aos textos do site.</p>
        <ul className="mt-4 space-y-2 text-sm">
          <li className="flex justify-between gap-3 border-b border-[#2a2622]/8 pb-2"><span>Diagnóstico Estratégico 360º · relatório completo (liberado em até {REVIEW_SLA_HOURS}h)</span><strong>{formatBRL(PRICE_IN_CENTS / 100)}</strong></li>
          {PLAN_PERIODS.map(period => <li key={period} className="flex justify-between gap-3 border-b border-[#2a2622]/8 pb-2"><span>Planejamento {PLAN_TIERS[period].label} ({PLAN_TIERS[period].months} meses)</span><span><strong>{formatBRL(PLAN_LAUNCH.priceInCents[period] / 100)}</strong> <span className="text-xs text-[#776e68]">no lançamento (até 31/12/2026) · cheio {formatBRL(PLAN_TIERS[period].priceInCents / 100)}</span></span></li>)}
          <li className="flex justify-between gap-3 text-[#776e68]"><span>Acompanhamento (Mensal R$ 997 · Quinzenal R$ 1.697) e mentoria em grupo (R$ 297/mês)</span><span>3ª etapa</span></li>
        </ul>
      </section>
    </main>

    <Dialog open={form !== null} onOpenChange={open => { if (!open) setForm(null); }}>
      {form && <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{form.isNew ? "Novo cupom" : `Editar ${form.code}`}</DialogTitle><DialogDescription>O cupom vale até o fim do dia escolhido, no horário de Brasília.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <label className="block text-sm font-semibold">Código<input className={`${input} mt-1 font-mono uppercase`} value={form.code} disabled={!form.isNew} onChange={event => setForm({ ...form, code: event.target.value.toUpperCase().replace(/\s+/g, "") })} placeholder="Ex.: JAN100" /></label>
          <label className="block text-sm font-semibold">Desconto (%)<input type="number" min={1} max={100} className={`${input} mt-1`} value={form.percentOff} onChange={event => setForm({ ...form, percentOff: Number(event.target.value) })} /></label>
          <label className="block text-sm font-semibold">Válido até (opcional)<input type="date" className={`${input} mt-1`} value={form.expiresOn} onChange={event => setForm({ ...form, expiresOn: event.target.value })} /></label>
          <label className="block text-sm font-semibold">Limite de usos (opcional)<input type="number" min={1} className={`${input} mt-1`} value={form.maxUses} onChange={event => setForm({ ...form, maxUses: event.target.value })} placeholder="Sem limite" /></label>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#a65e3f]" checked={form.active} onChange={event => setForm({ ...form, active: event.target.checked })} /> Ativo</label>
        </div>
        <DialogFooter><Button variant="outline" className="rounded-full" onClick={() => setForm(null)}>Cancelar</Button><Button className="rounded-full bg-[#a65e3f] text-white hover:bg-[#86472f]" disabled={save.isPending || form.code.length < 2 || !(form.percentOff >= 1 && form.percentOff <= 100)} onClick={submit}>{save.isPending ? "Salvando…" : "Salvar cupom"}</Button></DialogFooter>
      </DialogContent>}
    </Dialog>
  </div>;
}
