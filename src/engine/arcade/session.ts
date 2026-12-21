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

/** Equipes e pilotos da temporada (na ordem do grid). */
export function seasonEntries(year: number) {
  return (SEASONS[year]?.teams ?? []).map((t, i) => ({ id: t.id, name: t.name, color: t.color, color2: t.color2, drivers: t.drivers, index: i }));
}

export function createSession(setup: SessionSetup, ov: SessionOverrides = {}): ArcadeSession {
  const circuit = buildCircuit(setup.trackId);
  const team = ov.team ?? seasonTeam(setup.year, setup.teamId);
  const spec = buildSpec({ year: setup.year, trackId: setup.trackId, team, driverId: setup.driverId, ratings: ov.ratings ?? ov.ratingsBy?.[setup.driverId] });
  const tyres = tyreContext(setup.year, setup.trackId);
  const compound = tyres.compounds.includes(setup.compound) ? setup.compound : tyres.compounds[0];
  const teamIndex = ov.teamIndex ?? Math.max(0, seasonEntries(setup.year).findIndex((t) => t.id === setup.teamId));
  const boxS = boxFor(circuit, teamIndex);
  const seed = setup.seed ?? ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
  const car = initCar(spec, circuit, boxS, 0, clamp(setup.fuel, 5, 110));
  const pit = newPit(boxS);
  alignInBox(circuit, car, boxS);
  pit.phase = 'hold'; // começa parado na garagem
  const damage = freshDamage();
  const S: ArcadeSession = {
    id: `arc_${seed.toString(36)}`, setup: { ...setup, compound, seed }, spec, circuit, tyres, profile: speedProfile(spec, circuit),
    car, damage, fx: effects(damage, 1), compound, timing: newTiming(), pit,
    clock: 0, duration: Math.max(1, setup.minutes) * 60, phase: 'garage', paused: false, flag: 'green',
    rng: new Rng(seed), feed: newFeed(), penalties: [], mustPit: null, mustPitAt: 0, retired: null, pullSide: 1, wearMul: 0.6,
    snapshot: null, stats: { distance: 0, topKmh: 0, impacts: 0, offs: 0, stopped: 0 }, lastSeverity: 'ok', lastOff: false,
  };
  post(S.feed, 0, 'info', `Treino livre · ${circuit.name} · ${setup.minutes} min. Acelere (W) para sair dos boxes.`, 'start');
  return S;
}

/** Aderência atual dos pneus (composto × desgaste × piloto; furo derruba a aderência). */
export function tyreGripOf(S: ArcadeSession) {
  const t = S.damage.tyres;
  const punct = t.failed || t.damage >= 60 ? 0.5 : 1;
  return compoundGrip(S.tyres, S.compound) * wearGrip(S.tyres, S.compound, t.wear, S.spec.mods.degradation) * punct;
}

/** Libera o carro da garagem/vaga (a equipe confere o tráfego antes). */
export function releaseCar(S: ArcadeSession) {
  if (S.retired || (S.pit.phase !== 'hold' && S.pit.phase !== 'service')) return false;
  if (S.pit.phase === 'service') { S.pit.wait = false; return true; }
  if (!trafficClear([], S.circuit, S.pit.boxS)) { post(S.feed, S.clock, 'warn', 'Aguarde: carro passando no pit lane.', 'traffic', 3); return false; }
  S.pit.phase = 'exit'; S.pit.auto = true; S.pit.wait = false;
  if (S.phase === 'garage') S.phase = 'running';
  startOutLap(S.timing, S.clock);
  S.snapshot = null;
  post(S.feed, S.clock, 'good', 'Liberado! Siga pela linha dos boxes.', 'release', 2);
  return true;
}

/** Pedido de box (tecla P). Cancela se pedir de novo antes da entrada. */
export function requestPit(S: ArcadeSession) {
  if (S.pit.phase !== 'none') return;
  S.pit.requested = !S.pit.requested;
  post(S.feed, S.clock, 'info', S.pit.requested ? 'Box, box! Entre nos boxes nesta volta.' : 'Box cancelado.', 'pitreq', 1);
}

export function setService(S: ArcadeSession, sv: Partial<PitState['service']>) {
  Object.assign(S.pit.service, sv);
}

/**
 * Planeja pneus/combustível com o carro parado: na garagem (parado, aguardando) a troca é imediata;
 * durante o serviço, o plano é refeito e o tempo restante recalculado.
 */
export function planService(S: ArcadeSession, sv: Partial<PitState['service']>) {
  if (S.pit.phase === 'hold') { setService(S, sv); applyService(S, false); return true; }
  if (S.pit.phase === 'service') {
    setService(S, sv);
    const done = S.pit.serviceTotal - S.pit.serviceLeft;
    S.pit.serviceTotal = serviceTime(S.pit.service, S.car.fuel, 0.8);
    S.pit.serviceLeft = Math.max(0.3, S.pit.serviceTotal - done);
    return true;
  }
  return false;
}

/** Aplica o serviço do box: rodas e pneus novos e combustível (reparos chegam na Etapa 4). */
function applyService(S: ArcadeSession, isStop = true) {
  const sv = S.pit.service;
  if (sv.compound) {
    S.compound = sv.compound;
    S.damage.tyres = { wear: 0, damage: 0 };
    S.damage.wheels = { wear: 0, damage: 0 }; // o conjunto roda + pneu é trocado inteiro
    if (S.mustPit && /Pneu|Roda/.test(S.mustPit)) S.mustPit = null;
  }
  if (sv.fuelTo !== null && sv.fuelTo > S.car.fuel) S.car.fuel = Math.min(110, sv.fuelTo);
  if (isStop) S.pit.stops++;
  S.pit.service = { compound: null, fuelTo: null };
  S.fx = effects(S.damage, S.pullSide);
}

function startService(S: ArcadeSession) {
  alignInBox(S.circuit, S.car, S.pit.boxS);
  S.pit.phase = 'service'; S.pit.auto = false; S.pit.requested = false;
  if (!S.pit.service.compound && (S.damage.tyres.wear > 35 || S.damage.tyres.damage > 0)) S.pit.service.compound = S.compound;
  S.pit.serviceTotal = S.pit.serviceLeft = serviceTime(S.pit.service, S.car.fuel, 0.8);
  post(S.feed, S.clock, 'info', 'Carro alinhado no box. A equipe está trabalhando.', 'box', 2);
}

/** Saiu dos boxes de volta à pista? */
function pitDone(S: ArcadeSession) {
  return !inPitRange(S.circuit, S.car.s) || (S.car.surface !== 'pit' && Math.abs(S.car.d) < S.circuit.hw);
}
