import { Fragment } from "react";

const BULLET = /^\s*(?:[-•*–]|\d+[.)])\s+/;

/**
 * Texto do relatório com quebras de linha e marcadores.
 * Linha em branco separa parágrafos; Enter quebra a linha; linha começando com "-", "•", "*" ou "1." vira item de lista.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks: ({ type: "p"; lines: string[] } | { type: "ul"; items: string[] })[] = [];
  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trimEnd();
    const last = blocks[blocks.length - 1];
    if (!line.trim()) { blocks.push({ type: "p", lines: [] }); continue; }
    if (BULLET.test(line)) {
      const item = line.replace(BULLET, "");
      if (last?.type === "ul") last.items.push(item); else blocks.push({ type: "ul", items: [item] });
    } else if (last?.type === "p" && last.lines.length > 0) last.lines.push(line);
    else blocks.push({ type: "p", lines: [line] });
  }
  const visible = blocks.filter(block => (block.type === "ul" ? block.items.length > 0 : block.lines.length > 0));
  return <div className={`space-y-2 ${className ?? ""}`}>
    {visible.map((block, index) => block.type === "ul"
      ? <ul key={index} className="list-disc space-y-1 pl-5 !text-left">{block.items.map((item, i) => <li key={i}>{item}</li>)}</ul>
      : <p key={index}>{block.lines.map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>)}</p>)}
  </div>;
}
