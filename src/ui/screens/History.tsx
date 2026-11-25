import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { useCareer } from '../App';
import { PageTitle, Panel, Stat, ord } from '../components/ui';

export default function History() {
  const c = useCareer();
  const [open, setOpen] = useState<number | null>(null);
  const s = c.stats;
  return (
    <div className="space-y-4">
      <PageTitle title="Histórico da carreira" sub={`${c.name} · iniciada em ${c.startYear}`} />
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <Stat label="GPs" value={s.races} /><Stat label="Vitórias" value={s.wins} /><Stat label="Pódios" value={s.podiums} />
        <Stat label="Poles" value={s.poles} /><Stat label="Títulos pilotos" value={s.titles} accent={s.titles > 0} /><Stat label="Títulos construtores" value={s.cTitles} accent={s.cTitles > 0} />
      </div>
      {!c.history.length && <Panel title="Temporadas"><p className="text-sm text-muted">As temporadas concluídas aparecerão aqui.</p></Panel>}
      <div className="space-y-2">
        {[...c.history].reverse().map((h) => (
          <div key={h.year} className="panel">
            <button className="w-full text-left p-4 flex flex-wrap items-center gap-3" onClick={() => setOpen(open === h.year ? null : h.year)}>
              <div className="num text-2xl font-black w-16">{h.year}</div>
              <div className="flex-1 min-w-[200px]">
                <div className="font-bold">{h.teamName}: {ord(h.playerPos)} nos construtores ({h.playerPoints} pts) {h.playerPos <= h.objective ? <span className="chip bg-[#30d158]/15 text-[#30d158]">objetivo cumprido</span> : <span className="chip bg-accent/15 text-accent-soft">objetivo {ord(h.objective)}</span>}</div>
                <div className="text-xs text-muted">Campeão: {DRIVERS[h.champion.d]?.name} ({h.champion.team}) · Construtores: {h.constructorChampion.name} · Suas vitórias: {h.playerWins} · Pódios: {h.playerPodiums}</div>
              </div>
              <span className="text-muted">{open === h.year ? '▲' : '▼'}</span>
            </button>
            {open === h.year && (
              <div className="px-4 pb-4 grid md:grid-cols-3 gap-4 text-sm">
                <div><div className="text-xs text-muted mb-1">Pilotos</div>{h.drivers.slice(0, 10).map((d, i) => <div key={d.d} className="flex justify-between"><span>{i + 1}. {DRIVERS[d.d]?.name}</span><span className="num">{d.pts}</span></div>)}</div>
                <div><div className="text-xs text-muted mb-1">Construtores</div>{h.constructors.map((t, i) => <div key={t.t} className={`flex justify-between ${t.t === h.teamId ? 'text-accent-soft font-bold' : ''}`}><span>{i + 1}. {t.name}</span><span className="num">{t.pts}</span></div>)}</div>
                <div><div className="text-xs text-muted mb-1">Vencedores</div>{h.winners.map((w, i) => <div key={i} className="flex justify-between gap-2"><span className="truncate">{w.gp}</span><span className="text-muted truncate">{DRIVERS[w.d]?.code}</span></div>)}</div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
