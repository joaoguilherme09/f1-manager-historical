// Especificação física do carro na pilotagem arcade, derivada dos sistemas existentes:
// atributos do carro (computeAttrs), regulamento da temporada (getRegs/eventRegs),
// características do circuito (TrackDef) e avaliações do piloto (driverRatings).
import { DRIVERS } from '../../data/drivers';
import { getRegs } from '../../data/regulations';
import { SEASONS } from '../../data/seasons';
import { getTrack } from '../../data/tracks';
import { computeAttrs } from '../car';
import { buildTeam } from '../career';
import { driverRatings } from '../people';
import { Rng, clamp } from '../rng';
import type { AttrId, DriverRatings, TeamState, TrackDef } from '../types';

export const G = 9.81;
export const RHO = 1.2;

/** Como as avaliações do piloto entram na física (pequenas diferenças, nunca dominantes). */
export interface DriverMods {
  /** Ritmo de classificação → aderência máxima com pneus novos. */
  grip: number;
  /** Ritmo de corrida → quanto a aderência cai com o desgaste dos pneus. */
  degradation: number;
  /** Consistência → estabilidade (menos sobre-esterço repentino). */
  stability: number;
  /** Experiência → frenagem no limite sem travar e cuidado mecânico. */
  brakeSkill: number;
  mechanical: number;
  /** Gestão de pneus → desgaste dos pneus. */
  tyreWear: number;
  experience: number;
}

export interface CarSpec {
  year: number;
  trackId: string;
  teamId: string;
  teamName: string;
  color: string;
  color2: string;
  driverId: string;
  driverName: string;
  driverCode: string;
  ratings: DriverRatings;
  attrs: Record<AttrId, number>;
  mods: DriverMods;
  /** Massa mínima do regulamento (kg, com piloto e sem combustível). */
  mass: number;
  /** Potência do motor a combustão (W). */
  power: number;
  cdA: number;
  /** Coeficiente de atrito base e ganho aerodinâmico (aceleração extra por v²). */
  mu: number;
  kDown: number;
  /** Desaceleração máxima do sistema de freios (m/s²). */
  brakeMax: number;
  /** Fator de tração (aceleração longitudinal máxima / aderência). */
  traction: number;
  wheelbase: number;
  length: number;
  width: number;
  gears: number;
  /** Velocidade (m/s) de cada marcha no limite de giro. */
  gearTop: number[];
  rpmMax: number;
  rpmIdle: number;
  shiftTime: number;
  /** Velocidade máxima teórica (m/s) só com o motor a combustão. */
  vmax: number;
  /** Recursos que existem no regulamento da temporada. */
  drs: boolean;
  /** 2011–2012: DRS livre nos treinos e na classificação; a partir de 2013, só nas zonas. */
  drsFree: boolean;
  hybrid: 'none' | 'kers' | 'ers';
  /** KERS: 60 kW por até 400 kJ/volta. ERS: 120 kW, 4 MJ de bateria. */
  hybridPower: number;
  hybridEnergy: number;
  /** Consumo de combustível (kg/km) em ritmo de corrida. */
  fuelPerKm: number;
  /** Multiplicador de desgaste mecânico (confiabilidade do carro). */
  wearMul: number;
  /** Multiplicador de desgaste de pneus (carro × piloto). */
  tyreWearMul: number;
  halo: boolean;
  wide: boolean;
}

/** Massa mínima (kg) por temporada — regulamento técnico, com piloto. */
const MIN_MASS: Record<number, number> = {
  2010: 620, 2011: 640, 2012: 640, 2013: 642, 2014: 691, 2015: 702, 2016: 702, 2017: 728, 2018: 734, 2019: 743, 2020: 746, 2021: 752,
};
/** Potência aproximada do motor a combustão (kW) por temporada. */
const ICE_KW: Record<number, number> = {
  2010: 560, 2011: 560, 2012: 560, 2013: 565, 2014: 450, 2015: 470, 2016: 500, 2017: 520, 2018: 540, 2019: 550, 2020: 560, 2021: 555,
};

/** Temporadas F1 da carreira do piloto antes do ano escolhido. */
export function experienceOf(driverId: string, year: number) {
  const def = DRIVERS[driverId];
  if (!def) return 0;
  let n = 0;
  for (const [a, b] of def.avail) for (let y = a; y <= b && y < year; y++) n++;
  return n;
}

export function driverMods(r: DriverRatings, experience: number): DriverMods {
  const e = Math.min(experience, 10);
  return {
    grip: 1 + (r.pace - 85) * 0.0012,
    degradation: clamp(1 - (r.racecraft - 85) * 0.008, 0.75, 1.3),
    stability: clamp((r.consistency - 60) / 40, 0, 1),
    brakeSkill: 1 + e * 0.006,
    mechanical: clamp(1 - e * 0.02, 0.8, 1),
    tyreWear: clamp(1 - (r.tyre - 85) * 0.012, 0.7, 1.4),
    experience,
  };
}
