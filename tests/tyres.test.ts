// Validação dos pneus históricos 2010–2021: gama de cada temporada, cores, nomes, seleção por GP,
// estratégia, IA e regra dos compostos. Impede que futuras mudanças removam ou acrescentem compostos.
import { getRegs } from '../src/data/regulations';
import { SEASONS } from '../src/data/seasons';
import { getTrack } from '../src/data/tracks';
import { COMPOUND_NAMES, COMPOUND_NAMES_EN, GP_TYRES, SOFTNESS, TYRE_RANGE } from '../src/data/tyres';
import { createCareer } from '../src/engine/career';
import { initRace, requestPit, stepLap, tyreModel } from '../src/engine/race';
import { Rng } from '../src/engine/rng';
import { eventRegs, gpSelection, isDryCompound } from '../src/engine/tyres';
import type { Career, Compound, DryCompound, RaceState } from '../src/engine/types';
import { createWeekend, runFullQuali, startTyresFromQuali } from '../src/engine/weekend';

let failures = 0;
const fails: Record<number, number> = {};
let year = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; fails[year] = (fails[year] ?? 0) + 1; console.error(`FALHA [${year}]:`, msg); } };

