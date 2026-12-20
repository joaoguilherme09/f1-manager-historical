// ===== Driver Career (Modo Carreira de Piloto) — versão 1.0 =====
// Fachada do modo: criação, escolha de equipe, fins de semana, fim de temporada, propostas e
// progressão. As fases futuras (treinos, mercado, paddock, F3, legado) entram como novos módulos
// que leem/escrevem o DriverCareer (campo `ext` para dados próprios) sem refazer este fluxo.
import { DRIVERS } from '../../data/drivers';
import { feederDate, feederTeam, seriesName, type FeederCalendarEntry } from '../../data/feeder';
import { SEASONS } from '../../data/seasons';
import { getTrack } from '../../data/tracks';
import { closeSeason, standings } from '../career';
import { beginWeekend } from '../flow';
import { ratingsOf, teamDrivers } from '../people';
import { Rng } from '../rng';
import type { Difficulty } from '../types';
import { cloneAttrs, overallOf } from './attributes';
import { PLAYER_ID, fullName, makePlayer, registerDriverCareer, syncPlayer, type DCDriverInput } from './driver';
import { evolveAfterRound, evolveSeasonEnd } from './evolution';
import { f1Offers, f1Renewal, feederOffers, seasonRecord } from './offers';
import { carCompetitiveness, createSeries, expectedSeriesOrder, fillSeries, nextSeries, seatInSeries } from './series';
import { addRound, closeStatsSeason, emptyStats, playerStanding, roundRecord } from './stats';
import type { DCNews, DCOffer, DriverCareer } from './types';
import {
  beginFeederWeekend, f1Sessions, feederEventResult, feederSessions, runF1Session, runFeederPractice, runFeederQuali, runFeederRace,
  type SessionInfo,
} from './weekend';
import { advanceWorld, createWorld, finishWorldSeason, renewF1, signF1, syncWorld, worldHasNext } from './world';

export const DC_VERSION = 1;

export function dcNews(dc: DriverCareer, kind: DCNews['kind'], text: string) {
  dc.news.unshift({ year: dc.year, round: dc.series?.round ?? dc.world.round, kind, text });
  if (dc.news.length > 60) dc.news.length = 60;
}

const rngOf = (dc: DriverCareer) => new Rng(dc.rng);
const commit = (dc: DriverCareer, rng: Rng) => { dc.rng = rng.state; };

// ---------- Criação ----------
export interface NewDriverCareerOpts {
  name: string;
  year: number;
  difficulty: Difficulty;
  slot: string;
  driver: DCDriverInput;
}

/** Cria o piloto, o universo da F1 e a temporada da categoria de base (com vagas abertas). */
export function prepareDriverCareer(o: NewDriverCareerOpts): DriverCareer {
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
  const rng = new Rng(seed);
  const player = makePlayer(o.driver, o.year);
  const world = createWorld(o.year, o.difficulty);
  const dc: DriverCareer = {
    version: DC_VERSION, mode: 'driver', id: rng.id('dc'), slot: o.slot, name: (o.name.trim() || `Carreira de ${fullName(player)}`).slice(0, 40),
    createdAt: Date.now(), updatedAt: Date.now(), difficulty: o.difficulty, startYear: o.year, year: o.year, category: 'F2', phase: 'setup',
    player, contract: null, series: null, nextSeries: null, world, weekend: null, rounds: [], seasons: [],
    stats: { total: emptyStats(), byCategory: {} }, evolution: [], offers: [], news: [], rng: 0,
  };
  registerDriverCareer(dc);
  dc.series = createSeries(o.year, o.difficulty, world, rng, 5);
  commit(dc, rng);
  return dc;
}
