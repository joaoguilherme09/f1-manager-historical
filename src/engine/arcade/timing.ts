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

/**
 * Atualiza a cronometragem com o deslocamento do passo (de `prevS` a `s`). Os setores precisam
 * ser fechados em ordem; um salto grande demais num passo é um atalho e anula a volta.
 */
export function updateTiming(t: Timing, c: Circuit, prevS: number, s: number, clock: number, compound: Compound, kmh: number, inPit: boolean): TimingEvents {
  const ev: TimingEvents = {};
  if (!t.running) return ev;
  t.topKmh = Math.max(t.topKmh, kmh);
  const step = forwardGap(prevS, s, c.length);
  if (step > c.length / 2) return ev; // andou para trás
  if (step > 45) invalidate(t, 'Atalho');
  if (inPit && !t.out) t.inLap = true;
  // setores 1 e 2
  if (t.sector < 2) {
    const mark = c.sectors[t.sector];
    if (forwardGap(prevS, mark, c.length) <= step && step > 0) {
      const time = clock - t.sectorStart;
      t.current.push(time);
      const best = !t.out && t.valid && (t.bestSectors[t.sector] === null || time < t.bestSectors[t.sector]!);
      if (best) t.bestSectors[t.sector] = time;
      ev.sector = { idx: t.sector, time, best };
      t.sector++; t.sectorStart = clock;
    }
  }
  // linha de chegada
  const crossed = prevS > s && prevS - s > c.length / 2;
  if (crossed && t.out && inPit) {
    // a linha de chegada passa pelo pit lane: a volta de saída só termina na pista
    t.sector = 0; t.current = []; t.sectorStart = clock;
    return ev;
  }
  if (crossed) {
    if (t.sector === 2 || t.out) {
      const time = clock - t.lapStart;
      const s3 = clock - t.sectorStart;
      const rec: LapRecord = {
        n: t.laps.length + 1, time, sectors: [t.current[0] ?? 0, t.current[1] ?? 0, s3], valid: t.valid && !t.out,
        reason: t.valid && !t.out ? undefined : t.reason, compound, out: t.out, inLap: t.inLap, topKmh: Math.round(t.topKmh),
      };
      if (t.sector === 2 && rec.valid && (t.bestSectors[2] === null || s3 < t.bestSectors[2]!)) t.bestSectors[2] = s3;
      if (rec.valid && (t.best === null || time < t.best)) t.best = time;
      t.laps.push(rec);
      ev.lap = rec;
    }
    t.lap++; t.lapStart = clock; t.sectorStart = clock; t.sector = 0; t.current = [];
    // passar pela linha dentro do pit lane (sem parar) faz da próxima uma volta de saída
    t.out = inPit; t.valid = !inPit; t.reason = inPit ? 'Volta de saída' : undefined; t.inLap = false; t.topKmh = 0;
  }
  return ev;
}

/** Volta ideal (soma dos melhores setores). */
export function idealLap(t: Timing) {
  const [a, b, c] = t.bestSectors;
  return a !== null && b !== null && c !== null ? a + b + c : null;
}

/** Formata tempo de volta (1:23.456). */
export function fmtLap(t: number | null | undefined) {
  if (t === null || t === undefined || !isFinite(t)) return '—';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** Formata diferença (+0.123 / −0.456). */
export function fmtDelta(d: number) {
  return `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(3)}`;
}
