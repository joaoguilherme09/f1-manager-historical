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

/** Equipe da temporada pronta para computeAttrs (mesmo construtor das carreiras, semente fixa). */
export function seasonTeam(year: number, teamId: string): TeamState {
  const def = SEASONS[year]?.teams.find((t) => t.id === teamId);
  if (!def) throw new Error(`Equipe ${teamId} não existe em ${year}`);
  let seed = year * 131;
  for (const ch of teamId) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  return buildTeam(def, year, new Rng(seed));
}

export interface SpecInput {
  year: number;
  trackId: string;
  team: TeamState;
  driverId: string;
  /** Avaliações do piloto; sem elas usa as do banco de dados para o ano. */
  ratings?: DriverRatings;
}

export function buildSpec(o: SpecInput): CarSpec {
  const regs = getRegs(o.year);
  const track: TrackDef = getTrack(o.trackId);
  const attrs = computeAttrs(o.team, o.year);
  const def = DRIVERS[o.driverId];
  const ratings = o.ratings ?? driverRatings(def, o.year);
  const experience = experienceOf(o.driverId, o.year);
  const mods = driverMods(ratings, experience);
  const hybrid: CarSpec['hybrid'] = regs.ers ? 'ers' : regs.kers ? 'kers' : 'none';

  const power = (ICE_KW[o.year] ?? 550) * 1000 * (1 + (o.team.parts.engine - 92) * 0.004);
  // asa escolhida para o circuito: menos arrasto onde o motor pesa mais
  const vmaxKmh = 318 + (1 - track.downforce) * 38 + (attrs.topSpeed - 85) * 0.5 - (regs.wideCars ? 6 : 0);
  const vmax = vmaxKmh / 3.6;
  const cdA = (2 * power) / (RHO * vmax ** 3);
  const wing = 0.78 + 0.42 * track.downforce;
  const kDown = 0.0031 * wing * (regs.wideCars ? 1.2 : 1) * (1 + (attrs.downforce - 85) * 0.006) * (1 + (attrs.aeroEff - 85) * 0.002);
  const mu = 1.72 * (1 + (attrs.cornering - 85) * 0.0025);
  const gears = regs.engineType === 'V8' ? 7 : 8;
  const top = vmax * 1.04;
  const gearTop = Array.from({ length: gears }, (_, i) => top * Math.pow((i + 1) / gears, 0.72));

  return {
    year: o.year, trackId: o.trackId, teamId: o.team.id, teamName: o.team.name, color: o.team.color, color2: o.team.color2,
    driverId: o.driverId, driverName: def?.name ?? o.driverId, driverCode: def?.code ?? o.driverId.slice(0, 3).toUpperCase(),
    ratings, attrs, mods,
    mass: MIN_MASS[o.year] ?? 700,
    power, cdA, mu, kDown,
    brakeMax: 5.2 * G * (1 + (attrs.stability - 85) * 0.002),
    traction: 1.05 * (1 + (attrs.acceleration - 85) * 0.003),
    wheelbase: regs.wideCars ? 3.6 : 3.4,
    length: regs.wideCars ? 5.6 : 5.1,
    width: regs.wideCars ? 2.0 : 1.8,
    gears, gearTop,
    rpmMax: regs.engineType === 'V8' ? 18000 : 15000,
    rpmIdle: regs.engineType === 'V8' ? 5000 : 4000,
    shiftTime: 0.05,
    vmax,
    drs: regs.drs, drsFree: regs.drs && o.year <= 2012,
    hybrid,
    hybridPower: hybrid === 'ers' ? 120_000 : hybrid === 'kers' ? 60_000 : 0,
    hybridEnergy: hybrid === 'ers' ? 4_000_000 : hybrid === 'kers' ? 400_000 : 0,
    fuelPerKm: (regs.fuelKg / Math.max(1, track.laps * track.lengthKm)) * 0.98,
    wearMul: clamp(1 + (85 - attrs.reliability) * 0.02, 0.6, 1.8) * mods.mechanical,
    tyreWearMul: clamp(1 - (attrs.tyreCare - 85) * 0.01, 0.75, 1.3) * mods.tyreWear,
    halo: regs.halo,
    wide: regs.wideCars,
  };
}
