// Testes do Driver Career (Modo Carreira de Piloto) — versão 1.0.
import { DRIVERS } from '../src/data/drivers';
import { feederFormat, feederTeams } from '../src/data/feeder';
import { createCareer, standings } from '../src/engine/career';
import { simulateWeekend } from '../src/engine/flow';
import { ratingsOf, teamDrivers } from '../src/engine/people';
import { Rng } from '../src/engine/rng';
import {
  acceptOffer, chooseTeam, endSeason, nextEvent, prepareDriverCareer, runNextSession, simulateRound, teamChoices, type DriverCareer,
} from '../src/engine/driverCareer';
import { attrsTotal, defaultAttrs, ratingsFromAttrs } from '../src/engine/driverCareer/attributes';
import { PLAYER_ID, syncPlayer, validateDriverInput, type DCDriverInput } from '../src/engine/driverCareer/driver';
import { EVOLUTION } from '../src/engine/driverCareer/evolution';
import { f1Offers, feederOffers, seasonRecord } from '../src/engine/driverCareer/offers';
import { dcStore, type KV } from '../src/engine/driverCareer/saves';
import { nextSeries } from '../src/engine/driverCareer/series';
import type { DCAttrs } from '../src/engine/driverCareer/types';
import type { Career } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };
