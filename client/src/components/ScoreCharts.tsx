import { LEVELS, levelFor } from "@shared/profiles";

/** Medidor em meia-lua para a nota geral (0 a 100). */
export function GaugeChart({ score, size = 220 }: { score: number | null; size?: number }) {
  const value = Math.max(0, Math.min(100, score ?? 0));
  const level = LEVELS[levelFor(score)];
  const r = 80, cx = 100, cy = 95, stroke = 22;
  const arc = (from: number, to: number) => {
    const a0 = Math.PI * (1 - from / 100), a1 = Math.PI * (1 - to / 100);
    const p = (a: number) => `${cx + r * Math.cos(a)} ${cy - r * Math.sin(a)}`;
    return `M ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)}`;
  };
  return <svg viewBox="0 0 200 120" width={size} height={size * 0.6} role="img" aria-label={`Nota geral ${score ?? "não definida"} de 100`}>
    <defs><pattern id="gauge-stripes" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#efe9e3" /><line x1="0" y1="0" x2="0" y2="6" stroke="#e2d9d0" strokeWidth="3" /></pattern></defs>
    <path d={arc(0, 100)} fill="none" stroke="url(#gauge-stripes)" strokeWidth={stroke} strokeLinecap="round" />
    {value > 0 && <path d={arc(0, Math.max(value, 1.5))} fill="none" stroke={level.color} strokeWidth={stroke} strokeLinecap="round" />}
    <text x={cx} y={cy - 8} textAnchor="middle" className="font-serif" fontSize="38" fill="#2a2622">{score ?? "—"}</text>
    <text x={cx} y={cy + 12} textAnchor="middle" fontSize="10" letterSpacing="1.5" fill="#776e68">DE 100</text>
  </svg>;
}

/** Gráfico radar das dimensões, com cor de nível em cada ponto. */
export function RadarChart({ dimensions, size = 380 }: { dimensions: { id: string; title: string; score: number | null }[]; size?: number }) {
  const n = dimensions.length;
  const cx = 200, cy = 160, r = 108;
  const angle = (i: number) => -Math.PI / 2 + (2 * Math.PI * i) / n;
  const point = (i: number, v: number) => [cx + (r * v / 100) * Math.cos(angle(i)), cy + (r * v / 100) * Math.sin(angle(i))] as const;
  const ring = (v: number) => dimensions.map((_, i) => point(i, v).join(",")).join(" ");
  const shape = dimensions.map((d, i) => point(i, d.score ?? 0).join(",")).join(" ");
  const SHORT: Record<string, string> = { strategy: "Clareza", positioning: "Posicionamento", market: "Clientes", marketing: "Marketing", sales: "Vendas", operations: "Processos", metrics: "Indicadores", evolution: "Evolução" };
  const short = (id: string, title: string) => SHORT[id] ?? title;
  return <div className="w-full">
    <svg viewBox="0 0 400 320" width="100%" style={{ maxWidth: size }} className="mx-auto block" role="img" aria-label="Gráfico radar das dimensões">
      {[25, 50, 75, 100].map(v => <polygon key={v} points={ring(v)} fill="none" stroke="#e5ddd5" strokeWidth={v === 100 ? 1.2 : 0.8} />)}
      {dimensions.map((_, i) => { const [x, y] = point(i, 100); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#eee7e0" strokeWidth={0.8} />; })}
      <polygon points={shape} fill="#a65e3f" fillOpacity={0.14} stroke="#a65e3f" strokeWidth={1.6} strokeLinejoin="round" />
      {dimensions.map((d, i) => { const [x, y] = point(i, d.score ?? 0); return <circle key={d.id} cx={x} cy={y} r={4.5} fill={LEVELS[levelFor(d.score)].color} stroke="#fff" strokeWidth={1.5}><title>{`${d.title}: ${d.score ?? "—"}`}</title></circle>; })}
      {dimensions.map((d, i) => {
        const [x, y] = point(i, 122);
        const anchor = Math.abs(x - cx) < 8 ? "middle" : x > cx ? "start" : "end";
        return <text key={d.id} x={x} y={y + 3} textAnchor={anchor} fontSize="10.5" fontWeight={600} fill="#4a423d">{short(d.id, d.title)}</text>;
      })}
    </svg>
    <LevelLegend />
  </div>;
}

export function LevelLegend() {
  return <div className="mt-2 flex flex-wrap justify-center gap-4 text-[11px] font-semibold uppercase tracking-wider text-[#776e68]">
    {Object.values(LEVELS).map(level => <span key={level.label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: level.color }} />{level.label}</span>)}
  </div>;
}

export function LevelChip({ score }: { score: number | null }) {
  const level = LEVELS[levelFor(score)];
  return <span className="inline-flex items-center gap-2"><span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ background: level.soft, color: level.text }}>{level.label}</span><span className="font-mono text-xl font-semibold" style={{ color: level.color }}>{score ?? "—"}</span></span>;
}

/** Barra listrada com preenchimento na cor do nível, como resumo de um pilar. */
export function PillarBar({ score }: { score: number | null }) {
  const level = LEVELS[levelFor(score)];
  const value = Math.max(score ?? 0, 6);
  return <div className="relative h-11 overflow-hidden rounded-2xl" style={{ background: "repeating-linear-gradient(135deg, #efe9e3 0 8px, #e6ddd4 8px 12px)" }}>
    <div className="flex h-full items-center rounded-2xl px-4 font-mono text-lg font-semibold text-white" style={{ width: `${value}%`, background: level.color, minWidth: "3.5rem" }}>{score ?? "—"}</div>
  </div>;
}
