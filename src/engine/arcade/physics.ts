// Física arcade do carro: simples e responsiva, mas coerente — aceleração limitada por
// potência, marcha e tração; frenagem limitada por freios e aderência (com travamento);
// curvas limitadas pela aderência mecânica + aerodinâmica, com transferência de peso,
// sub/sobre-esterço, derrapagem e perda de controle.
import { clamp } from '../rng';
import { type Circuit, type Surface, inLimiterZone, locate, surfaceAt } from './circuit';
import type { Effects } from './damage';
import { autoShift, manualShift, powerCurve, rpmFrac, rpmOf, type GearMode } from './gearbox';
import { G, RHO, type CarSpec } from './spec';

export interface Controls {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // −1 (esquerda) .. 1 (direita)
  shiftUp?: boolean;
  shiftDown?: boolean;
  /** DRS pedido (segurar) e KERS/ERS manual (segurar). */
  drs?: boolean;
  boost?: boolean;
}

export const NO_INPUT: Controls = { throttle: 0, brake: 0, steer: 0 };
