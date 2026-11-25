import { useState } from 'react';

// Gráfico de linhas com eixo único, linhas de 2px, legenda e tooltip com crosshair.
export interface Series { name: string; color: string; values: number[]; dashed?: boolean }

export function LineChart({ series, labels, height = 220, unit = '', yMin }: { series: Series[]; labels: string[]; height?: number; unit?: string; yMin?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = height, L = 44, R = 12, T = 12, B = 26;
  const all = series.flatMap((s) => s.values);
  if (!all.length || labels.length === 0) return <div className="text-muted text-sm py-8 text-center">Sem dados ainda.</div>;
  let min = yMin ?? Math.min(0, ...all), max = Math.max(...all, min + 1);
  const pad = (max - min) * 0.08; max += pad; if (yMin === undefined && min < 0) min -= pad;
  const n = labels.length;
  const x = (i: number) => L + (n === 1 ? (W - L - R) / 2 : (i / (n - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const ticks = 4;
  const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(Math.abs(v) < 10 ? 1 : 0));
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - L) / (W - L - R)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto touch-none" onPointerMove={onMove} onPointerLeave={() => setHover(null)} onPointerDown={onMove}>
          {Array.from({ length: ticks + 1 }, (_, i) => min + ((max - min) * i) / ticks).map((v, i) => (
            <g key={i}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#252a36" strokeWidth="1" />
              <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#8a93a6" className="num">{fmt(v)}</text>
            </g>
          ))}
          {labels.map((l, i) => (n <= 12 || i % Math.ceil(n / 12) === 0) && (
            <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#8a93a6">{l}</text>
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#8a93a6" strokeDasharray="3 3" />}
          {series.map((s) => (
            <g key={s.name}>
              <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '6 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />
              {hover !== null && s.values[hover] !== undefined && <circle cx={x(hover)} cy={y(s.values[hover])} r="4.5" fill={s.color} stroke="#12151d" strokeWidth="2" />}
            </g>
          ))}
        </svg>
        {hover !== null && (
          <div className="absolute top-1 pointer-events-none panel px-3 py-2 text-xs shadow-xl" style={{ left: `${Math.min(70, (x(hover) / W) * 100)}%` }}>
            <div className="font-bold mb-1">{labels[hover]}</div>
            {[...series].sort((a, b) => (b.values[hover] ?? 0) - (a.values[hover] ?? 0)).map((s) => (
              <div key={s.name} className="flex items-center gap-2 whitespace-nowrap">
                <span className="inline-block w-3 h-[3px] rounded" style={{ background: s.color }} />
                <span className="text-muted">{s.name}</span>
                <span className="num ml-auto pl-2 text-white">{s.values[hover]?.toFixed(unit === 'mi' ? 1 : 0)}{unit ? ` ${unit}` : ''}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {series.length > 1 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs">
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5 text-muted">
              <svg width="16" height="6"><line x1="0" x2="16" y1="3" y2="3" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? '4 3' : undefined} /></svg>
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// Barras horizontais comparando um valor com referência (ex.: atributo do carro vs média do grid)
export function AttrBars({ items }: { items: { label: string; value: number; ref?: number; best?: number }[] }) {
  return (
    <div className="space-y-2">
      {items.map((it) => {
        const lo = 50, hi = 100;
        const p = (v: number) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))}%`;
        return (
          <div key={it.label} title={`${it.label}: ${it.value.toFixed(1)}${it.ref !== undefined ? ` · média do grid ${it.ref.toFixed(1)}` : ''}${it.best !== undefined ? ` · melhor ${it.best.toFixed(1)}` : ''}`}>
            <div className="flex justify-between text-xs mb-1"><span className="text-muted">{it.label}</span><span className="num">{it.value.toFixed(1)}</span></div>
            <div className="relative h-2.5 bg-panel2 rounded-full">
              <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: p(it.value) }} />
              {it.ref !== undefined && <div className="absolute -top-1 -bottom-1 w-[2px] bg-white/70" style={{ left: p(it.ref) }} />}
              {it.best !== undefined && <div className="absolute -top-1 -bottom-1 w-[2px] bg-[#30d158]" style={{ left: p(it.best) }} />}
            </div>
          </div>
        );
      })}
      <div className="flex gap-4 text-[11px] text-muted pt-1">
        <span className="inline-flex items-center gap-1"><span className="w-3 h-2 bg-accent rounded-sm" /> Seu carro</span>
        <span className="inline-flex items-center gap-1"><span className="w-[2px] h-3 bg-white/70" /> Média do grid</span>
        <span className="inline-flex items-center gap-1"><span className="w-[2px] h-3 bg-[#30d158]" /> Melhor do grid</span>
      </div>
    </div>
  );
}
