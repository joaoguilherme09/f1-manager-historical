// Universo compartilhado da F1: é uma carreira criada pelo mesmo motor do Team Management
// (createCareer, simulateWeekend, closeSeason, startNextSeason), sem equipe administrada pelo
// jogador. Avança junto com a categoria de base e é onde o piloto corre quando chega à F1.
import { DRIVERS } from '../../data/drivers';
import { LAST_YEAR, SEASONS } from '../../data/seasons';
import { closeSeason, createCareer, standings, startNextSeason } from '../career';
import { noTerms } from '../contracts';
import { simulateWeekend } from '../flow';
import { gridFor } from '../grid';
import { ensureDriverState, ratingsOf, salaryFor, teamAttractiveness, teamDrivers } from '../people';
import { round1 } from '../rng';
import type { Career, Difficulty } from '../types';
import { PLAYER_ID } from './driver';

/** Cria o universo da F1 da temporada (todas as equipes seguem a IA). */
export function createWorld(year: number, difficulty: Difficulty): Career {
  const def = SEASONS[year];
  const observer = [...def.teams].sort((a, b) => a.prestige - b.prestige)[0].id;
  const world = createCareer({ name: 'Universo F1', year, teamId: observer, difficulty, simMode: 'rapido', slot: 'dc-world' });
  world.universe = { mode: 'driver', driverId: PLAYER_ID };
  world.news = [];
  return world;
}

/** Simula os GPs da F1 até a fração da temporada indicada (0–1). */
export function syncWorld(world: Career, fraction: number) {
  const target = Math.ceil(Math.min(1, fraction) * world.calendar.length);
  let guard = 0;
  while (world.phase === 'season' && world.round < target && guard++ < 40) {
    if (simulateWeekend(world)) break;
  }
}

/** Termina a temporada da F1 (GPs restantes + encerramento). */
export function finishWorldSeason(world: Career) {
  syncWorld(world, 1);
  if (world.phase === 'season' || world.round >= world.calendar.length) {
    if (!world.history.some((h) => h.year === world.year)) closeSeason(world);
  }
}

export const worldHasNext = (world: Career) => world.year < LAST_YEAR && !!SEASONS[world.year + 1];

export interface F1Seat {
  teamId: string;
  /** Piloto em fim de contrato que perde a vaga (null = vaga aberta). */
  replaces: string | null;
  replacedRating: number;
  /** Posição no Mundial de Construtores da temporada que terminou. */
  pos: number;
  attractiveness: number;
}

/**
 * Vagas reais da F1 para a próxima temporada: equipes que seguem no grid com menos de dois pilotos
 * garantidos (contrato em vigor ou pré-contrato). O piloto substituído é o de pior avaliação
 * entre os que estão em fim de contrato sem renovação.
 */
export function f1Seats(world: Career): F1Seat[] {
  const Y = world.year + 1;
  if (!worldHasNext(world)) return [];
  const next = new Set(gridFor(world, Y).map((t) => t.id));
  const order = standings(world).constructors.map((c) => c.t);
  const out: F1Seat[] = [];
  for (const t of world.teamOrder) {
    if (!next.has(t)) continue;
    const cur = teamDrivers(world, t);
    const staying = cur.filter((d) => world.drivers[d].contractEnd >= Y && !world.drivers[d].nextTeamId);
    const incoming = Object.values(world.drivers).filter((s) => s.nextTeamId === t && s.id !== PLAYER_ID).map((s) => s.id);
    const committed = new Set([...staying, ...incoming]);
    if (committed.size >= 2) continue;
    const leaving = cur.filter((d) => !committed.has(d) && world.drivers[d].nextTeamId !== t)
      .sort((a, b) => ratingsOf(world, a).overall - ratingsOf(world, b).overall);
    const replaces = leaving[0] ?? null;
    out.push({
      teamId: t, replaces, replacedRating: replaces ? ratingsOf(world, replaces).overall : 72,
      pos: order.indexOf(t) + 1 || order.length, attractiveness: teamAttractiveness(world, world.teams[t]),
    });
  }
  return out;
}

/** Assina o piloto com uma equipe da F1 para a próxima temporada (pré-contrato do motor). */
export function signF1(world: Career, teamId: string, years: number, salary: number, replaces: string | null) {
  const st = ensureDriverState(world, PLAYER_ID);
  st.nextTeamId = teamId;
  st.nextSalary = salary;
  st.nextContractEnd = world.year + years;
  st.nextTerms = noTerms();
  st.nextReplaces = replaces;
  if (world.rivalBids) world.rivalBids = world.rivalBids.filter((b) => b.driverId !== PLAYER_ID);
}

/** Renova o contrato do piloto com a equipe atual da F1. */
export function renewF1(world: Career, years: number, salary: number) {
  const st = ensureDriverState(world, PLAYER_ID);
  st.contractEnd = world.year + years;
  st.salary = salary;
  if (world.rivalBids) world.rivalBids = world.rivalBids.filter((b) => b.driverId !== PLAYER_ID);
}

/** Garante a vaga do piloto depois da virada de temporada (a IA nunca o tira da equipe que o contratou). */
export function ensurePlayerSeat(world: Career, teamId: string) {
  const st = ensureDriverState(world, PLAYER_ID);
  st.teamId = teamId; st.reserveOf = null;
  const others = teamDrivers(world, teamId).filter((d) => d !== PLAYER_ID);
  if (others.length >= 2) {
    const out = others.sort((a, b) => ratingsOf(world, a).overall - ratingsOf(world, b).overall)[0];
    world.drivers[out].teamId = null;
  }
}

/**
 * Vira a temporada do universo. `f1Team` = equipe do piloto na F1 na nova temporada (ou null):
 * vira a equipe observada, para que o fim de semana acompanhe o carro dele.
 */
export function advanceWorld(world: Career, f1Team: string | null) {
  if (!worldHasNext(world)) return;
  const Y = world.year + 1;
  const next = gridFor(world, Y).map((t) => t.id);
  const observer = f1Team && next.includes(f1Team) ? f1Team : next.includes(world.playerTeamId) ? world.playerTeamId : next[next.length - 1];
  if (!f1Team) {
    const st = world.drivers[PLAYER_ID];
    if (st) { st.nextTeamId = undefined; st.nextReplaces = undefined; if (st.contractEnd < Y) st.teamId = null; }
  }
  startNextSeason(world, observer !== world.playerTeamId ? observer : undefined);
  if (f1Team) ensurePlayerSeat(world, f1Team);
  world.news = world.news.slice(0, 30);
}

/** Salário de referência de um estreante na F1 (escala do jogo). */
export const f1RookieSalary = (overall: number) => round1(Math.max(0.5, salaryFor(overall) * 0.7));

export const worldDriverName = (id: string) => DRIVERS[id]?.name ?? id;
