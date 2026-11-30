import { CalendarCheck, CalendarDays, ExternalLink, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

const fmt = (value: Date | string) => new Date(value).toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" });

/**
 * Próximo passo depois do relatório liberado: agendar a sessão de clareza na agenda da consultora
 * (página de agendamento do Google Agenda) e informar a data escolhida.
 */
export function ClaritySessionCard({ assessmentId, className = "" }: { assessmentId?: number; className?: string }) {
  const utils = trpc.useUtils();
  const booking = trpc.planning.booking.useQuery(assessmentId ? { assessmentId } : undefined, { retry: false });
  const [opened, setOpened] = useState(false);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const confirm = trpc.planning.confirmBooking.useMutation({
    onSuccess: result => {
      toast.success(`Sessão de clareza registrada para ${fmt(result.scheduledFor)}.`);
      setEditing(false);
      void utils.planning.booking.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const data = booking.data;
  if (!data) return null;

  const openCalendar = () => {
    window.open(data.url, "_blank", "noopener,noreferrer");
    setOpened(true);
  };
  const scheduled = data.scheduledFor && !editing;
  const minValue = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  return (
    <section className={`rounded-[2rem] border border-[#a65e3f]/25 bg-[#f8eee8] p-7 print:hidden ${className}`}>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a65e3f]">Próximo passo · Planejamento Estratégico Inteligente</p>
      {scheduled ? (
        <>
          <h2 className="mt-2 flex items-center gap-2 font-serif text-3xl"><CalendarCheck className="h-7 w-7 text-[#a65e3f]" /> Sessão de clareza agendada</h2>
          <p className="mt-2 text-sm leading-6 text-[#4a433e]">Para <strong className="capitalize">{fmt(data.scheduledFor!)}</strong>. O convite com o link da reunião chega no seu e-mail pelo Google Agenda.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={openCalendar} className="inline-flex items-center gap-2 rounded-full border border-[#2a2622]/15 bg-white px-4 py-2 text-xs font-semibold">Remarcar na agenda <ExternalLink className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-2 rounded-full border border-[#2a2622]/15 bg-white px-4 py-2 text-xs font-semibold">Corrigir data informada</button>
          </div>
        </>
      ) : (
        <>
          <h2 className="mt-2 font-serif text-3xl">Agende sua sessão de clareza</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#4a433e]">Uma reunião online para validar o diagnóstico, levantar o que não aparece no questionário e alinhar os objetivos. Depois dela, você escolhe o prazo do planejamento (trimestral, semestral ou anual). A sessão não tem custo.</p>
          <ol className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <li className="rounded-2xl bg-white p-4">
              <p className="font-semibold">1. Escolha um horário</p>
              <p className="mt-1 text-xs leading-5 text-[#6b625c]">A agenda mostra só os horários disponíveis. Ao confirmar, você recebe o convite com o link do Google Meet.</p>
              <button type="button" onClick={openCalendar} className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#a65e3f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#86472f]"><CalendarDays className="h-4 w-4" /> Escolher data e horário</button>
            </li>
            <li className={`rounded-2xl bg-white p-4 ${opened || editing ? "" : "opacity-80"}`}>
              <p className="font-semibold">2. Informe o horário escolhido</p>
              <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={event => { event.preventDefault(); if (value) confirm.mutate({ assessmentId: data.assessmentId, scheduledFor: new Date(value).toISOString() }); }}>
                <input type="datetime-local" value={value} min={minValue} onChange={event => setValue(event.target.value)} required aria-label="Data e horário da sessão" className="rounded-xl border border-[#2a2622]/15 bg-white px-3 py-2 text-sm" />
                <button type="submit" disabled={!value || confirm.isPending} className="inline-flex items-center gap-2 rounded-full bg-[#2a2622] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">{confirm.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Confirmar</button>
              </form>
              <p className="mt-2 text-xs leading-5 text-[#6b625c]">Assim a consultora prepara a sessão com base no seu diagnóstico.</p>
            </li>
          </ol>
        </>
      )}
    </section>
  );
}
