// Sessão de treino livre pilotada: junta física, pista, pneus, danos, boxes e cronometragem.
// Tudo é determinístico a partir da semente da sessão (útil para testes e para reproduzir bugs).
import { SEASONS } from '../../data/seasons';
import { Rng, clamp } from '../rng';
import type { Compound, DriverRatings, TeamState } from '../types';
import { drive, speedProfile } from './autopilot';
import { type Circuit, buildCircuit, inLimiterZone, inPitRange, pitPathOffset } from './circuit';
import {
  applyImpact, applyWear, checkFailures, damageSummary, effects, freshDamage, integrity, scrape, worstSeverity,
  COMPONENT_NAME, SEVERITY_NAME, type DamageState, type Effects, type Severity,
} from './damage';
import { forwardGap } from './geometry';
import type { GearMode } from './gearbox';
import { type Feed, newFeed, post } from './messages';
import { type CarState, type Controls, initCar, kmh, stepCar } from './physics';
import { alignInBox, atBox, boxFor, gapToBox, inPitLane, newPit, serviceTime, trafficClear, type PitState } from './pit';
import { type CarSpec, buildSpec, seasonTeam } from './spec';
import { type LapRecord, type Timing, idealLap, invalidate, newTiming, startOutLap, updateTiming, fmtLap } from './timing';
import { compoundGrip, tyreContext, wearGrip, wearPerMeter, type TyreContext } from './tyres';

export interface SessionSetup {
  year: number;
  trackId: string;
  teamId: string;
  driverId: string;
  compound: Compound;
  /** Combustível inicial (kg). */
  fuel: number;
  gearMode: GearMode;
  /** Entrada e saída dos boxes assistidas. */
  pitAssist: boolean;
  /** Duração do treino (min). */
  minutes: number;
  seed?: number;
  /** De onde a sessão foi aberta (treino avulso ou fim de semana de uma carreira). Nesta etapa nada volta ao campeonato. */
  source?: { kind: 'free' } | { kind: 'career'; careerId: string; round: number };
}

/** Dados opcionais vindos de uma carreira (carro desenvolvido e forma do piloto). */
export interface SessionOverrides {
  team?: TeamState;
  ratings?: DriverRatings;
  /** Avaliações por piloto (a carreira passa as dos dois titulares, com a forma atual). */
  ratingsBy?: Record<string, DriverRatings>;
  teamIndex?: number;
}

export type SessionPhase = 'garage' | 'running' | 'chequered' | 'finished' | 'retired';
export type Flag = 'green' | 'yellow' | 'red' | 'chequered' | 'blackOrange';

export interface Penalty {
  t: number;
  kind: 'aviso' | 'volta-anulada' | 'multa';
  text: string;
  /** Multa (€) — no treino livre, excesso de velocidade nos boxes é punido com multa. */
  amount?: number;
}

interface Snapshot { car: CarState; damage: DamageState; compound: Compound; out: boolean }

export interface ArcadeSession {
  id: string;
  setup: SessionSetup;
  spec: CarSpec;
  circuit: Circuit;
  tyres: TyreContext;
  profile: Float64Array;
  car: CarState;
  damage: DamageState;
  fx: Effects;
  compound: Compound;
  timing: Timing;
  pit: PitState;
  clock: number;
  duration: number;
  phase: SessionPhase;
  paused: boolean;
  flag: Flag;
  rng: Rng;
  feed: Feed;
  penalties: Penalty[];
  mustPit: string | null;
  /** Distância percorrida quando a parada obrigatória foi determinada. */
  mustPitAt: number;
  retired: string | null;
  pullSide: number;
  /** Desgaste mecânico reduzido no treino livre. */
  wearMul: number;
  snapshot: Snapshot | null;
  stats: { distance: number; topKmh: number; impacts: number; offs: number; stopped: number };
  lastSeverity: Severity;
  lastOff: boolean;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
