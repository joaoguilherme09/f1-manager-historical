import { DRIVERS } from '../../data/drivers';
import { getRegs } from '../../data/regulations';
import { getTrack } from '../../data/tracks';
import { capRemaining, computeAttrs, overallScore, PART_NAME } from '../../engine/car';
import { raceFinance, standings } from '../../engine/career';
import { simulateWeekend } from '../../engine/flow';
import { ratingsOf, teamDrivers } from '../../engine/people';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { openPaddock } from './Paddock';
import { MOMENT_LABEL } from '../../engine/paddock/interviews';
import CarSvg from '../components/CarSvg';
import TrackMap from '../components/TrackMap';
import { Meter, Panel, Rating, Stat, TeamDot, fmtM, ord } from '../components/ui';

export default function HQ() {
  const c = useCareer();
  const setScreen = useGame((s) => s.setScreen), mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  const team = c.teams[c.playerTeamId];
  const ev = c.calendar[c.round];
  const track = ev ? getTrack(ev.track) : null;
  const st = standings(c);
  const pos = st.constructors.findIndex((x) => x.t === c.playerTeamId) + 1;
  const scores = c.teamOrder.map((t) => ({ t, s: overallScore(computeAttrs(c.teams[t], c.year)) })).sort((a, b) => b.s - a.s);
  const carRank = scores.findIndex((x) => x.t === c.playerTeamId) + 1;
  const fin = raceFinance(c, team);
  const cap = capRemaining(c, team);
  const drivers = teamDrivers(c, c.playerTeamId);
  const regs = getRegs(c.year);

  const quick = () => {
    const err = mutate((cc) => simulateWeekend(cc));
    if (err) toast(err, 'err'); else toast(`${ev.gp} simulado. Veja o resultado no calendário.`, 'ok');
  };

  return (
    <div className="space-y-4">
      {c.pendingMessage && <div className="panel border-accent p-3 text-sm">{c.pendingMessage}</div>}
      {c.paddock?.conference && (
        <button onClick={() => openPaddock(setScreen, 'entrevistas')} className="w-full panel border-[#0a84ff] p-3 text-left text-sm flex items-center gap-3 hover:bg-panel2">
          <span className="text-xl">🎙️</span><span className="flex-1"><b>{MOMENT_LABEL[c.paddock.conference.moment]}</b> · a imprensa quer falar com você.</span><span>Responder →</span>
        </button>
      )}
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4">
        {ev && track && (
          <section className="panel overflow-hidden relative">
            <div className="absolute inset-0 stripe opacity-40 pointer-events-none" />
            <div className="relative p-4 grid sm:grid-cols-[1fr_260px] gap-3 items-center">
              <div>
                <div className="text-xs text-accent font-black tracking-widest">PRÓXIMA ETAPA · {c.round + 1}/{c.calendar.length}</div>
                <h2 className="text-2xl sm:text-3xl font-black leading-tight">{track.flag} {ev.gp}</h2>
                <div className="text-sm text-muted">{track.name} · {ev.sprint ? 'Fim de semana com Sprint · ' : ''}{track.laps} voltas · {track.lengthKm.toFixed(3)} km</div>
                <div className="flex flex-wrap gap-2 mt-3 text-[11px]">
                  <span className="chip bg-panel2">Motor {Math.round(track.power * 100)}%</span>
                  <span className="chip bg-panel2">Downforce {Math.round(track.downforce * 100)}%</span>
                  <span className="chip bg-panel2">Desgaste {track.tyreWear >= 1.15 ? 'alto' : track.tyreWear <= 0.85 ? 'baixo' : 'médio'}</span>
                  <span className="chip bg-panel2">Ultrapassagem {track.overtaking >= 0.6 ? 'fácil' : track.overtaking <= 0.25 ? 'difícil' : 'média'}</span>
                  {track.street && <span className="chip bg-panel2">Circuito de rua</span>}
                </div>
                <div className="flex flex-wrap gap-2 mt-4">
                  <button className="btn-primary" onClick={() => setScreen('weekend')}>{c.weekend ? 'Continuar fim de semana' : 'Ir para o fim de semana'} →</button>
                  {!c.weekend && <button className="btn-ghost" onClick={quick}>Simular GP rapidamente</button>}
                </div>
              </div>
              <TrackMap seed={track.seed} trackId={track.id} className="w-full max-h-48" />
            </div>
          </section>
        )}
        <Panel title="Diretoria">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Objetivo" value={ord(c.board.objective)} sub="Construtores" />
            <Stat label="Posição atual" value={ord(pos)} sub={`${st.constructors[pos - 1]?.pts ?? 0} pts`} accent={pos <= c.board.objective} />
          </div>
          <div className="mt-3"><Meter label="Satisfação da diretoria" value={c.board.satisfaction} color={c.board.satisfaction >= 55 ? '#30d158' : c.board.satisfaction >= 35 ? '#ffd60a' : '#ff453a'} /></div>
          <p className="text-xs text-muted mt-2">{c.difficulty === 'facil' ? 'No modo Fácil você não é demitido.' : 'Ficar muito abaixo do objetivo com a diretoria insatisfeita pode custar seu cargo no fim do ano.'}</p>
        </Panel>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Saldo" value={fmtM(team.balance)} sub={`Por GP: +${fin.income.toFixed(1)} / −${fin.expense.toFixed(1)}`} />
        <Stat label="Carro no grid" value={ord(carRank)} sub={`Nota ${scores[carRank - 1].s.toFixed(1)}`} />
        <Stat label={cap !== null ? 'Teto restante' : 'Era'} value={cap !== null ? fmtM(cap) : regs.engineType === 'V8' ? 'V8' : 'Híbrida'} sub={cap !== null ? `Teto ${regs.budgetCap} mi` : regs.engineLabel} />
        <Stat label="Carreira" value={`${c.stats.wins} V · ${c.stats.podiums} P`} sub={`${c.stats.races} GPs · ${c.stats.titles} títulos`} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title={`${team.chassis} · ${team.engineLabel}`} right={<button className="btn-ghost btn-sm" onClick={() => setScreen('car')}>P&D</button>}>
          <CarSvg year={c.year} teamId={team.id} color={team.color} color2={team.color2} className="w-full" />
          {team.projects.length ? (
            <ul className="text-sm space-y-1 mt-2">
              {team.projects.map((p) => <li key={p.id} className="flex justify-between"><span>{PART_NAME[p.part]}</span><span className="text-muted">{p.remaining} GP(s)</span></li>)}
            </ul>
          ) : <p className="text-sm text-muted mt-2">Nenhum projeto em andamento. Desenvolva o carro para não ficar para trás!</p>}
        </Panel>
        <Panel title="Seus pilotos" right={<button className="btn-ghost btn-sm" onClick={() => setScreen('drivers')}>Ver</button>}>
          <div className="space-y-2">
            {drivers.map((d) => {
              const r = ratingsOf(c, d);
              const s = st.drivers.find((x) => x.d === d);
              return (
                <div key={d} className="flex items-center gap-3 bg-panel2 rounded-lg p-3">
                  <div className="text-2xl">{DRIVERS[d].nat}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold truncate">{DRIVERS[d].name}</div>
                    <div className="text-xs text-muted">{ord(st.drivers.findIndex((x) => x.d === d) + 1)} no campeonato · {s?.pts ?? 0} pts · contrato até {c.drivers[d].contractEnd}</div>
                  </div>
                  <Rating v={r.overall} />
                </div>
              );
            })}
            {drivers.length < 2 && <button className="btn-primary w-full" onClick={() => setScreen('market')}>Contratar piloto (vaga aberta)</button>}
          </div>
        </Panel>
        <Panel title="Campeonato" right={<button className="btn-ghost btn-sm" onClick={() => setScreen('standings')}>Completo</button>}>
          <table className="tbl"><tbody>
            {st.drivers.slice(0, 5).map((d, i) => (
              <tr key={d.d} className={c.drivers[d.d]?.teamId === c.playerTeamId ? 'text-accent-soft' : ''}>
                <td className="w-6 num">{i + 1}</td><td><span className="inline-flex items-center gap-2"><TeamDot color={c.teams[d.t]?.color ?? '#555'} />{DRIVERS[d.d].name}</span></td><td className="num text-right">{d.pts}</td>
              </tr>
            ))}
          </tbody></table>
          <div className="h-2" />
          <table className="tbl"><tbody>
            {st.constructors.slice(0, 5).map((t, i) => (
              <tr key={t.t} className={t.t === c.playerTeamId ? 'text-accent-soft' : ''}>
                <td className="w-6 num">{i + 1}</td><td><span className="inline-flex items-center gap-2"><TeamDot color={c.teams[t.t].color} />{c.teams[t.t].name}</span></td><td className="num text-right">{t.pts}</td>
              </tr>
            ))}
          </tbody></table>
        </Panel>
      </div>

      <Panel title="Últimas notícias" right={<button className="btn-ghost btn-sm" onClick={() => setScreen('news')}>Todas</button>}>
        <ul className="space-y-2">
          {c.news.slice(0, 6).map((n) => (
            <li key={n.id} className="text-sm flex gap-2"><span className={n.type === 'good' ? 'text-[#30d158]' : n.type === 'bad' || n.type === 'board' ? 'text-accent-soft' : 'text-muted'}>●</span><span>{n.text}</span></li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
