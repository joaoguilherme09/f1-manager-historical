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

export interface CarState {
  x: number;
  y: number;
  /** Direção do carro (rad) e velocidades no referencial do carro: u para frente, v lateral (m/s), r guinada (rad/s). */
  h: number;
  u: number;
  v: number;
  r: number;
  gear: number;
  rpm: number;
  shiftTimer: number;
  steer: number;
  throttle: number;
  brake: number;
  /** Posição na pista. */
  hint: number;
  s: number;
  d: number;
  surface: Surface;
  /** Todas as rodas além da linha branca. */
  allOff: boolean;
  fuel: number;
  /** Energia híbrida: armazenada, usada e recuperada na volta (J). */
  energy: number;
  deployLap: number;
  harvestLap: number;
  boosting: boolean;
  drsOpen: boolean;
  wheelspin: number;
  lockup: number;
  /** Ângulo de deriva (rad) — quanto o carro anda de lado. */
  slip: number;
  limiter: boolean;
  reverse: boolean;
  stillTime: number;
  odometer: number;
}

export interface StepEnv {
  circuit: Circuit;
  effects: Effects;
  /** Aderência dos pneus (composto × desgaste × piloto). */
  tyreGrip: number;
  gearMode: GearMode;
  /** Limitador de velocidade ligado (km/h) ou null. */
  limiterKmh: number | null;
  /** Componente com falha que tira o carro de ação (sem tração). */
  disabled?: boolean;
}

export interface StepOut {
  meters: number;
  shifts: number;
  impact?: { vn: number; zone: 'front' | 'side' | 'rear' };
  refused?: string;
  /** Uso da aderência (0..1+) e velocidade de escorregamento, para o desgaste dos pneus. */
  usage: number;
  slide: number;
  braking: number;
  rpmRel: number;
}

const SURFACE_GRIP: Record<Surface, number> = { asphalt: 1, kerb: 0.92, pit: 1, runoff: 0.93, grass: 0.45, gravel: 0.38, barrier: 0.6, pitwall: 0.6 };
/**
 * Resistência extra ao rolamento: a0 (some com o carro parado, para ele conseguir sair devagar),
 * a1·u e a2·u² (m/s²). Grama freia; brita freia muito.
 */
const SURFACE_DRAG: Record<Surface, [number, number, number]> = {
  asphalt: [0, 0, 0], kerb: [0.2, 0, 0], pit: [0, 0, 0], runoff: [0.1, 0, 0], grass: [0.8, 0.03, 0.0026],
  gravel: [2, 0.12, 0.02], barrier: [2, 0, 0], pitwall: [2, 0, 0],
};
const surfDrag = (sf: Surface, u: number) => { const [a0, a1, a2] = SURFACE_DRAG[sf]; return a0 * Math.min(1, u / 3) + a1 * u + a2 * u * u; };

export function initCar(spec: CarSpec, c: Circuit, s: number, d: number, fuel: number): CarState {
  const i = Math.floor(((s % c.length) + c.length) % c.length / c.ds) % c.n;
  const x = c.x[i] + c.nx[i] * d, y = c.y[i] + c.ny[i] * d;
  return {
    x, y, h: Math.atan2(c.ty[i], c.tx[i]), u: 0, v: 0, r: 0, gear: 1, rpm: spec.rpmIdle, shiftTimer: 0,
    steer: 0, throttle: 0, brake: 0, hint: i, s, d, surface: 'asphalt', allOff: false, fuel,
    energy: spec.hybrid === 'ers' ? spec.hybridEnergy * 0.5 : spec.hybridEnergy, deployLap: 0, harvestLap: 0,
    boosting: false, drsOpen: false, wheelspin: 0, lockup: 0, slip: 0, limiter: false, reverse: false, stillTime: 0, odometer: 0,
  };
}

/** Ângulo máximo das rodas (rad): esterço sensível à velocidade, como num jogo de teclado. */
export const maxSteerAt = (u: number) => 0.45 / (1 + Math.abs(u) / 28);

/** Velocidade em km/h. */
export const kmh = (car: CarState) => Math.hypot(car.u, car.v) * 3.6;

/** DRS pode abrir aqui? (regulamento da temporada + zona ou uso livre nos treinos de 2011–2012). */
export function drsAllowed(spec: CarSpec, c: Circuit, s: number) {
  if (!spec.drs) return false;
  if (spec.drsFree) return true;
  return c.drs.some((z) => (z.end >= z.start ? s >= z.start && s <= z.end : s >= z.start || s <= z.end));
}
