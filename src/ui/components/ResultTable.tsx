import { DRIVERS } from '../../data/drivers';
import { fmtLap } from '../../engine/race';
import type { Career, EventResult, RaceEntryResult } from '../../engine/types';
import { TeamDot } from './ui';

export function ResultRows({ c, rows, kind = 'race' }: { c: Career; rows: RaceEntryResult[]; kind?: 'race' | 'sprint' }) {
  return (
    <div className="overflow-x-auto -mx-4 px-4">
      <table className="tbl">
        <thead><tr><th>Pos</th><th>Piloto</th><th className="hidden sm:table-cell">Equipe</th><th className="text-right">Tempo/Dif.</th><th className="text-center">Grid</th>{kind === 'race' && <th className="text-center">Paradas</th>}<th className="text-right">Pts</th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const mine = r.t === c.playerTeamId;
            const team = c.teams[r.t];
            return (
              <tr key={r.d} className={mine ? 'bg-accent/10' : ''}>
                <td className="num font-bold">{r.pos ?? (r.status === 'DSQ' || r.status === 'DNQ' ? r.status : 'NC')}</td>
                <td><span className="inline-flex items-center gap-2"><TeamDot color={team?.color ?? '#555'} color2={team?.color2} /><span className={mine ? 'font-bold' : ''}><span className="sm:hidden">{DRIVERS[r.d].code}</span><span className="hidden sm:inline">{DRIVERS[r.d].name}</span></span>{r.fl && <span title="Volta mais rápida" className="chip bg-[#bf5af2]/20 text-[#d29bff]">VMR</span>}</span></td>
                <td className="hidden sm:table-cell text-muted">{team?.short ?? r.t}</td>
                <td className="num text-right">{r.status === 'FIN' ? r.gap : <span className="text-accent-soft">{r.reason ?? r.gap}</span>}{r.pen ? <span className="text-[#ff9f0a]"> (+{r.pen}s)</span> : ''}</td>
                <td className="num text-center text-muted">{r.grid || '—'}</td>
                {kind === 'race' && <td className="num text-center text-muted">{r.stops}</td>}
                <td className="num text-right font-bold">{r.pts || ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function EventSummary({ c, ev }: { c: Career; ev: EventResult }) {
  return (
    <div className="text-xs text-muted flex flex-wrap gap-x-4 gap-y-1">
      <span>Pole: <b className="text-white">{DRIVERS[ev.pole]?.name}</b></span>
      {ev.fastestLap && <span>Volta mais rápida: <b className="text-white">{DRIVERS[ev.fastestLap.d].name}</b> {fmtLap(ev.fastestLap.time)}</span>}
      <span>Clima: {ev.weather}</span>
      <span>Safety Car: {ev.sc} · VSC: {ev.vsc}</span>
      <span>Vencedor: <b className="text-white">{DRIVERS[ev.race[0].d].name}</b> ({c.teams[ev.race[0].t]?.short})</span>
    </div>
  );
}
