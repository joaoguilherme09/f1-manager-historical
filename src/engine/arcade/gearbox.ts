// Câmbio sequencial: automático (padrão) ou manual (E sobe, Q reduz).
import { clamp } from '../rng';
import type { CarSpec } from './spec';

export type GearMode = 'auto' | 'manual';

/** Giro do motor na marcha atual. */
export function rpmOf(spec: CarSpec, gear: number, u: number) {
  const top = spec.gearTop[clamp(gear, 1, spec.gears) - 1];
  return spec.rpmIdle + (spec.rpmMax - spec.rpmIdle) * clamp(Math.abs(u) / top, 0, 1.03);
}
