// Testes do mercado avançado: condições contratuais, exigências e atividade da IA.
import { DRIVERS } from '../src/data/drivers';
import { aiMarketTick } from '../src/engine/aiMarket';
import { closeSeason, createCareer, signDriver, startNextSeason } from '../src/engine/career';
import { driverDemands, evaluateContract, noTerms, suggestGoal, teamTier } from '../src/engine/contracts';
import { contractTeam, ratingsOf, teamDrivers } from '../src/engine/people';
import { initRace } from '../src/engine/race';
import type { Career, ContractTerms } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };

const PT = 'williams';
const base = createCareer({ name: 't', year: 2012, teamId: PT, difficulty: 'realista', simMode: 'hibrido', slot: 't' });
const json = JSON.stringify(base);
const fresh = () => JSON.parse(json) as Career;
const terms = (t: Partial<ContractTerms>): ContractTerms => ({ ...noTerms(), ...t });
const others = (c: Career) => Object.keys(c.drivers).filter((d) => contractTeam(c.drivers[d]) && contractTeam(c.drivers[d]) !== PT && !DRIVERS[d].custom);
