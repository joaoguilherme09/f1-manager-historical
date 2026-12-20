// Fins de semana do Driver Career. Categoria de base: treino livre → classificação (sessão única) →
// corridas do formato histórico da temporada. F1: o fluxo do Team Management, no universo compartilhado.
// Em ambos os casos a simulação é a mesma do jogo (singleLap, initRace, runToEnd, classify).
import { feederFormat, type FeederFormat, type FeederRaceDef } from '../../data/feeder';
import { getTrack } from '../../data/tracks';
import { commit, rngOf, weatherLabel } from '../career';
import { beginWeekend, completeRaceSession, doPractice, doQualiSession, startRaceSession } from '../flow';
import { classify, initRace, runToEnd } from '../race';
import { clamp } from '../rng';
import { eventRegs } from '../tyres';
import type { Career, Compound, EventResult, PracticeState, RaceEntryResult } from '../types';
import { activeDrivers, createWeekend, qualiWetness, runPractice, singleLap } from '../weekend';
import { PLAYER_ID } from './driver';
import type { DCFeederWeekend, DCRaceRun, DriverCareer } from './types';

export type PracticeProgram = PracticeState['programs'][string];

export interface SessionInfo {
  key: string;
  label: string;
  done: boolean;
}

// ---------- Categoria de base ----------
export function feederSessions(dc: DriverCareer): SessionInfo[] {
  const fmt = feederFormat(dc.year);
  const w = dc.weekend;
  return [
    { key: 'practice', label: 'Treino livre', done: !!w?.base.practice.done },
    { key: 'quali', label: 'Classificação', done: !!w?.qualiDone },
    ...fmt.races.map((r, i) => ({ key: r.key, label: r.label, done: !!w && w.races.length > i })),
  ];
}

export function beginFeederWeekend(dc: DriverCareer): string | null {
  const s = dc.series;
  if (!s || dc.phase !== 'season') return 'A temporada não está em andamento.';
  if (s.round >= s.calendar.length) return 'Todas as etapas já foram disputadas.';
  if (dc.weekend) return null;
  const rng = rngOf(s);
  const base = createWeekend(s, rng);
  commit(s, rng);
  dc.weekend = { round: s.round, base, qualiDone: false, quali: [], grid: [], races: [] };
  return null;
}

/** Programa do treino livre do piloto do jogador (o companheiro segue o padrão da equipe). */
export function setPracticeProgram(dc: DriverCareer, prog: PracticeProgram) {
  if (dc.category === 'F1') {
    const w = dc.world.weekend;
    if (w && !w.practice.done) w.practice.programs[PLAYER_ID] = prog;
    return;
  }
  const w = dc.weekend;
  if (w && !w.base.practice.done) w.base.practice.programs[PLAYER_ID] = prog;
}

export function runFeederPractice(dc: DriverCareer) {
  const s = dc.series!, w = dc.weekend!;
  if (w.base.practice.done) return;
  const rng = rngOf(s);
  runPractice(s, w.base, rng);
  commit(s, rng);
}

/** Classificação em sessão única: cada piloto faz três tentativas com a pista evoluindo. */
export function runFeederQuali(dc: DriverCareer) {
  const s = dc.series!, w = dc.weekend!;
  if (w.qualiDone) return;
  if (!w.base.practice.done) runFeederPractice(dc);
  const rng = rngOf(s);
  const regs = eventRegs(s.year, s.round);
  const wet = qualiWetness(w.base);
  const tyre: Compound = wet >= 0.7 ? 'W' : wet >= 0.16 ? 'I' : regs.dryCompounds[0];
  const p = w.base.practice;
  w.quali = activeDrivers(s).map((d) => {
    const opts = { tyre, wet, evo: 0, setup: p.setup[d] ?? 0.5, prep: p.qualiPrep[d] ?? 0.4, risk: 'normal' as const };
    const time = Math.min(...[0, 0.12, 0.25].map((evo) => singleLap(s, d, { ...opts, evo }, rng)));
    return { d, time, tyre };
  }).sort((a, b) => a.time - b.time);
  w.grid = w.quali.map((q) => q.d);
  w.qualiDone = true;
  w.base.stage = 'race';
  commit(s, rng);
}

/** Ordem de chegada (classificados e depois abandonos), usada pelos grids invertidos. */
const finishOrder = (rows: RaceEntryResult[]) => rows.map((r) => r.d);

export function raceGrid(w: DCFeederWeekend, def: FeederRaceDef): string[] {
  const src = def.grid.from === 'quali' ? w.grid : finishOrder(w.races.find((r) => r.key === def.grid.from)?.results ?? []);
  const base = src.length ? src : w.grid;
  const n = Math.min(def.grid.reverse, base.length);
  return [...base.slice(0, n).reverse(), ...base.slice(n)];
}

