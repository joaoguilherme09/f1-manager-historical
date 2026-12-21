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
