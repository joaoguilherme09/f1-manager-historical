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

/** Pintura do casco (dentro do recorte do capacete) para cada desenho. */
function HelmetPaint({ design, b, gid }: { design: DCLook['design']; b: string; gid: string }) {
  switch (design) {
    case 'faixa': return <rect x="0" y="24" width="64" height="9" fill={b} />;
    case 'listras': return <>{[14, 26, 38].map((x) => <rect key={x} x={x} y="0" width="5" height="64" fill={b} />)}</>;
    case 'estrela': return <path d="M34 14l3.5 7.2 7.9 1.1-5.7 5.6 1.4 7.9-7.1-3.7-7.1 3.7 1.4-7.9-5.7-5.6 7.9-1.1z" fill={b} />;
    case 'dividido': return <rect x="0" y="31" width="64" height="33" fill={b} />;
    case 'diagonal': return <path d="M0 46V32L64 6v14z" fill={b} />;
    case 'chevron': return <path d="M6 12l26 20-26 20v-9l15-11L6 21z" fill={b} />;
    case 'coroa': return <ellipse cx="34" cy="6" rx="27" ry="13" fill={b} />;
    case 'chamas': return <path d="M0 64V46q5-14 9-3 3-15 9-1 4-17 10-2 4-13 8 1 6-12 9 4H64v19z" fill={b} />;
    case 'xadrez': return <>{Array.from({ length: 32 }, (_, i) => { const col = i % 16, row = Math.floor(i / 16); return (col + row) % 2 ? null : <rect key={i} x={col * 4} y={39 + row * 4} width="4" height="4" fill={b} />; })}</>;
    case 'raio': return <path d="M14 10h16l-7 13h11L15 48l5-17h-9z" fill={b} />;
    case 'degrade': return <><defs><linearGradient id={`${gid}-g`} x1="0" y1="0" x2="0" y2="1"><stop offset=".2" stopColor={b} stopOpacity="0" /><stop offset="1" stopColor={b} /></linearGradient></defs><rect width="64" height="64" fill={`url(#${gid}-g)`} /></>;
    case 'bolinhas': return <>{[[14, 18], [24, 14], [12, 30], [22, 26], [18, 40], [28, 42], [40, 44], [36, 16], [46, 14]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" fill={b} />)}</>;
    case 'alvo': return <><circle cx="19" cy="31" r="8.5" fill="none" stroke={b} strokeWidth="3.5" /><circle cx="19" cy="31" r="2.8" fill={b} /></>;
    case 'filetes': return <><rect x="0" y="20" width="64" height="2.5" fill={b} /><rect x="0" y="40" width="64" height="2.5" fill={b} /><rect x="22" y="0" width="2.5" height="64" fill={b} /></>;
    case 'arco': return <path d="M4 40Q28 14 64 18v7Q34 22 4 49z" fill={b} />;
    default: return null;
  }
}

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

export function AttrList({ attrs, base }: { attrs: DCAttrs; base?: DCAttrs }) {
  return (
    <div className="space-y-3">
      {ATTR_IDS.map((k) => <AttrBar key={k} label={ATTR_LABEL[k]} value={attrs[k]} delta={base ? Math.round((attrs[k] - base[k]) * 10) / 10 : undefined} />)}
    </div>
  );
}

/** Posição com destaque para pódio. */
export function Pos({ pos, status }: { pos: number | null; status?: string }) {
  if (!pos) return <span className="text-muted num">{status === 'DNQ' ? 'DNQ' : status === 'DSQ' ? 'DSQ' : 'AB'}</span>;
  const c = pos === 1 ? '#ffd60a' : pos === 2 ? '#d1d5db' : pos === 3 ? '#d97706' : undefined;
  return <span className="num font-bold" style={{ color: c }}>{pos}º</span>;
}

/** Tabela de resultado de uma corrida (destaca o piloto do jogador). */
export function ResultRows({ c, rows, limit }: { c: Career; rows: RaceEntryResult[]; limit?: number }) {
  const list = limit ? rows.slice(0, limit) : rows;
  return (
    <Scroll>
      <table className="tbl">
        <thead><tr><th>Pos</th><th>Piloto</th><th>Equipe</th><th>Largada</th><th>Paradas</th><th>Tempo</th><th className="text-right">Pts</th></tr></thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.d} className={r.d === PLAYER_ID ? 'bg-accent/15' : ''}>
              <td><Pos pos={r.pos} status={r.status} /></td>
              <td className="font-semibold">{DRIVERS[r.d]?.nat} {nameOf(r.d)}{r.fl ? <span className="chip bg-[#bf5af2]/20 text-[#d4a5ff] ml-1">VMR</span> : null}</td>
              <td><span className="inline-flex items-center gap-1.5"><TeamDot color={c.teams[r.t]?.color ?? '#888'} color2={c.teams[r.t]?.color2} />{c.teams[r.t]?.short ?? r.t}</span></td>
              <td className="num">{r.grid || '—'}</td>
              <td className="num">{r.stops}</td>
              <td className="num text-xs">{r.status === 'FIN' ? r.gap : r.reason ?? r.gap}</td>
              <td className="num text-right font-bold">{r.pts || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}

/** Classificação de pilotos do campeonato atual. */
export function DriverTable({ c, limit }: { c: Career; limit?: number }) {
  const st = standings(c).drivers;
  const me = st.findIndex((d) => d.d === PLAYER_ID);
  const rows = limit ? st.filter((_, i) => i < limit || i === me) : st;
  return (
    <Scroll>
      <table className="tbl">
        <thead><tr><th>#</th><th>Piloto</th><th>Equipe</th><th className="text-right">Vit.</th><th className="text-right">Pód.</th><th className="text-right">Pts</th></tr></thead>
        <tbody>
          {rows.map((d) => {
            const i = st.indexOf(d);
            return (
              <tr key={d.d} className={d.d === PLAYER_ID ? 'bg-accent/15' : ''}>
                <td className="num">{i + 1}</td>
                <td className="font-semibold">{DRIVERS[d.d]?.nat} {nameOf(d.d)}</td>
                <td><span className="inline-flex items-center gap-1.5"><TeamDot color={c.teams[d.t]?.color ?? '#888'} color2={c.teams[d.t]?.color2} />{c.teams[d.t]?.short ?? d.t}</span></td>
                <td className="num text-right">{d.wins}</td>
                <td className="num text-right">{d.podiums}</td>
                <td className="num text-right font-bold">{d.pts}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Scroll>
  );
}

/** Classificação de equipes do campeonato atual. */
export function TeamTable({ c, mine, limit }: { c: Career; mine?: string; limit?: number }) {
  const st = standings(c).constructors;
  const rows = limit ? st.slice(0, limit) : st;
  return (
    <Scroll>
      <table className="tbl">
        <thead><tr><th>#</th><th>Equipe</th><th className="text-right">Vit.</th><th className="text-right">Pts</th></tr></thead>
        <tbody>
          {rows.map((t, i) => (
            <tr key={t.t} className={t.t === mine ? 'bg-accent/15' : ''}>
              <td className="num">{i + 1}</td>
              <td className="font-semibold"><span className="inline-flex items-center gap-1.5"><TeamDot color={c.teams[t.t]?.color ?? '#888'} color2={c.teams[t.t]?.color2} />{c.teams[t.t]?.name ?? t.t}</span></td>
              <td className="num text-right">{t.wins}</td>
              <td className="num text-right font-bold">{t.pts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}

/** Linha de piloto com avaliação (para listas de equipe). */
export function DriverLine({ id, rating, me }: { id: string; rating: number; me?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 ${me ? 'bg-accent/15 border border-accent/40' : 'bg-panel2'}`}>
      <span className="truncate font-semibold">{DRIVERS[id]?.nat} {nameOf(id)}{DRIVERS[id]?.dc?.generated ? <span className="text-[10px] text-muted ml-1">(fictício)</span> : null}</span>
      <Rating v={rating} />
    </div>
  );
}

export const fmtDate = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' });
