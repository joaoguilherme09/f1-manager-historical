// Estatísticas e histórico do piloto do Driver Career.
import { DRIVERS } from '../../data/drivers';
import { standings } from '../career';
import type { Career, EventResult, RaceEntryResult } from '../types';
import { PLAYER_ID } from './driver';
import type { CategoryId, DCRoundRecord, DCSessionLine, DCStatLine, DriverCareer } from './types';

export function emptyStats(): DCStatLine {
  return { races: 0, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, points: 0, dnfs: 0, bestFinish: null, bestChampPos: null, seasons: 0 };
}

const better = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));

/** Posição e pontos do piloto na classificação atual. */
export function playerStanding(c: Career, id = PLAYER_ID) {
  const st = standings(c).drivers;
  const i = st.findIndex((d) => d.d === id);
  return { pos: i >= 0 ? i + 1 : st.length, pts: i >= 0 ? st[i].pts : 0, field: st.length };
}

function sessionLine(label: string, kind: 'race' | 'sprint', rows: RaceEntryResult[] | undefined): DCSessionLine | null {
  const r = rows?.find((x) => x.d === PLAYER_ID);
  if (!r) return null;
  return { label, kind, pos: r.pos, grid: r.grid || null, status: r.status, pts: r.pts, fl: r.fl, field: rows!.length };
}

/** Monta o registro da etapa a partir das linhas de cada corrida do fim de semana. */
export function roundRecord(dc: DriverCareer, ev: EventResult, races: { label: string; kind: 'race' | 'sprint'; rows: RaceEntryResult[] }[], c: Career): DCRoundRecord {
  const q = ev.quali.indexOf(PLAYER_ID);
  const sessions: DCSessionLine[] = [];
  if (q >= 0) sessions.push({ label: 'Classificação', kind: 'quali', pos: q + 1, grid: null, status: 'Q', pts: 0, field: ev.quali.length });
  for (const r of races) { const l = sessionLine(r.label, r.kind, r.rows); if (l) sessions.push(l); }
  const st = playerStanding(c);
  return {
    year: dc.year, category: dc.category, round: ev.round, gp: ev.gp, track: ev.track, teamId: c.drivers[PLAYER_ID]?.teamId ?? '',
    qualiPos: q >= 0 ? q + 1 : null, pole: ev.pole === PLAYER_ID, sessions,
    points: sessions.reduce((a, s) => a + s.pts, 0), champPos: st.pos,
  };
}
