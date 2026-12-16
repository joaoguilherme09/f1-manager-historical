import { getRegs } from '../data/regulations';
import { getTrack } from '../data/tracks';
import { computeAttrs, staffRating, trackScore } from './car';
import { trackCapacity } from './grid';
import { ratingsOf, teamDrivers } from './people';
import { ownEnginePracticeIssues } from './powerunit';
import { tyreModel } from './race';
import { Rng, clamp, round2 } from './rng';
import { eventRegs, nearestAllowed } from './tyres';
import type { Career, Compound, PracticeState, QualiState, WeekendState } from './types';

export function activeDrivers(career: Career): string[] {
  const out: string[] = [];
  for (const t of career.teamOrder) out.push(...teamDrivers(career, t).slice(0, 2));
  return out;
}

export function createWeekend(career: Career, rng: Rng): WeekendState {
  const ev = career.calendar[career.round];
  const track = getTrack(ev.track);
  const f = (s: string) => ({ session: s, rainChance: round2(clamp(track.rain * 0.6 + rng.normal(0, 0.06), 0, 0.9)) });
  const drivers = teamDrivers(career, career.playerTeamId);
  const programs: PracticeState['programs'] = {};
  drivers.forEach((d) => (programs[d] = 'setup'));
  const regs = eventRegs(career.year, career.round);
  return {
    round: career.round,
    stage: 'practice',
    forecast: [f('Treinos livres'), f('Classificação'), ...(ev.sprint ? [f('Sprint')] : []), f('Corrida')],
    weatherSeed: Math.floor(rng.next() * 1e9),
    practice: { programs, done: false, setup: {}, tyreKnow: {}, qualiPrep: {}, times: [] },
    quali: { session: 0, q2Tyre: regs.dryCompounds[0], risk: 'normal', results: [], grid: [] },
    race: null,
  };
}

function sessionWet(chance: number, rng: Rng) {
  return rng.chance(chance) ? rng.range(0.2, 0.9) : 0;
}

// Volta lançada (classificação / treinos)
export function singleLap(career: Career, d: string, opts: { tyre: Compound; wet: number; evo: number; setup: number; prep: number; risk: 'safe' | 'normal' | 'attack' }, rng: Rng) {
  const ev = career.calendar[career.round];
  const track = getTrack(ev.track);
  const regs = eventRegs(career.year, career.round);
  const st = career.drivers[d];
  const team = career.teams[st.teamId!];
  const score = trackScore(computeAttrs(team, career.year), track);
  const r = ratingsOf(career, d);
  const base = track.baseLap * regs.lapFactor * 0.975;
  let t = base + base * (0.0013 * (100 - score) + 0.0008 * (100 - r.pace));
  if (team.id !== career.playerTeamId) t += career.difficulty === 'facil' ? 0.15 : career.difficulty === 'dificil' ? -0.1 : 0;
  t -= base * 0.0045 * opts.setup + base * 0.0012 * opts.prep + (staffRating(career, team.id, 'engineer') - 60) * 0.004;
  t += tyreModel(regs, track).offset[opts.tyre] ?? 0;
  if (opts.wet > 0) t += base * 0.1 * opts.wet - (r.wet - 85) * 0.012 * opts.wet * (base / 90) + (opts.tyre === 'I' || opts.tyre === 'W' ? 0 : opts.wet * 20);
  t -= opts.evo;
  t += rng.normal(0, 0.1 + (100 - r.consistency) * 0.008);
  const err = opts.risk === 'attack' ? 0.07 : opts.risk === 'safe' ? 0.012 : 0.03;
  const errAdj = err * (1 + (90 - r.consistency) * 0.04) * (1 + opts.wet * 2);
  t += opts.risk === 'attack' ? -0.12 : opts.risk === 'safe' ? 0.08 : 0;
  if (rng.chance(errAdj)) t += rng.range(0.8, 4);
  return t;
}

export function runPractice(career: Career, w: WeekendState, rng: Rng) {
  const drivers = activeDrivers(career);
  const sim = (teamId: string) => career.teams[teamId].facilities.simulator;
  for (const d of drivers) {
    const team = career.drivers[d].teamId!;
    const eng = staffRating(career, team, 'engineer');
    const isPlayer = team === career.playerTeamId;
    const prog = isPlayer ? w.practice.programs[d] ?? 'setup' : rng.pick(['setup', 'setup', 'longrun', 'quali'] as const);
    const bonus = eng / 300 + sim(team) * 0.04;
    const roll = () => rng.range(0, 0.25);
    w.practice.setup[d] = clamp((prog === 'setup' ? 0.45 : 0.25) + bonus + roll(), 0, 1);
    w.practice.tyreKnow[d] = clamp((prog === 'longrun' ? 0.55 : 0.2) + bonus + roll(), 0, 1);
    w.practice.qualiPrep[d] = clamp((prog === 'quali' ? 0.55 : 0.2) + bonus + roll(), 0, 1);
  }
  ownEnginePracticeIssues(career, w, drivers, rng); // quebras do motor próprio nos treinos
  const wet = sessionWet(w.forecast[0].rainChance, new Rng(w.weatherSeed));
  w.practice.times = drivers.map((d) => ({
    d, time: singleLap(career, d, { tyre: wet > 0.2 ? 'I' : 'S', wet, evo: 0, setup: w.practice.setup[d], prep: w.practice.qualiPrep[d] * 0.6, risk: 'normal' }, rng) + rng.range(0.1, 0.8),
  })).sort((a, b) => a.time - b.time);
  w.practice.done = true;
  w.stage = 'quali';
}

