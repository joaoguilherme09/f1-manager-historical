// Campeonato de base (F2/GP2) do Driver Career. Reaproveita a estrutura `Career` do motor para que
// treinos, classificação e corridas usem exatamente a mesma simulação do Team Management.
import { DRIVERS } from '../../data/drivers';
import { feederCalendar, feederTeams, type FeederTeamDef } from '../../data/feeder';
import { FIRST, FLAGS, LAST } from '../../data/names';
import { SAVE_VERSION } from '../career';
import { computeAttrs, overallScore } from '../car';
import { driverRatings, ensureDriverState, ratingsOf, teamDrivers } from '../people';
import { Rng, clamp, round1 } from '../rng';
import type { Career, Difficulty, DriverDef, PartId, TeamState } from '../types';
import { PLAYER_ID } from './driver';

/** Prefixo dos pilotos gerados pelo jogo para a categoria de base. */
export const GEN_PREFIX = 'f2_';
/** Carro único: o nível das peças só reflete a operação da equipe (diferenças pequenas). */
const PART_BASE = 57;
const PARTS: PartId[] = ['frontWing', 'rearWing', 'nose', 'sidepods', 'floor', 'diffuser', 'suspension', 'brakes', 'engine', 'gearbox', 'cooling'];

function feederTeamState(def: FeederTeamDef, rng: Rng, prev?: TeamState): TeamState {
  const lvl = PART_BASE + (def.strength - 70) * 0.12;
  const parts = Object.fromEntries(PARTS.map((p) => [p, round1(lvl + rng.range(-0.4, 0.4))])) as Record<PartId, number>;
  return {
    id: def.id, name: def.name, short: def.short, chassis: 'Carro único', engine: 'renault', engineLabel: 'Motor único', works: false,
    color: def.color, color2: def.color2, parts, aeroBias: 0, reliabilityBase: round1(84 + (def.strength - 70) * 0.15),
    balance: 0, budget: 0, prestige: def.strength, facilities: { windTunnel: 3, cfd: 3, simulator: 3, factory: 3, marketing: 3 },
    facUpgrade: null, projects: [], devGain: 0, seasonSpend: 0, engineUses: {}, enginePenaltyPending: {}, ledger: [],
    lastConstructorPos: prev?.lastConstructorPos ?? 0,
  };
}

/** Piloto fictício gerado pelo jogo (marcado como gerado: nunca é tratado como dado histórico). */
export function generateDriver(rng: Rng, year: number, level: number): DriverDef {
  const keys = Object.keys(FIRST) as (keyof typeof FIRST)[];
  const k = rng.pick(keys);
  const first = rng.pick(FIRST[k]), last = rng.pick(LAST[k]);
  const base = rng.normal(level, 3.2);
  const v = (d = 0) => round1(clamp(base + d + rng.normal(0, 2.2), 50, 88));
  const ratings = { overall: 0, pace: v(), racecraft: v(), consistency: v(-1), wet: v(-1), tyre: v(-0.5) };
  ratings.overall = round1(ratings.pace * 0.35 + ratings.racecraft * 0.35 + ratings.consistency * 0.2 + ratings.tyre * 0.1);
  const code = last.normalize('NFD').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X');
  return {
    id: rng.id(GEN_PREFIX), name: `${first} ${last}`, code, nat: FLAGS[k], born: year - rng.int(18, 23), peak: ratings.overall,
    avail: [[year, 2030]], dc: { ratings, generated: true },
  };
}

/** Evolução de um piloto gerado entre temporadas (jovens melhoram um pouco). */
function ageGenerated(def: DriverDef, year: number, rng: Rng) {
  if (!def.dc) return;
  const age = year - def.born;
  const g = age <= 21 ? 1.2 : age <= 24 ? 0.7 : 0.2;
  const r = def.dc.ratings;
  const up = (x: number) => round1(clamp(x + rng.range(0, g * 1.6), 50, 90));
  def.dc.ratings = { ...r, pace: up(r.pace), racecraft: up(r.racecraft), consistency: up(r.consistency), wet: up(r.wet), tyre: up(r.tyre) };
  def.dc.ratings.overall = round1(def.dc.ratings.pace * 0.35 + def.dc.ratings.racecraft * 0.35 + def.dc.ratings.consistency * 0.2 + def.dc.ratings.tyre * 0.1);
}

