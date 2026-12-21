import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { eventRegs } from '../../engine/tyres';
import { getTrack } from '../../data/tracks';
import { beginWeekend, completeRaceSession, doPractice, doQualiSession, startRaceSession } from '../../engine/flow';
import { ratingsOf, teamDrivers } from '../../engine/people';
import { isDrivable } from '../../engine/arcade/circuit';
import { useArcade } from '../../store/arcade';
import type { Career } from '../../engine/types';
import { fmtLap, runToEnd, tyreModel } from '../../engine/race';
import type { Compound } from '../../engine/types';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { EventSummary, ResultRows } from '../components/ResultTable';
import TrackMap, { hasRealLayout } from '../components/TrackMap';
import { PageTitle, Panel, TeamDot, Tyre } from '../components/ui';
import RaceLive from './RaceLive';

const PROGRAMS = {
  setup: { name: 'Acerto do carro', desc: 'Melhora o ritmo na classificação e na corrida.' },
  longrun: { name: 'Simulação de corrida', desc: 'Entende a degradação: pneus duram mais e você vê a previsão de desgaste.' },
  quali: { name: 'Simulação de classificação', desc: 'Volta lançada mais forte no sábado.' },
} as const;

export default function Weekend() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast), setScreen = useGame((s) => s.setScreen);
  const [lastRound, setLastRound] = useState<number | null>(null);
  const w = c.weekend;

  if (lastRound !== null && !w) {
    const ev = c.results.find((r) => r.round === lastRound);
    if (ev) {
      const mine = ev.race.filter((r) => r.t === c.playerTeamId);
      return (
        <div className="space-y-4">
          <PageTitle title={`🏁 ${ev.gp}`} sub={`Resultado final · Etapa ${ev.round + 1}`} right={<button className="btn-primary" onClick={() => { setLastRound(null); setScreen(c.phase === 'season' ? 'hq' : 'season'); }}>{c.phase === 'season' ? 'Voltar à sede' : 'Encerrar temporada'} →</button>} />
          <div className="grid sm:grid-cols-3 gap-3">
            {ev.race.slice(0, 3).map((r, i) => (
              <div key={r.d} className={`panel p-4 ${i === 0 ? 'border-[#ffd60a]' : ''}`}>
                <div className="text-3xl font-black num">{i + 1}º</div>
                <div className="font-bold">{DRIVERS[r.d].nat} {DRIVERS[r.d].name}</div>
                <div className="text-sm text-muted">{c.teams[r.t]?.name} · {r.gap}</div>
              </div>
            ))}
          </div>
          <Panel title="Sua equipe">
            <div className="flex flex-wrap gap-4 text-sm">{mine.map((r) => <span key={r.d}><b>{DRIVERS[r.d].name}</b>: {r.pos ? `${r.pos}º` : r.reason} {r.pts ? `(+${r.pts} pts)` : ''}</span>)}</div>
          </Panel>
          <Panel title="Classificação da corrida"><EventSummary c={c} ev={ev} /><div className="h-2" /><ResultRows c={c} rows={ev.race} /></Panel>
          {ev.sprint && <Panel title="Sprint"><ResultRows c={c} rows={ev.sprint} kind="sprint" /></Panel>}
        </div>
      );
    }
  }

  if (c.phase !== 'season') return <Panel title="Temporada encerrada"><button className="btn-primary" onClick={() => setScreen('season')}>Ver resumo da temporada</button></Panel>;
  const ev = c.calendar[c.round];
  const track = getTrack(ev.track);
  const regs = eventRegs(c.year, c.round);

  if (!w) {
    const drivers = teamDrivers(c, c.playerTeamId);
    return (
      <div className="space-y-4">
        <PageTitle title={`${track.flag} ${ev.gp}`} sub={`${track.name} · Etapa ${c.round + 1}/${c.calendar.length}`} />
        <div className="panel p-4 grid md:grid-cols-[1fr_320px] gap-4 items-center">
          <div>
            <p className="text-muted">Formato: Treinos livres → Classificação (Q1/Q2/Q3){ev.sprint ? ' → Sprint' : ''} → Corrida de {track.laps} voltas.</p>
            {drivers.length < 2 && <p className="text-accent-soft mt-2">Você precisa de dois pilotos para correr. Contrate no Mercado.</p>}
            <button className="btn-primary mt-4" disabled={drivers.length < 2} onClick={() => { const e = mutate((cc) => beginWeekend(cc)); if (e) toast(e, 'err'); }}>Começar o fim de semana</button>
            {drivers.length < 2 && <button className="btn-ghost mt-4 ml-2" onClick={() => setScreen('market')}>Ir ao mercado</button>}
          </div>
          <TrackMap seed={track.seed} trackId={track.id} className="w-full" />
        </div>
      </div>
    );
  }

  const stages = ['practice', 'quali', ...(ev.sprint ? ['sprint'] : []), 'race'];
  const stageName: Record<string, string> = { practice: 'Treinos livres', quali: 'Classificação', sprint: 'Sprint', race: 'Corrida', done: 'Resultado' };
  const curIdx = stages.indexOf(w.stage);
  const drivers = teamDrivers(c, c.playerTeamId);
  const tm = tyreModel(regs, track);
  const knowledge = Math.max(0, ...drivers.map((d) => w.practice.tyreKnow[d] ?? 0));

  const finishSession = () => {
    const round = c.round;
    mutate((cc) => completeRaceSession(cc));
    if (!useGame.getState().career!.weekend) setLastRound(round);
  };
  const quickRace = () => {
    const round = c.round;
    mutate((cc) => { if (!cc.weekend!.race) startRaceSession(cc); runToEnd(cc, cc.weekend!.race!); completeRaceSession(cc); });
    if (!useGame.getState().career!.weekend) setLastRound(round);
  };

  return (
    <div className="space-y-4">
      <PageTitle title={`${track.flag} ${ev.gp}`} sub={`${track.name} · ${track.laps} voltas · Etapa ${c.round + 1}/${c.calendar.length}`} />
      <div className="flex flex-wrap gap-2">
        {stages.map((s, i) => (
          <div key={s} className={`chip text-sm px-3 py-1.5 ${i === curIdx ? 'bg-accent text-white' : i < curIdx ? 'bg-panel2 text-[#30d158]' : 'bg-panel2 text-muted'}`}>{i < curIdx ? '✓ ' : `${i + 1}. `}{stageName[s]}</div>
        ))}
        <div className="flex-1" />
        <div className="flex flex-wrap gap-1 text-xs">{w.forecast.map((f) => <span key={f.session} className="chip bg-panel2">{f.session}: {f.rainChance >= 0.5 ? '🌧️' : f.rainChance >= 0.2 ? '🌦️' : '☀️'} {Math.round(f.rainChance * 100)}%</span>)}</div>
      </div>

      {w.stage === 'practice' && (
        <div className="grid lg:grid-cols-[1fr_320px] gap-4">
          <Panel title="Programa de treinos por piloto">
            <div className="space-y-4">
              {drivers.map((d) => (
                <div key={d}>
                  <div className="font-bold mb-2">{DRIVERS[d].nat} {DRIVERS[d].name}</div>
                  <div className="grid sm:grid-cols-3 gap-2">
                    {(Object.keys(PROGRAMS) as (keyof typeof PROGRAMS)[]).map((p) => (
                      <button key={p} onClick={() => mutate((cc) => { cc.weekend!.practice.programs[d] = p; }, { save: false })} className={`rounded-lg p-3 text-left border ${w.practice.programs[d] === p ? 'border-accent bg-accent/10' : 'border-line bg-panel2'}`}>
                        <div className="font-bold text-sm">{PROGRAMS[p].name}</div><div className="text-[11px] text-muted">{PROGRAMS[p].desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <button className="btn-primary" onClick={() => mutate((cc) => doPractice(cc))}>Simular treinos livres</button>
              {isDrivable(ev.track) && <button className="btn-ghost" onClick={() => openArcade(c)} title="Treino pilotado com o seu carro atual. Nesta etapa os tempos não alteram o fim de semana.">🕹️ Pilotar pessoalmente (beta)</button>}
            </div>
          </Panel>
          <Panel title="Circuito"><TrackMap seed={track.seed} trackId={track.id} className="w-full" /><p className="text-xs text-muted mt-2">{hasRealLayout(track.id) ? 'Traçado oficial.' : 'Traçado esquemático.'} Exigência: motor {Math.round(track.power * 100)}%, downforce {Math.round(track.downforce * 100)}%.</p></Panel>
        </div>
      )}

      {w.practice.done && w.stage !== 'race' && w.stage !== 'sprint' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Panel title="Resultado dos treinos">
            <div className="grid grid-cols-3 gap-2 text-center text-xs mb-3">
              {drivers.map((d) => (
                <div key={d} className="col-span-3 grid grid-cols-4 gap-2 items-center bg-panel2 rounded-lg p-2">
                  <div className="text-left font-semibold truncate">{DRIVERS[d].code}</div>
                  <div><div className="text-muted">Acerto</div><b className="num">{Math.round((w.practice.setup[d] ?? 0) * 100)}%</b></div>
                  <div><div className="text-muted">Pneus</div><b className="num">{Math.round((w.practice.tyreKnow[d] ?? 0) * 100)}%</b></div>
                  <div><div className="text-muted">Quali</div><b className="num">{Math.round((w.practice.qualiPrep[d] ?? 0) * 100)}%</b></div>
                </div>
              ))}
            </div>
            <div className="text-xs text-muted mb-1">Previsão de vida útil dos pneus (antes da queda brusca):</div>
            <div className="flex flex-wrap gap-3">
              {regs.dryCompounds.map((cp) => (
                <span key={cp} className="inline-flex items-center gap-2 text-sm"><Tyre c={cp} regs={regs} />{knowledge >= 0.45 ? <span className="num">~{Math.round(tm.cliff[cp])} voltas</span> : <span className="text-muted">faça simulação de corrida</span>}</span>
              ))}
            </div>
          </Panel>
          <Panel title="Tempos dos treinos (top 10)">
            <table className="tbl"><tbody>
              {w.practice.times.slice(0, 10).map((t, i) => (
                <tr key={t.d} className={c.drivers[t.d].teamId === c.playerTeamId ? 'bg-accent/10' : ''}><td className="num w-6">{i + 1}</td><td><span className="inline-flex items-center gap-2"><TeamDot color={c.teams[c.drivers[t.d].teamId!].color} />{DRIVERS[t.d].name}</span></td><td className="num text-right">{fmtLap(t.time)}</td></tr>
              ))}
            </tbody></table>
          </Panel>
        </div>
      )}

      {w.stage === 'quali' && <Quali />}

      {(w.stage === 'sprint' || w.stage === 'race') && (
        w.race ? <RaceLive race={w.race} onFinish={finishSession} /> : (
          <div className="grid lg:grid-cols-[1fr_360px] gap-4">
            <Panel title={w.stage === 'sprint' ? `Grid da Sprint (${ev.sprintLaps} voltas)` : 'Grid de largada'}>
              <GridList grid={w.stage === 'sprint' ? w.quali.grid : w.raceGrid ?? w.quali.grid} />
            </Panel>
            <Panel title={w.stage === 'sprint' ? 'Sprint' : 'Corrida'}>
              {w.sprintResult && w.stage === 'race' && <p className="text-sm text-muted mb-2">O grid da corrida foi definido pela Sprint (vencedor: {DRIVERS[w.sprintResult[0].d].name}).</p>}
              <p className="text-sm text-muted">{c.simMode === 'hibrido' ? 'Acompanhe volta a volta: defina ritmo, chame para o box e reaja a Safety Car e chuva. O jogo pausa sozinho nos momentos decisivos.' : 'Modo rápido: o engenheiro conduz a estratégia.'}</p>
              {regs.dryCompounds.length && w.stage === 'race' && <p className="text-xs text-muted mt-2">Regra: em corrida seca, cada piloto deve usar pelo menos dois compostos secos diferentes.</p>}
              <div className="flex flex-wrap gap-2 mt-4">
                <button className="btn-primary" onClick={() => mutate((cc) => startRaceSession(cc))}>{c.simMode === 'hibrido' ? 'Ir para o grid' : 'Iniciar'} →</button>
                <button className="btn-ghost" onClick={quickRace}>Simular {w.stage === 'sprint' ? 'sprint' : 'corrida'} instantaneamente</button>
              </div>
            </Panel>
          </div>
        )
      )}
    </div>
  );
}

function GridList({ grid }: { grid: string[] }) {
  const c = useCareer();
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1">
      {grid.map((d, i) => (
        <div key={d} className={`flex items-center gap-2 text-sm py-1 px-2 rounded ${c.drivers[d].teamId === c.playerTeamId ? 'bg-accent/15' : ''} ${i % 2 ? 'mt-3' : ''}`}>
          <span className="num font-bold w-6">{i + 1}</span><TeamDot color={c.teams[c.drivers[d].teamId!].color} /><span className="truncate">{DRIVERS[d].name}</span>
        </div>
      ))}
    </div>
  );
}

function Quali() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate);
  const w = c.weekend!;
  const q = w.quali;
  const regs = eventRegs(c.year, c.round);
  const next = q.session + 1;
  const ev = c.calendar[c.round];
  const sorted = [...q.results].sort((a, b) => {
    const key = (r: typeof a) => (r.elim === 1 ? 2000 + (r.q1 ?? 999) : r.elim === 2 ? 1000 + (r.q2 ?? 999) : (r.q3 ?? r.q2 ?? r.q1 ?? 999));
    return key(a) - key(b);
  });
  return (
    <div className="grid lg:grid-cols-[340px_1fr] gap-4">
      <Panel title="Classificação">
        {q.session < 3 ? (
          <>
            <div className="text-sm mb-2">Próxima sessão: <b>Q{next}</b></div>
            {next <= 2 && (
              <div className="mb-3">
                <div className="text-xs text-muted mb-1">Pneu para o Q2 {c.year >= 2014 && !ev.sprint ? '(quem avança ao Q3 larga com ele)' : ''}</div>
                <div className="flex gap-2">
                  {regs.dryCompounds.map((cp) => (
                    <button key={cp} onClick={() => mutate((cc) => { cc.weekend!.quali.q2Tyre = cp as Compound; }, { save: false })} className={`rounded-lg px-3 py-2 border flex items-center gap-2 ${q.q2Tyre === cp ? 'border-accent bg-accent/10' : 'border-line bg-panel2'}`}><Tyre c={cp} regs={regs} />{regs.compoundNames[cp]}</button>
                  ))}
                </div>
              </div>
            )}
            <div className="text-xs text-muted mb-1">Abordagem da volta</div>
            <div className="grid grid-cols-3 gap-1 mb-3">
              {([['safe', 'Segura'], ['normal', 'Normal'], ['attack', 'No limite']] as const).map(([id, l]) => (
                <button key={id} onClick={() => mutate((cc) => { cc.weekend!.quali.risk = id; }, { save: false })} className={`btn btn-sm ${q.risk === id ? 'bg-accent' : 'bg-panel2 border border-line text-muted'}`}>{l}</button>
              ))}
            </div>
            <p className="text-[11px] text-muted mb-3">"No limite" ganha décimos, mas aumenta a chance de erro e de perder a volta.</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" onClick={() => mutate((cc) => doQualiSession(cc))}>Disputar Q{next}</button>
              <button className="btn-ghost" onClick={() => mutate((cc) => { while (cc.weekend!.quali.session < 3) doQualiSession(cc); })}>Simular tudo</button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm">Pole position: <b>{DRIVERS[q.grid[0]].name}</b></p>
            <p className="text-xs text-muted mt-1">Penalidades de grid já aplicadas.</p>
            <button className="btn-primary mt-3" onClick={() => mutate(() => undefined)}>{ev.sprint ? 'Ir para a Sprint' : 'Ir para a corrida'} ↓</button>
          </>
        )}
      </Panel>
      <Panel title="Tempos" pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Pos</th><th>Piloto</th><th className="text-right">Q1</th><th className="text-right">Q2</th><th className="text-right">Q3</th></tr></thead>
            <tbody>
              {sorted.map((r, i) => (
                <tr key={r.d} className={`${c.drivers[r.d].teamId === c.playerTeamId ? 'bg-accent/10' : ''} ${r.elim ? 'text-muted' : ''}`}>
                  <td className="num font-bold">{q.session ? i + 1 : '—'}</td>
                  <td><span className="inline-flex items-center gap-2"><TeamDot color={c.teams[c.drivers[r.d].teamId!].color} />{DRIVERS[r.d].name}{r.elim && <span className="chip bg-panel2 text-[10px]">elim. Q{r.elim}</span>}{w.quali.dnq?.includes(r.d) && <span className="chip bg-accent/20 text-accent-soft text-[10px]" title="Grid acima da capacidade do circuito">não larga</span>}</span></td>
                  <td className="num text-right">{r.q1 ? fmtLap(r.q1) : '—'}</td>
                  <td className="num text-right">{r.q2 ? <span className="inline-flex items-center gap-1">{fmtLap(r.q2)}<Tyre c={r.tyre} size={16} regs={regs} /></span> : '—'}</td>
                  <td className="num text-right">{r.q3 ? fmtLap(r.q3) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

/** Abre a pilotagem arcade com o carro e os pilotos atuais da carreira (sem alterar o save). */
function openArcade(c: Career) {
  const pt = c.playerTeamId;
  const drivers = teamDrivers(c, pt).slice(0, 2);
  useArcade.getState().enter({
    year: c.year, trackId: c.calendar[c.round].track, teamId: pt, drivers,
    overrides: { team: JSON.parse(JSON.stringify(c.teams[pt])), ratingsBy: Object.fromEntries(drivers.map((d) => [d, ratingsOf(c, d)])), teamIndex: Math.max(0, c.teamOrder.indexOf(pt)) },
    source: { kind: 'career', careerId: c.id, round: c.round },
  });
}
