import { useMemo } from 'react';
import { Rng } from '../../engine/rng';
import { TRACK_LAYOUTS } from '../../data/trackLayouts';

// Traçado ESQUEMÁTICO gerado a partir de uma semente por circuito (não é o desenho oficial).
export function trackPoints(seed: number, n = 240) {
  const rng = new Rng(seed);
  const k = 10 + Math.floor(rng.next() * 6);
  const ctrl: [number, number][] = [];
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2 + rng.range(-0.15, 0.15);
    const r = 1 + rng.range(-0.38, 0.3);
    ctrl.push([Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.85]);
  }
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * k;
    const i1 = Math.floor(t), f = t - i1;
    const p0 = ctrl[(i1 - 1 + k) % k], p1 = ctrl[i1 % k], p2 = ctrl[(i1 + 1) % k], p3 = ctrl[(i1 + 2) % k];
    const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
    pts.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min(280 / (maxX - minX), 160 / (maxY - minY));
  return pts.map(([x, y]) => [20 + (x - minX) * s + (280 - (maxX - minX) * s) / 2, 20 + (y - minY) * s + (160 - (maxY - minY) * s) / 2] as [number, number]);
}

export interface MapCar { id: string; frac: number; color: string; color2: string; label?: string; player?: boolean }

export const hasRealLayout = (trackId?: string) => !!trackId && trackId in TRACK_LAYOUTS;

export default function TrackMap({ seed, trackId, cars = [], className = '', sc }: { seed: number; trackId?: string; cars?: MapCar[]; className?: string; sc?: string | null }) {
  const real = trackId ? TRACK_LAYOUTS[trackId] : undefined;
  const pts = useMemo(() => real ?? trackPoints(seed), [real, seed]);
  const d = useMemo(() => 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L') + ' Z', [pts]);
  const at = (f: number) => pts[Math.floor((((f % 1) + 1) % 1) * pts.length) % pts.length];
  const sf = pts[0];
  // marca de largada perpendicular ao sentido da pista
  const nx = pts[1][0] - pts[pts.length - 1][0], ny = pts[1][1] - pts[pts.length - 1][1];
  const ang = (Math.atan2(ny, nx) * 180) / Math.PI;
  return (
    <svg viewBox="0 0 320 200" className={className} role="img" aria-label={real ? 'Traçado do circuito' : 'Traçado esquemático do circuito'}>
      <path d={d} fill="none" stroke="#2a2f3b" strokeWidth="11" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={sc === 'RED' ? '#ff3b30' : sc ? '#ffd60a' : '#596273'} strokeWidth="3" strokeLinejoin="round" strokeOpacity={sc ? 0.9 : 1} />
      <rect x={-2} y={-8} width="4" height="16" fill="#fff" transform={`translate(${sf[0]},${sf[1]}) rotate(${ang})`} />
      {[...cars].reverse().map((c) => {
        const [x, y] = at(c.frac);
        return (
          <g key={c.id} transform={`translate(${x},${y})`}>
            <circle r={c.player ? 6.5 : 5} fill={c.color} stroke={c.player ? '#fff' : c.color2} strokeWidth={c.player ? 2 : 1.5} />
            {c.label && <text y="-9" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff" stroke="#000" strokeWidth="2" paintOrder="stroke">{c.label}</text>}
          </g>
        );
      })}
    </svg>
  );
}