/**
 * Prospectos da base de dados: pilotos que estreiam na F1 nas duas temporadas seguintes e ainda não
 * estão no grid da F1 do universo. Entram no grid simulado da categoria (não reproduz o grid oficial).
 */
export function prospectsFor(year: number, world: Career, taken: Set<string>): string[] {
  return Object.values(DRIVERS)
    .filter((d) => !d.dc && !d.custom && !taken.has(d.id))
    .filter((d) => { const debut = d.avail[0][0]; const age = year - d.born; return debut >= year + 1 && debut <= year + 2 && age >= 18 && age <= 24; })
    .filter((d) => !world.drivers[d.id]?.teamId && !world.drivers[d.id]?.reserveOf)
    .sort((a, b) => driverRatings(b, year).overall - driverRatings(a, year).overall)
    .slice(0, 6)
    .map((d) => d.id);
}

/** Nível médio dos pilotos gerados por força da equipe (as melhores atraem os melhores). */
const levelFor = (strength: number, difficulty: Difficulty) => 69 + (strength - 70) * 0.18 + (difficulty === 'facil' ? -1.5 : difficulty === 'dificil' ? 1.5 : 0);

function emptySeries(year: number, difficulty: Difficulty, rng: Rng): Career {
  return {
    version: SAVE_VERSION, id: rng.id('f2'), slot: '', name: 'Categoria de base', createdAt: Date.now(), updatedAt: Date.now(),
    difficulty, simMode: 'rapido', autoPause: false, playerTeamId: '', startYear: year, year, rng: 0,
    teams: {}, teamOrder: [], drivers: {}, customDrivers: [], staff: {}, calendar: feederCalendar(year), round: 0, results: [], weekend: null,
    history: [], news: [], phase: 'season', board: { objective: 1, satisfaction: 60, warnings: 0 },
    stats: { races: 0, wins: 0, podiums: 0, poles: 0, titles: 0, cTitles: 0 },
  };
}

/** Coloca um piloto numa equipe da categoria (sem tirar ninguém: a vaga precisa estar livre). */
export function seatInSeries(series: Career, d: string, teamId: string, endYear: number): boolean {
  if (teamDrivers(series, teamId).length >= 2) return false;
  const st = ensureDriverState(series, d);
  st.teamId = teamId; st.reserveOf = null; st.contractEnd = endYear; st.salary = 0;
  return true;
}

export function addGenerated(series: Career, def: DriverDef) {
  series.customDrivers = [...(series.customDrivers ?? []), def];
  DRIVERS[def.id] = def;
}

/** Vagas livres por equipe. */
export function openSeats(series: Career): { teamId: string; free: number }[] {
  return series.teamOrder.map((t) => ({ teamId: t, free: 2 - teamDrivers(series, t).length })).filter((s) => s.free > 0);
}

/** Preenche as vagas restantes com pilotos gerados. */
export function fillSeries(series: Career, rng: Rng) {
  for (const t of series.teamOrder) {
    while (teamDrivers(series, t).length < 2) {
      const def = generateDriver(rng, series.year, levelFor(series.teams[t].prestige, series.difficulty));
      addGenerated(series, def);
      seatInSeries(series, def.id, t, series.year + rng.int(0, 1));
    }
  }
}

/** Ordem esperada: força da equipe + média dos pilotos. */
export function expectedSeriesOrder(series: Career): string[] {
  const score = (t: string) => {
    const ds = teamDrivers(series, t);
    const drv = ds.length ? ds.reduce((a, d) => a + ratingsOf(series, d).overall, 0) / ds.length : 65;
    return overallScore(computeAttrs(series.teams[t], series.year)) * 2 + drv;
  };
  return [...series.teamOrder].sort((a, b) => score(b) - score(a));
}