export function qualiWetness(w: WeekendState) {
  const r = new Rng(w.weatherSeed + 7);
  return sessionWet(w.forecast[1].rainChance, r);
}

// Executa a próxima sessão (Q1, Q2 ou Q3)
export function runQualiSession(career: Career, w: WeekendState, rng: Rng) {
  const q = w.quali;
  const regs = eventRegs(career.year, career.round);
  const all = activeDrivers(career);
  const n = all.length;
  const e1 = Math.round((n - 10) / 2), e2 = n - 10 - e1;
  const wetBase = qualiWetness(w);
  const sessionIdx = q.session + 1;
  const wet = clamp(wetBase + (wetBase > 0 ? rng.normal(0, 0.08) : 0), 0, 1);
  const softest = regs.dryCompounds[0]; // o mais macio levado ao GP
  const tyreFor = (d: string): Compound => {
    if (wet >= 0.7) return 'W';
    if (wet >= 0.16) return 'I';
    if (sessionIdx === 2) {
      if (career.drivers[d].teamId === career.playerTeamId) return nearestAllowed(regs, q.q2Tyre);
      const strongTeam = career.teamOrder.indexOf(career.drivers[d].teamId!) < 3;
      // tática do pneu mais duro no Q2 só faz sentido com a regra de largada de 2014 em diante e três compostos no GP
      return career.year >= 2014 && strongTeam && regs.dryCompounds.length >= 3 && rng.chance(0.35) ? regs.dryCompounds[1] : softest;
    }
    return softest;
  };
  const evo = sessionIdx * 0.15;
  let field: string[];
  if (sessionIdx === 1) { field = all; q.results = all.map((d) => ({ d, tyre: softest })); }
  else field = q.results.filter((r) => !r.elim).map((r) => r.d);

  for (const d of field) {
    const isPlayer = career.drivers[d].teamId === career.playerTeamId;
    const risk = isPlayer ? q.risk : rng.pick(['normal', 'normal', 'attack', 'safe'] as const);
    const tyre = tyreFor(d);
    const opts = { tyre, wet, evo, setup: w.practice.setup[d] ?? 0.5, prep: w.practice.qualiPrep[d] ?? 0.4, risk };
    const t = Math.min(singleLap(career, d, opts, rng), singleLap(career, d, opts, rng) + 0.05);
    const row = q.results.find((r) => r.d === d)!;
    if (sessionIdx === 1) row.q1 = t; else if (sessionIdx === 2) { row.q2 = t; row.tyre = tyre; } else row.q3 = t;
  }
  const key = sessionIdx === 1 ? 'q1' : sessionIdx === 2 ? 'q2' : 'q3';
  const ranked = q.results.filter((r) => field.includes(r.d)).sort((a, b) => (a[key] ?? 999) - (b[key] ?? 999));
  if (sessionIdx === 1) ranked.slice(n - e1).forEach((r) => (r.elim = 1));
  if (sessionIdx === 2) ranked.slice(ranked.length - e2).forEach((r) => (r.elim = 2));
  q.session = sessionIdx as 1 | 2 | 3;
  if (sessionIdx === 3) finalizeGrid(career, w);
}

export function finalizeGrid(career: Career, w: WeekendState) {
  const q = w.quali;
  const q3 = q.results.filter((r) => !r.elim).sort((a, b) => (a.q3 ?? 999) - (b.q3 ?? 999));
  const q2 = q.results.filter((r) => r.elim === 2).sort((a, b) => (a.q2 ?? 999) - (b.q2 ?? 999));
  const q1 = q.results.filter((r) => r.elim === 1).sort((a, b) => (a.q1 ?? 999) - (b.q1 ?? 999));
  let grid = [...q3, ...q2, ...q1].map((r) => r.d);
  // grid maior que a capacidade do circuito: os mais lentos do Q1 não se classificam (DNQ)
  const cap = trackCapacity(career, career.calendar[career.round].track);
  q.dnq = grid.length > cap ? grid.slice(cap) : [];
  if (q.dnq.length) grid = grid.slice(0, cap);
  // penalidades de grid por unidades de potência
  const regs = getRegs(career.year);
  const pens: { d: string; n: number }[] = [];
  for (const d of grid) {
    const t = career.teams[career.drivers[d].teamId!];
    const used = t.engineUses[d] ?? 1;
    const already = t.enginePenaltyPending[d] ?? 0;
    if (used > regs.engineAllocation && already < used) {
      pens.push({ d, n: 10 });
      t.enginePenaltyPending[d] = used;
    }
  }
  for (const p of pens) {
    const i = grid.indexOf(p.d);
    grid.splice(i, 1);
    grid.splice(Math.min(grid.length, i + p.n), 0, p.d);
  }
  q.grid = grid;
  w.raceGrid = grid;
  w.stage = career.calendar[career.round].sprint ? 'sprint' : 'race';
  return pens;
}

// Simulação instantânea da classificação inteira (modo rápido / IA)
export function runFullQuali(career: Career, w: WeekendState, rng: Rng) {
  while (w.quali.session < 3) runQualiSession(career, w, rng);
}

export function startTyresFromQuali(career: Career, w: WeekendState): Record<string, Compound> {
  const out: Record<string, Compound> = {};
  const regs = eventRegs(career.year, w.round);
  w.quali.results.filter((r) => !r.elim).forEach((r) => {
    // top 10 larga com o pneu do Q2 (2014+) ou com o mais macio levado ao GP
    if (career.year >= 2014) out[r.d] = r.tyre && regs.dryCompounds.includes(r.tyre) ? r.tyre : regs.dryCompounds[0];
    else out[r.d] = regs.dryCompounds[0];
  });
  return out;
}
