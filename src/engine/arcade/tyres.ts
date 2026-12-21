// Pneus na pilotagem arcade. Reaproveita o modelo de pneus da simulação (tyreModel / tyreDeg)
// e a seleção de compostos do GP (eventRegs): o desgaste de uma volta de corrida na
// simulação corresponde ao desgaste de uma volta pilotada no mesmo ritmo.
import { SEASONS } from '../../data/seasons';
import { getTrack } from '../../data/tracks';
import { tyreDeg, tyreModel } from '../race';
import { clamp } from '../rng';
import { eventRegs, isDryCompound, roleOf } from '../tyres';
import type { Compound, DryCompound, Regulations } from '../types';

export interface TyreContext {
  regs: Regulations;
  model: ReturnType<typeof tyreModel>;
  /** Compostos disponíveis no GP (secos da seleção + intermediário e chuva). */
  compounds: Compound[];
  lapLength: number;
  lapRef: number;
}

/** Etapa do calendário da temporada disputada no circuito (−1 se o circuito não esteve no ano). */
export function roundOf(year: number, trackId: string) {
  return SEASONS[year]?.calendar.findIndex((e) => e.track === trackId) ?? -1;
}

export function tyreContext(year: number, trackId: string): TyreContext {
  const r = roundOf(year, trackId);
  const regs = eventRegs(year, Math.max(0, r));
  const track = getTrack(trackId);
  return {
    regs, model: tyreModel(regs, track),
    compounds: [...regs.dryCompounds, 'I', 'W'],
    lapLength: track.lengthKm * 1000,
    lapRef: track.baseLap * regs.lapFactor,
  };
}

/** Aderência relativa do composto novo em pista seca (macio > médio > duro; pneus de chuva sofrem no seco). */
export function compoundGrip(ctx: TyreContext, c: Compound) {
  if (c === 'I') return 0.9;
  if (c === 'W') return 0.83;
  const role = roleOf(ctx.regs.dryCompounds as DryCompound[], c as DryCompound) ?? 'medium';
  const base = role === 'soft' ? 1.03 : role === 'hard' ? 0.975 : 1;
  return base * (1 + 0.01 * (ctx.regs.tyreShift?.[c] ?? 0));
}

/** Desgaste (%) equivalente a uma volta de corrida para o composto (mesma escala de tyreWearPct). */
export function wearPerLap(ctx: TyreContext, c: Compound) {
  const extra = isDryCompound(c) ? 1 : 2.4; // pneu de chuva derrete no seco
  return (72 / ctx.model.cliff[c]) * extra;
}

/** Fator de aderência pelo desgaste: converte a perda de tempo do modelo da simulação em perda de aderência. */
export function wearGrip(ctx: TyreContext, c: Compound, wear: number, degradation = 1) {
  const age = (wear / 72) * ctx.model.cliff[c];
  const lost = tyreDeg(ctx.model, c, age, 1) / Math.max(30, ctx.lapRef);
  return clamp(1 - lost * 1.9 * degradation, 0.55, 1);
}

/**
 * Desgaste por metro percorrido. `usage` (0..1+) é quanto da aderência está sendo usada,
 * e `slide` (m/s) a velocidade de escorregamento lateral: derrapar gasta muito mais pneu.
 */
export function wearPerMeter(ctx: TyreContext, c: Compound, usage: number, slide: number, mul: number) {
  const base = wearPerLap(ctx, c) / ctx.lapLength;
  return base * (0.45 + 0.75 * clamp(usage, 0, 1.4) + Math.min(6, slide * 0.35)) * mul;
}
