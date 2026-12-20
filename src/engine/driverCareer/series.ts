// Campeonato de base (F2/GP2) do Driver Career. Reaproveita a estrutura `Career` do motor para que
// treinos, classificação e corridas usem exatamente a mesma simulação do Team Management.
import { DRIVERS } from '../../data/drivers';
import { feederCalendar, feederTeams, type FeederTeamDef } from '../../data/feeder';
import { FIRST, FLAGS, LAST } from '../../data/names';
import { SAVE_VERSION } from '../career';
import { computeAttrs, overallScore } from '../car';
import { driverRatings, ensureDriverState, ratingsOf, teamDrivers } from '../people';
import { Rng, clamp, round1 } from '../rng';
import type { Career, Difficulty, DriverDef, PartId, TeamState } from '../types';
import { PLAYER_ID } from './driver';

/** Prefixo dos pilotos gerados pelo jogo para a categoria de base. */
export const GEN_PREFIX = 'f2_';
/** Carro único: o nível das peças só reflete a operação da equipe (diferenças pequenas). */
const PART_BASE = 57;
const PARTS: PartId[] = ['frontWing', 'rearWing', 'nose', 'sidepods', 'floor', 'diffuser', 'suspension', 'brakes', 'engine', 'gearbox', 'cooling'];

function feederTeamState(def: FeederTeamDef, rng: Rng, prev?: TeamState): TeamState {
  const lvl = PART_BASE + (def.strength - 70) * 0.12;
  const parts = Object.fromEntries(PARTS.map((p) => [p, round1(lvl + rng.range(-0.4, 0.4))])) as Record<PartId, number>;
  return {
    id: def.id, name: def.name, short: def.short, chassis: 'Carro único', engine: 'renault', engineLabel: 'Motor único', works: false,
    color: def.color, color2: def.color2, parts, aeroBias: 0, reliabilityBase: round1(84 + (def.strength - 70) * 0.15),
    balance: 0, budget: 0, prestige: def.strength, facilities: { windTunnel: 3, cfd: 3, simulator: 3, factory: 3, marketing: 3 },
    facUpgrade: null, projects: [], devGain: 0, seasonSpend: 0, engineUses: {}, enginePenaltyPending: {}, ledger: [],
    lastConstructorPos: prev?.lastConstructorPos ?? 0,
  };
}
