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

/** Marcha mais alta utilizável (danos no câmbio podem tirar as últimas). */
export const maxGear = (spec: CarSpec, lost: number) => Math.max(1, spec.gears - lost);

/** Decisão do câmbio automático: sobe perto do corte, reduz quando a marcha de baixo ainda cabe no giro. */
export function autoShift(spec: CarSpec, gear: number, u: number, lost: number): number {
  const top = maxGear(spec, lost);
  if (gear < top && rpmFrac(spec, gear, u) > 0.965) return gear + 1;
  if (gear > 1 && rpmFrac(spec, gear - 1, u) < 0.88) return gear - 1;
  return gear > top ? top : gear;
}

/**
 * Troca manual. A eletrônica recusa uma redução que estouraria o giro (como nos carros reais)
 * e não deixa passar da marcha mais alta disponível.
 */
export function manualShift(spec: CarSpec, gear: number, dir: 1 | -1, u: number, lost: number): { gear: number; refused?: string } {
  const next = gear + dir;
  if (next < 1) return { gear };
  if (next > maxGear(spec, lost)) return { gear, refused: lost ? 'Marcha indisponível (câmbio danificado)' : undefined };
  if (dir < 0 && rpmFrac(spec, next, u) > 1.02) return { gear, refused: 'Redução recusada: giro alto demais' };
  return { gear: next };
}
