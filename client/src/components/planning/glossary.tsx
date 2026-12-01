import { TOOL_GUIDE, type GuideKey } from "@shared/planning";
import { Check, HelpCircle } from "lucide-react";
import { useState } from "react";

/** Lista de entregáveis com "o que é isso?" que explica cada item em linguagem simples. */
export function DeliverableList({ items }: { items: Array<{ text: string; guide: GuideKey[] }> }) {
  return (
    <ul className="space-y-1.5 text-sm text-[#4a433e]">
      {items.map(item => <DeliverableItem key={item.text} text={item.text} guide={item.guide} />)}
    </ul>
  );
}

function DeliverableItem({ text, guide }: { text: string; guide: GuideKey[] }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <div className="flex gap-2">
        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#a65e3f]" />
        <span className="flex-1">
          {text}
          {guide.length > 0 && (
            <button type="button" onClick={event => { event.stopPropagation(); setOpen(value => !value); }} aria-expanded={open}
              className="ml-1.5 inline-flex items-center gap-0.5 align-middle text-[11px] font-semibold text-[#a65e3f] underline-offset-2 hover:underline">
              <HelpCircle className="h-3 w-3" /> {open ? "fechar" : "o que é isso?"}
            </button>
          )}
        </span>
      </div>
      {open && (
        <div className="ml-6 mt-1.5 space-y-1.5 rounded-xl bg-white/80 p-3 text-xs leading-5 text-[#4a433e]">
          {guide.map(key => (
            <p key={key}><strong>{TOOL_GUIDE[key].question}</strong> {TOOL_GUIDE[key].howToRead} <span className="text-[#776e68]">Método: {TOOL_GUIDE[key].technical}.</span></p>
          ))}
        </div>
      )}
    </li>
  );
}

/** Cabeçalho padrão de cada ferramenta: selo do método, nome simples e a pergunta que responde. */
export function guideProps(key: GuideKey) {
  const guide = TOOL_GUIDE[key];
  return { eyebrow: guide.technical, title: guide.name, question: guide.question };
}
