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
