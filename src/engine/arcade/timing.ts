// Cronometragem: voltas, setores, melhor volta e validade (limites da pista e atalhos).
import type { Compound } from '../types';
import { type Circuit } from './circuit';
import { forwardGap } from './geometry';

export interface LapRecord {
  n: number;
  /** Tempo da volta (s). */
  time: number;
  sectors: [number, number, number];
  valid: boolean;
  reason?: string;
  compound: Compound;
  /** Volta de saída dos boxes (não cronometrada) ou volta de entrada. */
  out: boolean;
  inLap: boolean;
  topKmh: number;
}

export interface Timing {
  /** Volta em andamento (1 = primeira volta lançada depois da saída). */
  lap: number;
  lapStart: number;
  sectorStart: number;
  /** Próximo setor a fechar (0, 1, 2). */
  sector: number;
  current: number[];
  valid: boolean;
  reason?: string;
  out: boolean;
  inLap: boolean;
  topKmh: number;
  laps: LapRecord[];
  best: number | null;
  bestSectors: [number | null, number | null, number | null];
  /** Avisos de limite de pista na sessão. */
  warnings: number;
  /** A cronometragem só começa quando o carro deixa os boxes. */
  running: boolean;
}
