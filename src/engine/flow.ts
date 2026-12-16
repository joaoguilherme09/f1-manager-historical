import { getTrack } from '../data/tracks';
import { commit, finishEvent, rngOf, weatherLabel } from './career';
import { teamDrivers } from './people';
import { classify, initRace, runToEnd } from './race';
import type { Career } from './types';
import { createWeekend, finalizeGrid, runFullQuali, runPractice, runQualiSession, startTyresFromQuali } from './weekend';

// Orquestração do fim de semana: Treinos → Classificação → (Sprint) → Corrida

export function beginWeekend(career: Career): string | null {
  if (career.phase !== 'season') return 'A temporada não está em andamento.';
  if (teamDrivers(career, career.playerTeamId).length < 2) return 'Você precisa de dois pilotos contratados para disputar o GP.';
  if (career.weekend) return null;
  const rng = rngOf(career);
  career.weekend = createWeekend(career, rng);
  commit(career, rng);
  return null;
}

export function doPractice(career: Career) {
  const w = career.weekend!;
  const rng = rngOf(career);
  runPractice(career, w, rng);
  commit(career, rng);
}

export function doQualiSession(career: Career) {
  const w = career.weekend!;
  const rng = rngOf(career);
  runQualiSession(career, w, rng);
  commit(career, rng);
}

export function startRaceSession(career: Career) {
  const w = career.weekend!;
  const ev = career.calendar[career.round];
  const track = getTrack(ev.track);
  const rng = rngOf(career);
  const isSprint = w.stage === 'sprint';
  const grid = isSprint ? w.quali.grid : w.raceGrid ?? w.quali.grid;
  const fc = w.forecast[w.forecast.length - (isSprint ? 2 : 1)];
  w.race = initRace(career, career.round, {
    grid, kind: isSprint ? 'sprint' : 'race', laps: isSprint ? ev.sprintLaps ?? 17 : track.laps, rainChance: fc.rainChance,
    seed: Math.floor(rng.next() * 1e9), practice: w.practice, startTyres: isSprint || ev.sprint ? undefined : startTyresFromQuali(career, w),
  });
  w.raceKind = isSprint ? 'sprint' : 'race';
  commit(career, rng);
}

export function completeRaceSession(career: Career) {
  const w = career.weekend!;
  const race = w.race!;
  if (!race.finished) runToEnd(career, race);
  const res = classify(career, race);
  if (race.kind === 'sprint') {
    w.sprintResult = res;
    w.raceGrid = res.map((r) => r.d);
    w.race = null;
    w.stage = 'race';
    return;
  }
  w.stage = 'done';
  // quem não se classificou para a largada aparece no resultado (sem pontos), sem sumir do campeonato
  for (const d of w.quali.dnq ?? []) {
    if (res.some((r) => r.d === d)) continue;
    res.push({ d, t: career.drivers[d].teamId!, pos: null, grid: 0, status: 'DNQ', reason: 'Não se classificou', laps: 0, gap: 'DNQ', pts: 0, stops: 0 });
  }
  finishEvent(career, w, res, { fastest: race.fastest ?? undefined, weather: weatherLabel(race.rainPlan ? race.rainPlan.peak * 0.8 : 0), sc: race.scCount, vsc: race.vscCount });
}

// Simula o fim de semana inteiro sem interação (modo rápido)
export function simulateWeekend(career: Career) {
  const err = beginWeekend(career);
  if (err) return err;
  const w = career.weekend!;
  if (w.stage === 'practice') doPractice(career);
  if (w.stage === 'quali') {
    const rng = rngOf(career);
    runFullQuali(career, w, rng);
    if (w.quali.session === 3 && !w.quali.grid.length) finalizeGrid(career, w);
    commit(career, rng);
  }
  while (career.weekend && career.weekend.stage !== 'done') {
    const ww = career.weekend;
    if (ww.stage === 'sprint' || ww.stage === 'race') {
      if (!ww.race) startRaceSession(career);
      completeRaceSession(career);
    } else break;
  }
  return null;
}