/** Voltas pela distância da corrida da categoria (nunca mais que a corrida da F1). */
export function feederLaps(trackId: string, km: number) {
  const t = getTrack(trackId);
  return clamp(Math.round(km / t.lengthKm), 8, t.laps);
}

/** Pontuação da categoria: tabela da corrida, volta mais rápida e pole (somada na corrida principal). */
export function scoreFeederRace(rows: RaceEntryResult[], def: FeederRaceDef, fmt: FeederFormat, fastest: { d: string } | null, poleD: string | null) {
  for (const r of rows) { r.pts = r.pos && r.pos <= def.points.length ? def.points[r.pos - 1] : 0; r.fl = undefined; }
  if (fastest) {
    const r = rows.find((x) => x.d === fastest.d);
    if (r) { r.fl = true; if (r.pos && (fmt.flTop === null || r.pos <= fmt.flTop)) r.pts += fmt.fl; }
  }
  if (def.key === 'feature' && poleD) {
    const r = rows.find((x) => x.d === poleD);
    if (r) r.pts += fmt.pole;
  }
}

/** Disputa a próxima corrida do fim de semana. Devolve true quando a etapa terminou. */
export function runFeederRace(dc: DriverCareer): boolean {
  const s = dc.series!, w = dc.weekend!;
  if (!w.qualiDone) runFeederQuali(dc);
  const fmt = feederFormat(s.year);
  const def = fmt.races[w.races.length];
  if (!def) return true;
  const rng = rngOf(s);
  const ev = s.calendar[s.round];
  const fc = w.base.forecast[w.base.forecast.length - 1];
  const race = initRace(s, s.round, {
    grid: raceGrid(w, def), kind: def.kind, laps: feederLaps(ev.track, def.km), rainChance: fc.rainChance,
    seed: Math.floor(rng.next() * 1e9), practice: w.base.practice,
  });
  runToEnd(s, race);
  const results = classify(s, race);
  scoreFeederRace(results, def, fmt, race.fastest, w.grid[0] ?? null);
  const run: DCRaceRun = {
    key: def.key, label: def.label, kind: def.kind, results, fastest: race.fastest, sc: race.scCount, vsc: race.vscCount,
    wet: race.rainPlan ? race.rainPlan.peak * 0.8 : 0,
  };
  w.races.push(run);
  commit(s, rng);
  return w.races.length >= fmt.races.length;
}

/** Resultado da etapa no formato do motor (alimenta a classificação via `standings`). */
export function feederEventResult(s: Career, w: DCFeederWeekend): EventResult {
  const ev = s.calendar[w.round];
  const feature = w.races.find((r) => r.key === 'feature') ?? w.races[0];
  const sprints = w.races.filter((r) => r !== feature).flatMap((r) => r.results);
  return {
    round: w.round, track: ev.track, gp: ev.gp, pole: w.grid[0], quali: w.grid, race: feature.results, sprint: sprints.length ? sprints : undefined,
    fastestLap: feature.fastest ?? undefined, weather: weatherLabel(Math.max(0, ...w.races.map((r) => r.wet))),
    sc: w.races.reduce((a, r) => a + r.sc, 0), vsc: w.races.reduce((a, r) => a + r.vsc, 0),
  };
}

// ---------- F1 (universo compartilhado) ----------
export function f1Sessions(dc: DriverCareer): SessionInfo[] {
  const wd = dc.world;
  const ev = wd.calendar[wd.round];
  const w = wd.weekend;
  const st = w?.stage;
  const order = ['practice', 'quali', 'sprint', 'race', 'done'];
  const at = st ? order.indexOf(st) : 0;
  return [
    { key: 'practice', label: 'Treinos livres', done: at > 0 },
    { key: 'quali', label: 'Classificação (Q1–Q3)', done: at > 1 },
    ...(ev?.sprint ? [{ key: 'sprint', label: 'Sprint', done: at > 2 }] : []),
    { key: 'race', label: 'Grande Prêmio', done: at > 3 },
  ];
}

/** Executa a próxima sessão da F1. Devolve true quando o GP terminou (finishEvent já rodou). */
export function runF1Session(dc: DriverCareer): { done: boolean; error?: string } {
  const wd = dc.world;
  const err = beginWeekend(wd);
  if (err) return { done: false, error: err };
  const w = wd.weekend!;
  if (w.stage === 'practice') { doPractice(wd); return { done: false }; }
  if (w.stage === 'quali') { while (wd.weekend && wd.weekend.quali.session < 3) doQualiSession(wd); return { done: false }; }
  if (w.stage === 'sprint' || w.stage === 'race') {
    const wasRace = w.stage === 'race';
    if (!w.race) startRaceSession(wd);
    completeRaceSession(wd);
    return { done: wasRace };
  }
  return { done: false };
}
