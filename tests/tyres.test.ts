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

// ---------- Cadastro oficial (fonte da verdade do pedido) ----------
const NAMED4 = ['Supermacio', 'Macio', 'Médio', 'Duro'];
const NAMED5 = ['Ultramacio', ...NAMED4];
const NAMED7 = ['Hipermacio', 'Ultramacio', 'Supermacio', 'Macio', 'Médio', 'Duro', 'Superduro'];
const CODES = ['C1', 'C2', 'C3', 'C4', 'C5'];
const EXPECTED: Record<number, { supplier: string; dry: string[] }> = {
  2010: { supplier: 'Bridgestone', dry: NAMED4 },
  2011: { supplier: 'Pirelli', dry: NAMED4 }, 2012: { supplier: 'Pirelli', dry: NAMED4 }, 2013: { supplier: 'Pirelli', dry: NAMED4 },
  2014: { supplier: 'Pirelli', dry: NAMED4 }, 2015: { supplier: 'Pirelli', dry: NAMED4 },
  2016: { supplier: 'Pirelli', dry: NAMED5 }, 2017: { supplier: 'Pirelli', dry: NAMED5 },
  2018: { supplier: 'Pirelli', dry: NAMED7 },
  2019: { supplier: 'Pirelli', dry: CODES }, 2020: { supplier: 'Pirelli', dry: CODES }, 2021: { supplier: 'Pirelli', dry: CODES },
};
const EN: Record<string, string> = {
  Hipermacio: 'Hyper Soft', Ultramacio: 'Ultra Soft', Supermacio: 'Super Soft', Macio: 'Soft', Médio: 'Medium', Duro: 'Hard', Superduro: 'Super Hard',
};
// Cores de época que NÃO podem aparecer antes da estreia do composto
const PINK = '#ff6fb5', PURPLE = '#af52de', ICE = '#7fdbff';
const ERA_COLORS: Record<number, string[]> = {}; // preenchido abaixo por era
for (let y = 2010; y <= 2021; y++) {
  ERA_COLORS[y] =
    y === 2010 ? ['#30d158', '#8e8e93']
      : y === 2011 ? ['#ff3b30', '#ffd60a', '#f2f2f2', '#9ea3ad', '#5ac8fa', '#ff9500']
        : y <= 2015 ? ['#ff3b30', '#ffd60a', '#f2f2f2', '#ff9500', '#34c759', '#0a84ff']
          : y <= 2017 ? [PURPLE, '#ff3b30', '#ffd60a', '#f2f2f2', '#ff9500', '#34c759', '#0a84ff']
            : y === 2018 ? [PINK, PURPLE, '#ff3b30', '#ffd60a', '#f2f2f2', ICE, '#ff9500', '#34c759', '#0a84ff']
              : ['#ff3b30', '#ffd60a', '#f2f2f2', '#34c759', '#0a84ff'];
}

const run = (c: Career, r: RaceState, until = r.totalLaps) => { while (!r.finished && r.lap < until) { r.pausedFor = null; stepLap(c, r); } };
const report: { year: number; gps: number; hist: number; ai: string; wet: string; hard: number | null }[] = [];

