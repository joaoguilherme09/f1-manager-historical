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

export function buildSnap(career: Career): PaddockSnapshot {
  const seats: Record<string, string> = {}, next: Record<string, string> = {}, ends: Record<string, number> = {};
  for (const st of Object.values(career.drivers)) {
    if (st.teamId) seats[st.id] = st.teamId;
    if (st.nextTeamId) next[st.id] = st.nextTeamId;
    if (contractTeam(st)) ends[st.id] = st.contractEnd;
  }
  const g = career.grid;
  return {
    year: career.year,
    parts: Object.fromEntries(Object.values(career.teams).map((t) => [t.id, Object.fromEntries(TRACKED.map((p) => [p, t.parts[p]]))])),
    engineContracts: engineContracts(career).map((k) => k.id),
    bids: Object.fromEntries((g?.bids ?? []).map((b) => [b.id, b.stage])),
    forSale: Object.keys(g?.forSale ?? {}),
    seats, next, contractEnd: ends,
    feed: [],
    balance: Object.fromEntries(Object.values(career.teams).map((t) => [t.id, t.balance])),
    leader: career.results.length ? standings(career).drivers[0]?.d : undefined,
  };
}

function engineRel(year: number, s: EngineSupplier): number {
  return ENGINES[Math.min(Math.max(year, 2010), 2021)]?.[s]?.[1] ?? 85;
}