/** Competitividade do carro (0–100) relativa às outras equipes da categoria. */
export function carCompetitiveness(series: Career, teamId: string) {
  const s = (t: string) => overallScore(computeAttrs(series.teams[t], series.year));
  const all = series.teamOrder.map(s);
  const max = Math.max(...all), min = Math.min(...all);
  return max === min ? 50 : Math.round(25 + ((s(teamId) - min) / (max - min)) * 75);
}

/**
 * Cria a temporada da categoria: equipes do ano, prospectos e pilotos gerados. `vacancies` equipes
 * (espalhadas entre fortes, médias e fracas) ficam com uma vaga livre para o jogador escolher.
 */
export function createSeries(year: number, difficulty: Difficulty, world: Career, rng: Rng, vacancies = 4): Career {
  const series = emptySeries(year, difficulty, rng);
  const defs = feederTeams(year);
  for (const def of defs) series.teams[def.id] = feederTeamState(def, rng);
  series.teamOrder = [...defs].sort((a, b) => b.strength - a.strength).map((d) => d.id);
  const n = series.teamOrder.length;
  const k = clamp(vacancies, 1, n);
  const open = new Set(Array.from({ length: k }, (_, i) => series.teamOrder[Math.round((i * (n - 1)) / Math.max(1, k - 1))]));
  // prospectos da base de dados vão para as equipes mais fortes que não estão reservadas
  const pros = prospectsFor(year, world, new Set());
  let pi = 0;
  for (const t of series.teamOrder) {
    if (pi < pros.length && !open.has(t)) seatInSeries(series, pros[pi++], t, year + 1);
  }
  for (const t of series.teamOrder) {
    const target = open.has(t) ? 1 : 2;
    while (teamDrivers(series, t).length < target) {
      const def = generateDriver(rng, year, levelFor(series.teams[t].prestige, difficulty));
      addGenerated(series, def);
      seatInSeries(series, def.id, t, year + rng.int(0, 1));
    }
  }
  series.teamOrder = expectedSeriesOrder(series);
  return series;
}

/**
 * Próxima temporada da categoria: mantém quem tem contrato (e equipe), libera quem foi para a F1
 * no universo, aposenta veteranos da categoria e completa o grid com prospectos e novatos gerados.
 * O jogador não é colocado aqui (a vaga dele vem da proposta aceita); a equipe `reserve` (a atual do
 * jogador) não recebe prospectos, para que a renovação continue possível.
 */
export function nextSeries(prev: Career | null, year: number, difficulty: Difficulty, world: Career, rng: Rng, reserve: string | null = null): Career {
  const series = emptySeries(year, difficulty, rng);
  const defs = feederTeams(year);
  for (const def of defs) series.teams[def.id] = feederTeamState(def, rng, prev?.teams[def.id]);
  series.teamOrder = [...defs].sort((a, b) => b.strength - a.strength).map((d) => d.id);
  if (prev) {
    for (const st of Object.values(prev.drivers)) {
      if (st.id === PLAYER_ID || !st.teamId || !series.teams[st.teamId]) continue;
      const def = DRIVERS[st.id];
      if (!def) continue;
      if (world.drivers[st.id]?.teamId) continue; // subiu para a F1 do universo
      // rotatividade alta, como na categoria real: quase todos em fim de contrato saem, e alguns rescindem
      if (rng.chance(st.contractEnd < year ? 0.8 : 0.15)) continue;
      if (def.dc?.generated) { ageGenerated(def, year, rng); series.customDrivers!.push(def); }
      seatInSeries(series, st.id, st.teamId, Math.max(st.contractEnd, year));
    }
  }
  const taken = new Set(Object.keys(series.drivers));
  const pros = prospectsFor(year, world, taken);
  let pi = 0;
  for (const t of series.teamOrder) {
    if (t === reserve) continue;
    if (pi < pros.length && teamDrivers(series, t).length < 2 && rng.chance(0.5)) seatInSeries(series, pros[pi++], t, year + 1);
  }
  return series;
}
