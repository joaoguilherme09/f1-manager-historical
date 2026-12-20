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
