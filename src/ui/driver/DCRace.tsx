import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { nextEvent, openWeekend, runNextSession, sessions, simulateRound } from '../../engine/driverCareer';
import { PLAYER_ID } from '../../engine/driverCareer/driver';
import { setPracticeProgram, type PracticeProgram } from '../../engine/driverCareer/weekend';
import { fmtLap } from '../../engine/race';
import type { Career, RaceEntryResult } from '../../engine/types';
import { useGame } from '../../store/game';
import { useDC } from '../../store/driverCareer';
import { PageTitle, Panel, Scroll, Tabs } from '../components/ui';
import { ResultRows, champOf, fmtDate, nameOf, useDCareer } from './components';

const PROGRAMS: { id: PracticeProgram; label: string; desc: string }[] = [
  { id: 'setup', label: 'Acerto', desc: 'Melhor acerto: ritmo em classificação e corrida.' },
  { id: 'longrun', label: 'Ritmo de corrida', desc: 'Conhece melhor os pneus: desgaste menor na corrida.' },
  { id: 'quali', label: 'Simulação de classificação', desc: 'Prepara a volta lançada.' },
];

function TimesTable({ rows }: { rows: { d: string; time: number; extra?: string }[] }) {
  const best = rows[0]?.time ?? 0;
  return (
    <Scroll>
      <table className="tbl">
        <thead><tr><th>Pos</th><th>Piloto</th><th>Tempo</th><th>Dif.</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.d} className={r.d === PLAYER_ID ? 'bg-accent/15' : ''}>
              <td className="num">{i + 1}</td>
              <td className="font-semibold">{DRIVERS[r.d]?.nat} {nameOf(r.d)}{r.extra ? <span className="text-[11px] text-muted ml-1">{r.extra}</span> : null}</td>
              <td className="num">{fmtLap(r.time)}</td>
              <td className="num text-muted">{i ? `+${(r.time - best).toFixed(3)}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}

/** Sessões já disputadas no fim de semana em curso (base ou F1). */
function weekendViews(c: Career, isF1: boolean, dcWeekend: ReturnType<typeof useDCareer>['weekend']) {
  const views: { id: string; label: string; node: JSX.Element }[] = [];
  if (isF1) {
    const w = c.weekend;
    if (!w) return views;
    if (w.practice.done) views.push({ id: 'p', label: 'Treinos', node: <TimesTable rows={w.practice.times} /> });
    if (w.quali.session === 3) {
      const rows = w.quali.grid.map((d) => { const r = w.quali.results.find((x) => x.d === d)!; return { d, time: r.q3 ?? r.q2 ?? r.q1 ?? 0, extra: r.elim ? `eliminado no Q${r.elim}` : undefined }; });
      views.push({ id: 'q', label: 'Classificação', node: <TimesTable rows={rows} /> });
    }
    if (w.sprintResult) views.push({ id: 's', label: 'Sprint', node: <ResultRows c={c} rows={w.sprintResult} /> });
    return views;
  }
  const w = dcWeekend;
  if (!w) return views;
  if (w.base.practice.done) views.push({ id: 'p', label: 'Treino livre', node: <TimesTable rows={w.base.practice.times} /> });
  if (w.qualiDone) views.push({ id: 'q', label: 'Classificação', node: <TimesTable rows={w.quali} /> });
  for (const r of w.races) views.push({ id: r.key, label: r.label, node: <ResultRows c={c} rows={r.results} /> });
  return views;
}

/** Próxima corrida: sessões do fim de semana, uma a uma ou a etapa inteira. */
export default function DCRace() {
  const dc = useDCareer();
  const { mutate, setScreen } = useDC();
  const toast = useGame((s) => s.toast);
  const c = champOf(dc);
  const ev = nextEvent(dc);
  const list = sessions(dc);
  const isF1 = dc.category === 'F1';
  const views = weekendViews(c, isF1, dc.weekend);
  const [tab, setTab] = useState<string>('');
  const shown = views.find((v) => v.id === tab) ?? views[views.length - 1];
  const prog = (isF1 ? c.weekend?.practice.programs[PLAYER_ID] : dc.weekend?.base.practice.programs[PLAYER_ID]) ?? 'setup';
  const practiceDone = list[0]?.done;

  const run = () => {
    const r = mutate((d) => runNextSession(d));
    if (r?.error) toast(r.error, 'err');
    else if (r?.done) toast('Etapa concluída!', 'ok');
    setTab('');
  };
  const simAll = () => {
    const err = mutate((d) => simulateRound(d));
    if (err) toast(err, 'err'); else toast('Etapa concluída!', 'ok');
    setTab('');
  };
  const choose = (p: PracticeProgram) => mutate((d) => {
    const err = openWeekend(d);
    if (err) { toast(err, 'err'); return; }
    setPracticeProgram(d, p);
  });

  const lastRes = c.results[c.results.length - 1];
  const lastRec = dc.rounds[dc.rounds.length - 1];
  if (!ev) {
    return (
      <div>
        <PageTitle title="Próxima corrida" sub="Temporada encerrada" />
        <Panel title="Fim da temporada"><p className="text-sm text-muted">Todas as etapas foram disputadas.</p><button className="btn-primary mt-3" onClick={() => setScreen('offers')}>Resumo e propostas →</button></Panel>
        {lastRes && <LastRound c={c} res={lastRes.race} sprint={lastRes.sprint} gp={lastRes.gp} />}
      </div>
    );
  }
  const next = list.find((s) => !s.done);
  return (
    <div>
      <PageTitle title={ev.gp} sub={`${ev.flag} ${ev.trackName} · etapa ${ev.round + 1}/${ev.total} · ${fmtDate(ev.date)} (estimada)`} />
      <div className="grid lg:grid-cols-[320px_1fr] gap-4">
        <div className="space-y-4">
          <Panel title="Sessões">
            <div className="space-y-1.5">
              {list.map((s) => (
                <div key={s.key} className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${s.done ? 'bg-panel2 text-muted' : s === next ? 'bg-accent/15 border border-accent/40 font-semibold' : 'bg-panel2'}`}>
                  <span>{s.label}</span><span>{s.done ? '✓' : s === next ? 'próxima' : ''}</span>
                </div>
              ))}
            </div>
            <button className="btn-primary w-full mt-3" disabled={!next} onClick={run}>{next ? `Disputar: ${next.label}` : 'Concluída'}</button>
            <button className="btn-ghost w-full mt-2" onClick={simAll}>Simular etapa inteira</button>
          </Panel>
          {!practiceDone && (
            <Panel title="Programa do treino">
              <div className="space-y-1.5">
                {PROGRAMS.map((p) => (
                  <button key={p.id} onClick={() => choose(p.id)} className={`w-full text-left rounded-lg px-3 py-2 border ${prog === p.id ? 'border-accent bg-accent/15' : 'border-line bg-panel2'}`}>
                    <div className="text-sm font-semibold">{p.label}</div><div className="text-[11px] text-muted">{p.desc}</div>
                  </button>
                ))}
              </div>
            </Panel>
          )}
          {lastRec && (
            <Panel title="Sua última etapa">
              <div className="text-sm font-semibold">{lastRec.gp}</div>
              <div className="text-xs text-muted mt-1">{lastRec.sessions.map((s) => `${s.label}: ${s.pos ? `${s.pos}º` : s.status}`).join(' · ')}</div>
              <div className="text-xs mt-1">{lastRec.points} pts · {lastRec.champPos}º no campeonato</div>
            </Panel>
          )}
        </div>
        <div className="space-y-4 min-w-0">
          {views.length ? (
            <Panel title="Resultados do fim de semana" right={<Tabs tabs={views.map((v) => ({ id: v.id, label: v.label }))} value={shown?.id ?? ''} onChange={setTab} />} pad={false}>
              <div className="px-4 pb-3">{shown?.node}</div>
            </Panel>
          ) : lastRes ? <LastRound c={c} res={lastRes.race} sprint={lastRes.sprint} gp={lastRes.gp} /> : (
            <Panel title="Fim de semana"><p className="text-sm text-muted">Escolha o programa do treino e dispute as sessões. Os resultados de todos os pilotos aparecem aqui.</p></Panel>
          )}
        </div>
      </div>
    </div>
  );
}

function LastRound({ c, res, sprint, gp }: { c: Career; res: RaceEntryResult[]; sprint?: RaceEntryResult[]; gp: string }) {
  return (
    <Panel title={`Última etapa: ${gp}`} pad={false}>
      <div className="px-4 pb-3">
        <div className="text-xs text-muted mb-1">Corrida principal</div>
        <ResultRows c={c} rows={res} />
        {sprint && sprint.length > 0 && <div className="text-xs text-muted mt-3">Sprint(s): {sprint.filter((r) => r.d === PLAYER_ID).map((r) => (r.pos ? `${r.pos}º` : r.status)).join(', ')}</div>}
      </div>
    </Panel>
  );
}
