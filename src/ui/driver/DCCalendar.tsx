import { getTrack } from '../../data/tracks';
import { eventDate } from '../../engine/driverCareer';
import { PLAYER_ID } from '../../engine/driverCareer/driver';
import { PageTitle, Panel } from '../components/ui';
import { Pos, champOf, fmtDate, nameOf, useDCareer } from './components';

/** Calendário da temporada com o resultado do piloto em cada etapa disputada. */
export default function DCCalendar() {
  const dc = useDCareer();
  const c = champOf(dc);
  return (
    <div>
      <PageTitle title="Calendário" sub={`${c.calendar.length} etapas em ${dc.year}${dc.category === 'F1' ? '' : ' · etapas junto aos GPs da F1 (seleção do jogo)'}`} />
      <Panel pad={false}>
        <div className="divide-y divide-line/60">
          {c.calendar.map((ev, i) => {
            const t = getTrack(ev.track);
            const rec = dc.rounds.find((r) => r.round === i);
            const res = c.results.find((r) => r.round === i);
            const winner = res?.race.find((r) => r.pos === 1);
            const cur = i === c.round && dc.phase === 'season';
            return (
              <div key={i} className={`flex items-center gap-3 px-4 py-3 ${cur ? 'bg-accent/10' : ''}`}>
                <span className="num text-muted w-6">{i + 1}</span>
                <span className="text-xl">{t.flag}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold truncate">{ev.gp}{cur ? <span className="chip bg-accent text-white ml-2">PRÓXIMA</span> : null}</div>
                  <div className="text-[11px] text-muted truncate">{t.name} · {fmtDate(eventDate(dc, i))}{winner ? ` · vencedor${dc.category === 'F1' ? '' : ' da corrida principal'}: ${winner.d === PLAYER_ID ? 'VOCÊ' : nameOf(winner.d)}` : ''}</div>
                </div>
                <div className="flex gap-2 text-xs">
                  {rec?.sessions.map((s) => <span key={s.label} className="text-muted">{s.kind === 'quali' ? 'Q' : s.kind === 'sprint' ? 'S' : 'C'} <Pos pos={s.pos} status={s.status} /></span>)}
                </div>
                {rec && <span className="num font-bold w-8 text-right">{rec.points}</span>}
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
