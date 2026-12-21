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
