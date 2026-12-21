// Câmbio sequencial: automático (padrão) ou manual (E sobe, Q reduz).
import { clamp } from '../rng';
import type { CarSpec } from './spec';

export type GearMode = 'auto' | 'manual';

/** Giro do motor na marcha atual. */
export function rpmOf(spec: CarSpec, gear: number, u: number) {
  const top = spec.gearTop[clamp(gear, 1, spec.gears) - 1];
  return spec.rpmIdle + (spec.rpmMax - spec.rpmIdle) * clamp(Math.abs(u) / top, 0, 1.03);
}

/** Fração do giro máximo (1 = limitador). */
export const rpmFrac = (spec: CarSpec, gear: number, u: number) => Math.abs(u) / spec.gearTop[clamp(gear, 1, spec.gears) - 1];

/** Curva de potência: cheia no alto do giro, fraca em giro baixo, corte no limitador. */
export function powerCurve(rf: number) {
  if (rf >= 1.0) return 0;
  if (rf < 0.3) return 0.35 + rf;
  return Math.min(1, 0.62 + 0.42 * rf);
}
