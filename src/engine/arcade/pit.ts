// Boxes: entrada (manual ou assistida), limitador automático, parada alinhada na vaga da equipe,
// serviço, verificação de tráfego, liberação e saída pela linha dos boxes.
import type { Compound } from '../types';
import { type Circuit, inPitRange, wrapS } from './circuit';
import { signedGap } from './geometry';
import type { CarState } from './physics';

export type PitPhase = 'none' | 'entry' | 'lane' | 'service' | 'hold' | 'exit';

export interface PitService {
  /** Composto do jogo novo (null = mantém os pneus atuais). */
  compound: Compound | null;
  /** Combustível (kg) a completar — só nos treinos, com o carro na garagem. */
  fuelTo: number | null;
}

export interface PitState {
  phase: PitPhase;
  /** O jogador pediu box (tecla P) — com assistência, o carro é levado até a vaga. */
  requested: boolean;
  /** O carro está sendo guiado pela linha dos boxes. */
  auto: boolean;
  /** Vaga da equipe (m). */
  boxS: number;
  service: PitService;
  serviceLeft: number;
  serviceTotal: number;
  /** O jogador pediu para aguardar antes da liberação. */
  wait: boolean;
  /** Velocidade (km/h) ao cruzar a linha do limitador — fiscalizada. */
  entrySpeed: number | null;
  stops: number;
}

export function newPit(boxS: number): PitState {
  return {
    phase: 'none', requested: false, auto: false, boxS, service: { compound: null, fuelTo: null },
    serviceLeft: 0, serviceTotal: 0, wait: false, entrySpeed: null, stops: 0,
  };
}

/** Vaga da equipe: os boxes seguem a ordem das equipes no grid da temporada. */
export function boxFor(c: Circuit, teamIndex: number) {
  return c.pit.boxes[Math.max(0, Math.min(c.pit.boxes.length - 1, teamIndex))];
}

/** Tempo de serviço (s): troca de pneus de 2,4 a 3,4 s; abastecimento na garagem a 5 kg/s. */
export function serviceTime(sv: PitService, fuelNow: number, crew: number) {
  let t = 0;
  if (sv.compound) t += 2.4 + (1 - crew) * 1.0;
  if (sv.fuelTo !== null && sv.fuelTo > fuelNow) t += (sv.fuelTo - fuelNow) / 5 + 1;
  return Math.max(t, 1.2); // conferência mínima antes de soltar o carro
}

/** O carro está na faixa dos boxes (entre a entrada e a saída, do lado do pit lane)? */
export function inPitLane(c: Circuit, car: CarState) {
  return car.surface === 'pit' && inPitRange(c, car.s);
}

/** Distância (m) até a vaga, no sentido da corrida (negativa se já passou). */
export const gapToBox = (c: Circuit, car: CarState, boxS: number) => signedGap(car.s, boxS, c.length);

/** O carro chegou à vaga e está quase parado? */
export function atBox(c: Circuit, car: CarState, boxS: number) {
  return Math.abs(gapToBox(c, car, boxS)) < 6 && Math.abs(car.u) < 2.5 && inPitLane(c, car);
}

/** Alinha o carro na vaga (automático): posição, direção e velocidade zeradas. */
export function alignInBox(c: Circuit, car: CarState, boxS: number) {
  const s = wrapS(c, boxS);
  const i = Math.floor(s / c.ds) % c.n;
  const d = c.pit.side * (c.pit.laneOffset + 2.2);
  car.x = c.x[i] + c.nx[i] * d; car.y = c.y[i] + c.ny[i] * d;
  car.h = Math.atan2(c.ty[i], c.tx[i]);
  car.u = 0; car.v = 0; car.r = 0; car.s = s; car.d = d; car.hint = i; car.gear = 1; car.steer = 0;
  car.surface = 'pit';
}

/** Tráfego no pit lane atrás da vaga (sem adversários nesta etapa: sempre livre). */
export function trafficClear(others: { s: number; inPit: boolean }[], c: Circuit, boxS: number) {
  return !others.some((o) => o.inPit && signedGap(o.s, boxS, c.length) > 0 && signedGap(o.s, boxS, c.length) < 60);
}
