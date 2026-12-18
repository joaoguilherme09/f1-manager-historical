// Testes do paddock: notícias, portais, rumores, entrevistas, reputação, rivalidades, política e saves.
import { DRIVERS } from '../src/data/drivers';
import { ENTRANT_PROFILES } from '../src/data/entrants';
import { PORTALS } from '../src/data/portals';
import { SUPPLIER_NAME } from '../src/data/regulations';
import { closeSeason, createCareer, promoteReserve, standings, startNextSeason } from '../src/engine/career';
import { SUPPLIERS, signEngineContract, supplierAvailable } from '../src/engine/engines';
import { simulateWeekend } from '../src/engine/flow';
import { approveBid, gridState, openSlots } from '../src/engine/grid';
import { openDecisions, paddock, paddockAfterRace, paddockSync, playerDriver, voteDecision } from '../src/engine/paddock';
import { raceEvents } from '../src/engine/paddock/detect';
import { answerQuestion, openConference } from '../src/engine/paddock/interviews';
import { rep } from '../src/engine/paddock/reputation';
import { findRivalry } from '../src/engine/paddock/rivalries';
import { resolveRumor, settleRumors, startRumor } from '../src/engine/paddock/rumors';
import { allArticles, prng, surname } from '../src/engine/paddock/state';
import { teamDrivers } from '../src/engine/people';
import type { Article, Career, PressConference, TeamBid, WeekendState } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };
const mk = (year = 2012, teamId = 'williams', extra: Partial<Parameters<typeof createCareer>[0]> = {}) =>
  createCareer({ name: 'Paddock', year, teamId, difficulty: 'realista', simMode: 'rapido', slot: 'p1', ...extra });
const playRounds = (c: Career, until: number) => { let g = 0; while (c.phase === 'season' && c.round < until && g++ < 40) { const e = simulateWeekend(c); if (e) { assert(false, e); break; } } };
const playSeason = (c: Career) => playRounds(c, 99);
const nextSeason = (c: Career) => { closeSeason(c); if (c.phase === 'jobMarket') startNextSeason(c, c.jobOffers![0]); else if (c.phase !== 'finished') startNextSeason(c); };
const newsSince = (c: Career, seq: number): Article[] => allArticles(c).filter((a) => Number(a.id.split('-')[1]) > seq);
const lastSeq = (c: Career) => paddock(c).seq;
const HUMOR = /acorde|recado|extintor|vento|brita|planilha|pizza|sofrimento|expressão facial|dois segundos|enganam|agora vai|lados opostos|torcer o nariz|crachá|café|fotografa|motorhome|controle/i;
