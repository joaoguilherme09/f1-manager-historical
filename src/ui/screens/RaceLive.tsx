import { useEffect, useRef, useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { getRegs } from '../../data/regulations';
import { getTrack } from '../../data/tracks';
import { fmtLap, requestPit, setAuto, setMode, stepLap, tyreModel, tyreWearPct } from '../../engine/race';
import type { Compound, DriveMode, RaceState } from '../../engine/types';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import TeamOrdersPanel from '../components/TeamOrdersPanel';
import TrackMap, { type MapCar } from '../components/TrackMap';
import { Panel, TeamDot, Tyre } from '../components/ui';

const SPEEDS = [0.5, 0.75, 1, 2, 4, 8];

export default function RaceLive({ race, onFinish }: { race: RaceState; onFinish: () => void }) {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), saveNow = useGame((s) => s.saveNow);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [phase, setPhase] = useState(0);
  const [interval, setIntervalMode] = useState(false);
  const phaseRef = useRef(0);
  const track = getTrack(race.track);
  const regs = getRegs(c.year);
  const tm = tyreModel(regs, track);
  const lapMs = 1500 / speed;

  // avanço das voltas
  useEffect(() => {
    if (!playing || race.finished) return;
    if (race.pausedFor) { setPlaying(false); return; }
    const id = setInterval(() => {
      mutate((cc) => { const r = cc.weekend?.race; if (r && !r.finished && !r.pausedFor) stepLap(cc, r); }, { save: false });
    }, lapMs);
    return () => clearInterval(id);
  }, [playing, lapMs, race.finished, race.pausedFor, mutate]);

  useEffect(() => { if (race.pausedFor || race.finished) { setPlaying(false); void saveNow(); } }, [race.pausedFor, race.finished, saveNow]);

  // animação no mapa
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const loop = (t: number) => {
      phaseRef.current = (phaseRef.current + (t - last) / lapMs) % 1;
      last = t;
      setPhase(phaseRef.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, lapMs]);

  const running = race.order.map((d) => race.cars.find((x) => x.d === d)!);
  const leader = running.find((x) => x.status === 'run');
  const lapRef = race.leaderLapTime || race.baseLap;
  const mapCars: MapCar[] = running.filter((x) => x.status === 'run').map((x) => ({
    id: x.d, frac: phase - (x.cum - (leader?.cum ?? 0)) / lapRef, color: c.teams[x.t].color, color2: c.teams[x.t].color2,
    label: x.k.player ? DRIVERS[x.d].code : undefined, player: x.k.player,
  }));
  const mine = race.cars.filter((x) => x.k.player);
  const comps: Compound[] = [...regs.dryCompounds, 'I', 'W'];

  const resume = () => { mutate((cc) => { if (cc.weekend?.race) cc.weekend.race.pausedFor = null; }, { save: false }); setPlaying(true); };
  const toEnd = () => mutate((cc) => { const r = cc.weekend?.race; if (!r) return; let g = 0; while (!r.finished && g++ < 200) { r.pausedFor = null; stepLap(cc, r); } r.pausedFor = null; });

  const gapText = (i: number) => {
    const x = running[i];
    if (x.status !== 'run') return x.status === 'dsq' ? 'DSQ' : 'ABD';
    if (!leader || x.d === leader.d) return 'Líder';
    const ref = interval ? running[i - 1] : leader;
    const g = x.cum - (ref?.cum ?? x.cum);
    const down = Math.floor((x.cum - leader.cum) / (lapRef * 1.02));
    if (!interval && down > 0) return `+${down}V`;
    return `+${g.toFixed(1)}`;
  };
  const wet = race.wetness;

  return (
    <div className="space-y-3">
      <div className="panel p-3 flex flex-wrap items-center gap-3">
        <div className="num text-2xl font-black">V {race.lap}<span className="text-muted text-base">/{race.totalLaps}</span></div>
        <div className="flex flex-wrap gap-2 text-xs">
          {race.red && <span className="chip bg-[#ff3b30] text-white pulse">BANDEIRA VERMELHA</span>}
          {!race.red && race.sc && <span className={`chip ${race.sc.type === 'SC' ? 'bg-[#ffd60a] text-black' : 'bg-[#ffd60a]/25 text-[#ffd60a]'} pulse`}>{race.sc.type === 'SC' ? 'SAFETY CAR' : 'VIRTUAL SC'}</span>}
          <span className="chip bg-panel2">{wet >= 0.7 ? '🌧️ Chuva forte' : wet >= 0.3 ? '🌧️ Molhado' : wet >= 0.12 ? '🌦️ Úmido' : race.rain > 0 ? '🌦️ Garoa' : '☀️ Seco'} · pista {Math.round(wet * 100)}%</span>
          {race.kind === 'sprint' && <span className="chip bg-accent/20 text-accent-soft">SPRINT</span>}
        </div>
        <div className="flex-1" />
        {!race.finished ? (
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-primary min-w-[110px]" onClick={() => (playing ? setPlaying(false) : race.pausedFor ? resume() : setPlaying(true))}>{playing ? '⏸ Pausar' : race.lap === 0 ? '▶ Largada' : '▶ Continuar'}</button>
            <div className="flex rounded-lg overflow-hidden border border-line">
              {SPEEDS.map((s) => <button key={s} onClick={() => setSpeed(s)} className={`px-3 min-h-[40px] text-sm font-bold ${speed === s ? 'bg-accent' : 'bg-panel2 text-muted'}`}>{s.toLocaleString('pt-BR')}x</button>)}
            </div>
            <button className="btn-ghost" onClick={toEnd}>⏭ Até o fim</button>
          </div>
        ) : <button className="btn-primary" onClick={onFinish}>Ver resultado final →</button>}
      </div>

      {race.pausedFor && !race.finished && (
        <div className="panel border-[#ffd60a] p-3 flex flex-wrap items-center gap-3">
          <span className="text-xl">⚠️</span>
          <div className="flex-1 min-w-[200px]"><div className="font-bold">Decisão estratégica</div><div className="text-sm text-muted">{race.pausedFor}</div></div>
          <button className="btn-primary" onClick={resume}>Retomar corrida</button>
        </div>
      )}

      <div className="grid xl:grid-cols-[1fr_430px] gap-3">
        <div className="space-y-3 min-w-0">
          <div className="grid md:grid-cols-2 gap-3">
            {mine.map((x) => {
              const pos = running.findIndex((r) => r.d === x.d) + 1;
              const wear = tyreWearPct(tm, x.tyre, x.tyreAge);
              return (
                <div key={x.d} className="panel p-3">
                  <div className="flex items-center gap-2">
                    <span className="num text-xl font-black w-9">P{x.status === 'run' ? pos : '—'}</span>
                    <div className="min-w-0 flex-1"><div className="font-bold truncate">{DRIVERS[x.d].name}</div><div className="text-xs text-muted">Última {fmtLap(x.lastLap)} · Melhor {fmtLap(x.bestLap)}</div></div>
                    <Tyre c={x.tyre} age={x.tyreAge} colors={regs.compoundColors} />
                  </div>
                  {x.status !== 'run' ? <div className="mt-2 text-sm text-accent-soft">Fora da prova: {x.reason}</div> : (
                    <>
                      <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
                        <div><div className="text-muted">Desgaste</div><div className={`num font-bold ${wear > 80 ? 'text-accent-soft' : ''}`}>{wear}%</div></div>
                        <div><div className="text-muted">Combustível</div><div className="num font-bold">{x.fuel.toFixed(1)} kg</div></div>
                        <div><div className="text-muted">Paradas</div><div className="num font-bold">{x.stops}{x.damage ? ' ⚠️' : ''}</div></div>
                      </div>
                      <div className="mt-2 text-xs text-muted">Plano: {x.plan.length ? x.plan.map((l, i) => `V${l} → ${regs.compoundNames[x.planTyres[i]] ?? '?'}`).join(' · ') : 'sem paradas previstas'}{x.auto ? ' (engenheiro)' : ' (manual)'}</div>
                      <div className="mt-2 grid grid-cols-3 gap-1">
                        {(['push', 'normal', 'save'] as DriveMode[]).map((m) => (
                          <button key={m} onClick={() => mutate((cc) => setMode(cc.weekend!.race!, x.d, m), { save: false })} className={`btn-sm btn ${x.mode === m ? 'bg-accent' : 'bg-panel2 border border-line text-muted'}`}>{m === 'push' ? 'Atacar' : m === 'normal' ? 'Normal' : 'Poupar'}</button>
                        ))}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1">
                        <span className="text-xs text-muted mr-1">Box:</span>
                        {comps.map((cp) => (
                          <button key={cp} onClick={() => mutate((cc) => requestPit(cc.weekend!.race!, x.d, x.pitRequest === cp ? null : cp), { save: false })} className={`rounded-full p-0.5 ${x.pitRequest === cp ? 'ring-2 ring-white' : ''}`} title={`Parar e colocar ${regs.compoundNames[cp]}`}><Tyre c={cp} size={30} colors={regs.compoundColors} /></button>
                        ))}
                        <label className="ml-auto text-xs inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" className="accent-[#e10600] w-4 h-4" checked={x.auto} onChange={(e) => mutate((cc) => setAuto(cc.weekend!.race!, x.d, e.target.checked), { save: false })} />Engenheiro decide</label>
                      </div>
                      {x.pitRequest && <div className="text-xs text-[#ffd60a] mt-1">Parada agendada para o fim desta volta: {regs.compoundNames[x.pitRequest]}.</div>}
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <TeamOrdersPanel race={race} />
          <div className="panel p-2"><TrackMap seed={track.seed} trackId={track.id} cars={mapCars} sc={race.red ? 'RED' : race.sc?.type} className="w-full max-h-[340px]" /></div>
          <Panel title="Direção de prova">
            <ul className="space-y-1 max-h-64 overflow-y-auto text-sm">
              {[...race.events].reverse().slice(0, 60).map((e, i) => (
                <li key={i} className={`flex gap-2 ${e.type === 'radio' ? 'text-[#64b5ff] font-semibold' : e.player ? 'text-white font-semibold' : 'text-muted'}`}>
                  <span className="num text-xs w-8 shrink-0 pt-0.5">V{e.lap}</span>
                  <span>{e.type === 'red' ? '🟥 ' : e.type === 'sc' || e.type === 'vsc' ? '🟨 ' : e.type === 'dnf' ? '🛑 ' : e.type === 'crash' ? '💥 ' : e.type === 'pit' ? '🔧 ' : e.type === 'penalty' ? '⚖️ ' : e.type === 'weather' ? '🌧️ ' : e.type === 'overtake' ? '↗ ' : e.type === 'flag' ? '🏁 ' : ''}{e.text}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        <Panel title="Cronometragem" pad={false} right={<button className="btn-ghost btn-sm" onClick={() => setIntervalMode(!interval)}>{interval ? 'Intervalo' : 'Para o líder'}</button>}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <tbody>
                {running.map((x, i) => (
                  <tr key={x.d} className={x.k.player ? 'bg-accent/15' : x.status !== 'run' ? 'opacity-50' : ''}>
                    <td className="num font-bold w-7">{x.status === 'run' ? i + 1 : '—'}</td>
                    <td><span className="inline-flex items-center gap-2"><TeamDot color={c.teams[x.t].color} color2={c.teams[x.t].color2} /><span className="font-semibold">{DRIVERS[x.d].code}</span>{x.inPitThisLap && <span className="chip bg-[#0a84ff]/25 text-[#64b5ff]">BOX</span>}{x.penalty ? <span className="chip bg-[#ff9f0a]/20 text-[#ff9f0a]">+{x.penalty}s</span> : null}</span></td>
                    <td className="num text-right">{gapText(i)}</td>
                    <td><Tyre c={x.tyre} size={20} age={x.tyreAge} colors={regs.compoundColors} /></td>
                    <td className="num text-center text-muted">{x.stops}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
