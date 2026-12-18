// Rivalidades dinâmicas: nascem só de acontecimentos da simulação (toques, ordens ignoradas,
// disputas apertadas, declarações) e esfriam com o tempo. Nada de rivalidade artificial por temporada.
import { clamp, round1 } from '../rng';
import type { Career, Rivalry, RivalryKind } from '../types';
import { paddock } from './state';

/** Intensidade mínima para a rivalidade ser reconhecida pelo paddock. */
export const RIVALRY_ON = 28;
export const RIVALRY_OFF = 15;

const pairKey = (kind: RivalryKind, a: string, b: string) => `${kind}:${[a, b].sort().join('|')}`;

export function findRivalry(career: Career, a: string, b: string): Rivalry | null {
  return paddock(career).rivalries.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a)) ?? null;
}

export function activeRivalries(career: Career): Rivalry[] {
  return paddock(career).rivalries.filter((r) => r.active).sort((x, y) => y.intensity - x.intensity);
}

/** Rivalidades (ativas ou antigas) que envolvem um piloto ou equipe. */
export function rivalriesOf(career: Career, id: string): Rivalry[] {
  return paddock(career).rivalries.filter((r) => r.a === id || r.b === id).sort((x, y) => y.intensity - x.intensity);
}

export interface BumpResult { rivalry: Rivalry; created: boolean; escalated: boolean; reignited: boolean }
