import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { getTrack } from '../../data/tracks';
import { useCareer } from '../App';
import { EventSummary, ResultRows } from '../components/ResultTable';
import { Modal, PageTitle, Panel } from '../components/ui';

export default function Calendar() {
  const c = useCareer();
  const [open, setOpen] = useState<number | null>(null);
  const res = open !== null ? c.results.find((r) => r.round === open) : null;
  return (
    <div className="space-y-4">
      <PageTitle title={`Calendário ${c.year}`} sub={`${c.calendar.length} etapas · calendário histórico`} />
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {c.calendar.map((ev, i) => {
          const t = getTrack(ev.track);
          const r = c.results.find((x) => x.round === i);
          const mine = r?.race.filter((x) => x.t === c.playerTeamId) ?? [];
          const next = i === c.round && c.phase === 'season';
          return (
            <button key={i} disabled={!r} onClick={() => setOpen(i)} className={`panel text-left p-3 ${next ? 'border-accent' : ''} ${r ? 'hover:border-muted' : ''}`}>
              <div className="flex items-center justify-between text-xs text-muted"><span>Etapa {i + 1}{ev.sprint ? ' · Sprint' : ''}</span>{next && <span className="chip bg-accent text-white">PRÓXIMA</span>}{r && <span className="text-[#30d158]">Concluída</span>}</div>
              <div className="font-bold text-lg">{t.flag} {ev.gp}</div>
              <div className="text-xs text-muted">{t.name} · {t.laps} voltas</div>
              {r && (
                <div className="text-sm mt-2">
                  <div>🏆 {DRIVERS[r.race[0].d].name} <span className="text-muted">({c.teams[r.race[0].t]?.short ?? r.race[0].t})</span></div>
                  <div className="text-xs text-muted mt-0.5">Você: {mine.map((m) => `${DRIVERS[m.d].code} ${m.pos ? `${m.pos}º` : 'ABD'}`).join(' · ')}</div>
                </div>
              )}
            </button>
          );
        })}
      </div>
      <Modal open={!!res} onClose={() => setOpen(null)} title={res ? res.gp : ''} wide>
        {res && <Panel pad={false}><div className="p-4 space-y-3"><EventSummary c={c} ev={res} /><ResultRows c={c} rows={res.race} />{res.sprint && <><div className="font-bold">Sprint</div><ResultRows c={c} rows={res.sprint} kind="sprint" /></>}</div></Panel>}
      </Modal>
    </div>
  );
}
