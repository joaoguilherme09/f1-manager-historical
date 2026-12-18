// Detecção de acontecimentos: compara o estado da simulação com a última fotografia do paddock e
// lê o resultado de cada GP. Só vira notícia o que de fato aconteceu na simulação.
import { DRIVERS } from '../../data/drivers';
import { ENTRANT_KIND_LABEL } from '../../data/entrants';
import { ENGINES, getRegs } from '../../data/regulations';
import { AERO_PARTS, computeAttrs, overallScore } from '../car';
import { standings } from '../career';
import { contractEnd, engineContracts, plannedSupplier } from '../engines';
import { contractTeam, driverAge, isEligible } from '../people';
import type { Career, EngineSupplier, EventResult, PaddockSnapshot, PartId, TeamState, WeekendState } from '../types';
import type { PEvent } from './news';
import { surname } from './state';

const TRACKED: PartId[] = [...AERO_PARTS, 'suspension', 'brakes'];

/** Posição de cada equipe pela qualidade do carro (1 = melhor). */
export function carRanks(career: Career): Record<string, number> {
  const order = [...career.teamOrder].filter((t) => career.teams[t])
    .sort((a, b) => overallScore(computeAttrs(career.teams[b], career.year)) - overallScore(computeAttrs(career.teams[a], career.year)));
  return Object.fromEntries(order.map((t, i) => [t, i + 1]));
}
