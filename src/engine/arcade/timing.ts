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

export function newTiming(): Timing {
  return {
    lap: 0, lapStart: 0, sectorStart: 0, sector: 0, current: [], valid: true, out: true, inLap: false, topKmh: 0,
    laps: [], best: null, bestSectors: [null, null, null], warnings: 0, running: false,
  };
}

/** Começa a volta de saída (o carro deixou a vaga do box). */
export function startOutLap(t: Timing, clock: number) {
  t.running = true; t.out = true; t.inLap = false; t.valid = false; t.reason = 'Volta de saída';
  t.lapStart = clock; t.sectorStart = clock; t.sector = 0; t.current = []; t.topKmh = 0;
}

/** Invalida a volta em andamento (o motivo aparece no HUD e no registro). */
export function invalidate(t: Timing, reason: string) {
  if (!t.valid || t.out) return false;
  t.valid = false; t.reason = reason;
  return true;
}

export interface TimingEvents {
  sector?: { idx: number; time: number; best: boolean };
  lap?: LapRecord;
}
