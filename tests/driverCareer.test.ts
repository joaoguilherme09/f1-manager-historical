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

const input = (extra: Partial<DCDriverInput> = {}): DCDriverInput => ({
  first: 'Ayrton', last: 'Teste', nat: '🇧🇷', age: 19, number: 7, look: { helmet: '#ffd400', helmet2: '#00a650', design: 'faixa' }, attrs: defaultAttrs(), ...extra,
});
const mk = (year = 2017, slot = 'dc1', extra: Partial<DCDriverInput> = {}) =>
  prepareDriverCareer({ name: '', year, difficulty: 'realista', slot, driver: input(extra) });
const firstFree = (dc: DriverCareer) => teamChoices(dc).find((t) => t.free > 0)!;
const start = (year = 2017, slot = 'dc1', extra: Partial<DCDriverInput> = {}) => { const dc = mk(year, slot, extra); chooseTeam(dc, firstFree(dc).teamId); return dc; };
const playSeason = (dc: DriverCareer) => { let g = 0; while (dc.phase === 'season' && g++ < 30) { const e = simulateRound(dc); if (e) { assert(false, e); break; } } };
const strong = (v: number): DCAttrs => ({ quali: v, race: v, consistency: v, tyres: v, experience: v });
const boost = (dc: DriverCareer, v: number) => { dc.player.attrs = strong(v); dc.player.seasonStart = strong(v); syncPlayer(dc); };
const memKV = (): KV => { const m = new Map<string, unknown>(); return { get: async (k) => m.get(k) as never, set: async (k, v) => { m.set(k, v); }, del: async (k) => { m.delete(k); } }; };

// ---------- 1. criar um piloto personalizado ----------
{
  assert(validateDriverInput(input({ first: ' ' })), '1. nome vazio é recusado');
  assert(validateDriverInput(input({ age: 15 })), '1. idade fora do limite é recusada');
  assert(validateDriverInput(input({ number: 0 })), '1. número de carro inválido é recusado');
  assert(validateDriverInput(input({ attrs: strong(80) })), '1. atributos acima do total de pontos são recusados');
  assert(!validateDriverInput(input()), '1. piloto padrão é válido');
  assert(attrsTotal(defaultAttrs()) <= 340, '1. atributos padrão respeitam o orçamento');
  const dc = mk();
  assert(dc.player.first === 'Ayrton' && dc.player.last === 'Teste' && dc.player.number === 7 && dc.player.nat === '🇧🇷', '1. dados pessoais gravados');
  assert(dc.player.born === 2017 - 19 && dc.player.look.design === 'faixa', '1. idade e aparência gravadas');
  const r = ratingsOf(dc.series!, PLAYER_ID), exp = ratingsFromAttrs(dc.player.attrs);
  assert(r.pace === exp.pace && r.racecraft === exp.racecraft && r.tyre === exp.tyre, '1. atributos viram as avaliações usadas pela simulação');
  assert(DRIVERS[PLAYER_ID]?.name === 'Ayrton Teste', '1. piloto registrado na base de pilotos');
}
