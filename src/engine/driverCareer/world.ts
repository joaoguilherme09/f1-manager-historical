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
