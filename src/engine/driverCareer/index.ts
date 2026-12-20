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
