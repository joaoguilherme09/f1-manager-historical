import { getTrack } from '../../data/tracks';
import { championshipPosition, nextEvent } from '../../engine/driverCareer';
import { fullName } from '../../engine/driverCareer/driver';
import { useDC } from '../../store/driverCareer';
import { PageTitle, Panel, Stat } from '../components/ui';
import { DriverTable, Pos, TeamTable, champOf, fmtDate, useDCareer } from './components';

/** Tela da temporada: próximo GP, campeonato, pontos, resultados anteriores e classificações. */
export default function DCDashboard() {
  const dc = useDCareer();
  const setScreen = useDC((s) => s.setScreen);
  const c = champOf(dc);
  const ev = nextEvent(dc);
  const pos = championshipPosition(dc);
  const last = [...dc.rounds].reverse().slice(0, 6);
  const track = ev ? getTrack(ev.track) : null;
  return (
    <div>
      <PageTitle title={`Temporada ${dc.year}`} sub={`${fullName(dc.player)} · ${dc.contract?.teamName ?? ''} · ${dc.category === 'F1' ? 'Fórmula 1' : ev?.category ?? ''}`} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Campeonato" value={`${pos.pos}º`} sub={`de ${pos.field} pilotos`} accent />
        <Stat label="Pontos" value={pos.pts} sub={`${dc.rounds.length} etapa(s) disputada(s)`} />
        <Stat label="Etapa" value={ev ? `${ev.round + 1}/${ev.total}` : '—'} sub={ev ? ev.gp : 'Temporada encerrada'} />
        <Stat label="Vitórias / pódios" value={`${dc.rounds.flatMap((r) => r.sessions).filter((s) => s.kind !== 'quali' && s.pos === 1).length} / ${dc.rounds.flatMap((r) => r.sessions).filter((s) => s.kind !== 'quali' && s.pos && s.pos <= 3).length}`} sub="nesta temporada" />
      </div>
      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-4 mt-4">
        <Panel title="Próximo Grande Prêmio">
          {ev && track ? (
            <div>
              <div className="text-2xl font-black">{ev.flag} {ev.gp}</div>
              <div className="text-sm text-muted">{ev.trackName} · {track.country} · {fmtDate(ev.date)} {ev.date.getUTCFullYear()} (data estimada)</div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-xs">
                <div className="bg-panel2 rounded-lg p-2"><div className="text-muted">Extensão</div><div className="num font-bold">{track.lengthKm.toFixed(3)} km</div></div>
                <div className="bg-panel2 rounded-lg p-2"><div className="text-muted">Ultrapassagem</div><div className="num font-bold">{Math.round(track.overtaking * 100)}/100</div></div>
                <div className="bg-panel2 rounded-lg p-2"><div className="text-muted">Chance de chuva</div><div className="num font-bold">{Math.round(track.rain * 100)}%</div></div>
              </div>
              <button className="btn-primary w-full mt-4" onClick={() => setScreen('race')}>Ir para o fim de semana →</button>
            </div>
          ) : (
            <div>
              <p className="text-sm text-muted">Todas as etapas foram disputadas.</p>
              <button className="btn-primary w-full mt-3" onClick={() => setScreen('offers')}>Ver resumo e propostas →</button>
            </div>
          )}
        </Panel>
        <Panel title="Resultados anteriores">
          {!last.length && <p className="text-sm text-muted">Nenhuma etapa disputada ainda.</p>}
          <div className="space-y-1.5">
            {last.map((r) => (
              <div key={`${r.year}-${r.round}`} className="flex items-center gap-2 bg-panel2 rounded-lg px-3 py-2 text-sm">
                <span className="flex-1 truncate font-semibold">{r.gp}</span>
                {r.sessions.map((s) => <span key={s.label} className="text-xs text-muted" title={s.label}>{s.kind === 'quali' ? 'Q' : s.kind === 'sprint' ? 'S' : 'C'} <Pos pos={s.pos} status={s.status} /></span>)}
                <span className="num font-bold w-10 text-right">{r.points}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <div className="grid lg:grid-cols-2 gap-4 mt-4">
        <Panel title="Classificação de pilotos" right={<button className="btn-ghost btn-sm normal-case" onClick={() => setScreen('standings')}>Completa</button>} pad={false}><div className="px-4 pb-3"><DriverTable c={c} limit={10} /></div></Panel>
        <Panel title="Classificação de equipes" pad={false}><div className="px-4 pb-3"><TeamTable c={c} mine={dc.contract?.teamId} limit={10} /></div></Panel>
      </div>
    </div>
  );
}
