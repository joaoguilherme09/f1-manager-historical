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

// 1) Equipe oferece assento 1 a um piloto de destaque: o pacote fica mais atraente
{
  const c = fresh();
  const star = others(c).sort((a, b) => ratingsOf(c, b).overall - ratingsOf(c, a).overall)[0];
  const e1 = evaluateContract(c, star, { salary: 0, years: 2, terms: terms({ seat: 1 }), when: 'next' });
  const e0 = evaluateContract(c, star, { salary: 0, years: 2, terms: noTerms(), when: 'next' });
  assert(e1.needed < e0.needed || e0.hard > 0, `assento 1 reduz a pretensão de ${star} (${e1.needed} x ${e0.needed})`);
  assert(evaluateContract(c, star, { salary: e1.needed * 1.2, years: 2, terms: terms({ seat: 1 }), when: 'next' }).ok, 'destaque aceita assento 1 com salário adequado');
}
