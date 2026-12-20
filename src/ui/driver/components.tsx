import { DRIVERS } from '../../data/drivers';
import { standings } from '../../engine/career';
import { ATTR_IDS, ATTR_LABEL } from '../../engine/driverCareer/attributes';
import { PLAYER_ID } from '../../engine/driverCareer/driver';
import type { DCAttrs, DCLook, DriverCareer } from '../../engine/driverCareer/types';
import type { Career, RaceEntryResult } from '../../engine/types';
import { useDC } from '../../store/driverCareer';
import { Rating, Scroll, TeamDot } from '../components/ui';

/** Carreira aberta (re-renderiza a cada mutação). */
export function useDCareer() {
  useDC((s) => s.rev);
  return useDC((s) => s.dc)!;
}

/** Campeonato em que o piloto corre agora. */
export const champOf = (dc: DriverCareer): Career => (dc.category === 'F1' ? dc.world : dc.series!);

export const nameOf = (id: string) => DRIVERS[id]?.name ?? id;

/** Capacete com as cores e o desenho escolhidos. */
export function Helmet({ look, size = 48 }: { look: DCLook; size?: number }) {
  const { helmet: a, helmet2: b, design } = look;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <defs><clipPath id={`hc-${a}-${b}-${design}`.replace(/#/g, '')}><path d="M8 38C8 20 20 8 35 8c13 0 22 9 22 22v10c0 4-3 7-7 7H18c-6 0-10-4-10-9z" /></clipPath></defs>
      <g clipPath={`url(#${`hc-${a}-${b}-${design}`.replace(/#/g, '')})`}>
        <rect width="64" height="64" fill={a} />
        {design === 'faixa' && <rect x="0" y="24" width="64" height="9" fill={b} />}
        {design === 'listras' && <>{[14, 26, 38].map((x) => <rect key={x} x={x} y="0" width="5" height="64" fill={b} />)}</>}
        {design === 'estrela' && <path d="M34 14l3.5 7.2 7.9 1.1-5.7 5.6 1.4 7.9-7.1-3.7-7.1 3.7 1.4-7.9-5.7-5.6 7.9-1.1z" fill={b} />}
      </g>
      <path d="M8 38C8 20 20 8 35 8c13 0 22 9 22 22v10c0 4-3 7-7 7H18c-6 0-10-4-10-9z" fill="none" stroke="#000" strokeOpacity=".4" strokeWidth="2" />
      <path d="M30 26h24c2 0 3 1 3 3v6c0 2-1 3-3 3H34c-3 0-5-2-5-5v-5c0-1 0-2 1-2z" fill="#0b0d12" stroke="#000" strokeOpacity=".5" />
    </svg>
  );
}

/** Barra de atributo com a variação recente. */
export function AttrBar({ label, value, delta, max = 100 }: { label: string; value: number; delta?: number; max?: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const col = value >= 90 ? '#30d158' : value >= 83 ? '#a3e635' : value >= 76 ? '#ffd60a' : value >= 68 ? '#ff9f0a' : '#ff453a';
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-muted">{label}</span>
        <span className="num">{value.toFixed(1)}{delta ? <span className={delta > 0 ? 'text-[#30d158]' : 'text-accent-soft'}> {delta > 0 ? '+' : ''}{delta.toFixed(1)}</span> : null}</span>
      </div>
      <div className="h-2 bg-panel2 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: col }} /></div>
    </div>
  );
}
