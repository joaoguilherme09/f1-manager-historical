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
