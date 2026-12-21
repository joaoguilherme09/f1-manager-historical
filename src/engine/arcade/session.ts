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

/** Comandos efetivos do passo, conforme a fase dos boxes (assistência, vaga, liberação). */
function pitControls(S: ArcadeSession, input: Controls): Controls {
  const c = S.circuit, car = S.car, p = S.pit;
  const limit = c.pit.limitKmh;
  const playerInput = input.throttle > 0 || input.brake > 0 || Math.abs(input.steer) > 0;
  switch (p.phase) {
    case 'hold':
      if (input.throttle > 0) { p.wait = false; releaseCar(S); }
      if (p.phase === 'hold') return { throttle: 0, brake: 1, steer: 0 };
      return pitControls(S, input);
    case 'service':
      return { throttle: 0, brake: 1, steer: 0 };
    case 'exit': {
      const past = gapToBox(c, car, p.boxS) < -15;
      if (p.auto && playerInput && past) { p.auto = false; post(S.feed, S.clock, 'info', 'Controle devolvido ao piloto.', 'takeover', 5); }
      if (!p.auto) return input;
      return drive(S.spec, c, car, S.profile, { offset: (s) => pitPathOffset(c, s), limitKmh: inLimiterZone(c, car.s) ? limit : null, pace: 0.85 });
    }
    case 'entry':
    case 'lane': {
      if (!p.auto) return input;
      const stop = p.requested || !!S.mustPit;
      return drive(S.spec, c, car, S.profile, { offset: (s) => pitPathOffset(c, s, stop ? p.boxS : undefined), limitKmh: limit, limitFrom: inLimiterZone(c, car.s) ? null : c.pit.limitStart, stopAt: stop ? p.boxS : null, pace: 0.9 });
    }
    default: {
      // na pista: com assistência e box pedido, assume perto da entrada
      const wants = p.requested || !!S.mustPit;
      if (wants && S.setup.pitAssist && forwardGap(car.s, c.pit.entry, c.length) < 140 && Math.abs(car.d) < c.hw + 1) {
        p.phase = 'entry'; p.auto = true;
        post(S.feed, S.clock, 'info', 'Entrada assistida dos boxes.', 'assist', 10);
        return pitControls(S, input);
      }
      return input;
    }
  }
}

/** Atualiza a máquina de estados dos boxes depois da física. */
function updatePit(S: ArcadeSession, dt: number) {
  const c = S.circuit, car = S.car, p = S.pit;
  const inLane = inPitLane(c, car);
  if (p.phase === 'none' && inLane) { p.phase = 'entry'; p.entrySpeed = null; }
  if ((p.phase === 'entry' || p.phase === 'lane') && inLimiterZone(c, car.s) && inLane && p.entrySpeed === null) {
    p.entrySpeed = kmh(car); p.phase = 'lane';
    const over = p.entrySpeed - c.pit.limitKmh;
    if (over > 1) {
      const amount = Math.min(1000, Math.ceil(over) * 100);
      S.penalties.push({ t: S.clock, kind: 'multa', text: `Excesso de velocidade nos boxes: ${Math.round(p.entrySpeed)} km/h (limite ${c.pit.limitKmh})`, amount });
      post(S.feed, S.clock, 'crit', `Excesso de velocidade no pit lane (+${Math.ceil(over)} km/h). Multa de €${amount}.`, 'speeding', 5);
    } else post(S.feed, S.clock, 'info', `Limitador ativado (${c.pit.limitKmh} km/h).`, 'limiter', 15);
  }
  if ((p.phase === 'entry' || p.phase === 'lane') && atBox(c, car, p.boxS) && (p.requested || !!S.mustPit || !p.auto)) startService(S);
  if ((p.phase === 'entry' || p.phase === 'lane') && gapToBox(c, car, p.boxS) < -12 && inLane && !p.auto) p.phase = 'exit';
  if (p.phase === 'service') {
    p.serviceLeft -= dt;
    if (p.serviceLeft <= 0) {
      applyService(S);
      p.phase = 'hold';
      if (!p.wait && !S.retired) {
        if (!releaseCar(S)) p.phase = 'hold';
      } else post(S.feed, S.clock, 'info', 'Serviço concluído. Aguardando sua liberação.', 'waiting', 5);
    }
  }
  if (p.phase === 'exit' && pitDone(S)) {
    p.phase = 'none'; p.auto = false; p.entrySpeed = null;
    post(S.feed, S.clock, 'good', 'Pista livre. Bom trabalho!', 'trackclear', 10);
  }
  if (p.phase === 'entry' && !inLane && !inPitRange(c, car.s)) { p.phase = 'none'; p.auto = false; }
}

/** Determina a parada obrigatória (devolve true se é nova). */
function setMustPit(S: ArcadeSession, text: string) {
  if (S.mustPit) return false;
  S.mustPit = text; S.mustPitAt = S.stats.distance;
  post(S.feed, S.clock, 'crit', 'Bandeira preta e laranja: carro inseguro, entre nos boxes nesta volta!', 'blackorange', 60);
  return true;
}

function retire(S: ArcadeSession, reason: string, flag: Flag = 'yellow') {
  if (S.retired) return;
  S.retired = reason; S.phase = 'retired'; S.flag = flag;
  post(S.feed, S.clock, 'crit', `Abandono: ${reason}.`, 'retire', 999);
}

/** Danos: avisos quando a gravidade muda e falhas mecânicas. */
function damageStep(S: ArcadeSession, dt: number, meters: number, out: ReturnType<typeof stepCar>) {
  const car = S.car;
  const speed = kmh(car);
  applyWear(S.damage, { meters, rpm: out.rpmRel, braking: out.braking, shifts: out.shifts, surface: car.surface, sessionMul: S.wearMul, carMul: S.spec.wearMul }, S.fx.heat);
  S.damage.tyres.wear = Math.min(100, S.damage.tyres.wear + wearPerMeter(S.tyres, S.compound, out.usage, out.slide, S.spec.tyreWearMul) * meters);
  if (car.surface === 'gravel' && speed > 40) scrape(S.damage, 'floor', 0.6 * dt * (speed / 100));
  if (car.surface === 'kerb' && speed > 150 && Math.abs(car.slip) > 0.08) scrape(S.damage, 'suspension', 0.15 * dt);
  if (out.impact) {
    const res = applyImpact(S.damage, out.impact.vn, out.impact.zone, S.rng);
    S.stats.impacts++;
    if (out.impact.zone === 'side' || res.hits.length) S.pullSide = car.d >= 0 ? 1 : -1;
    if (res.kmh >= 12) {
      const worst = res.hits.sort((a, b) => b.amount - a.amount)[0];
      const kind = res.kmh > 90 ? 'crit' : res.kmh > 40 ? 'warn' : 'info';
      post(S.feed, S.clock, kind, `Batida a ${Math.round(res.kmh)} km/h${worst ? ` — ${COMPONENT_NAME[worst.id].toLowerCase()} atingida` : ''}${res.puncture ? '. Pneu furado!' : '.'}`, `impact${S.stats.impacts}`, 0);
    }
    if (res.puncture) setMustPit(S, 'Pneu furado');
  }
  for (const f of checkFailures(S.damage, dt, S.rng)) {
    if (f.kind === 'retire') retire(S, f.text, speed > 5 && car.surface !== 'pit' ? 'yellow' : 'green');
    else if (f.kind === 'mustPit') {
      if (setMustPit(S, f.text)) post(S.feed, S.clock, 'crit', `${f.text}. Volte aos boxes agora!`, `must:${f.id}`, 30);
    } else post(S.feed, S.clock, 'warn', `${f.text}.`, `deg:${f.id}`, 30);
  }
  // falha que impede seguir com segurança: sem rodas/suspensão o carro não anda
  const essentialGone = S.damage.wheels.failed && integrity(S.damage.wheels) <= 0 && S.damage.suspension.failed;
  if (essentialGone) retire(S, 'Danos irreparáveis na suspensão e nas rodas');
  S.fx = effects(S.damage, S.pullSide);
  const sev = worstSeverity(S.damage);
  if (sev !== S.lastSeverity) {
    const order = ['ok', 'leve', 'moderada', 'grave', 'critica'];
    if (order.indexOf(sev) > order.indexOf(S.lastSeverity)) post(S.feed, S.clock, sev === 'critica' || sev === 'grave' ? 'crit' : 'warn', `Danos: ${SEVERITY_NAME[sev].toLowerCase()}.`, `sev:${sev}`, 15);
    S.lastSeverity = sev;
  }
  if (S.fx.heat > 0.6) post(S.feed, S.clock, 'warn', 'Motor superaquecendo: alivie o ritmo.', 'heat', 40);
  const tw = S.damage.tyres.wear;
  if (tw > 70) post(S.feed, S.clock, 'warn', `Pneus no fim (${Math.round(100 - tw)}% restantes).`, 'tyres', 60);
  if (car.fuel <= 0) post(S.feed, S.clock, 'crit', 'Sem combustível!', 'nofuel', 60);
  else if (car.fuel < S.spec.fuelPerKm * S.circuit.length / 1000 * 1.2) post(S.feed, S.clock, 'warn', 'Combustível para menos de uma volta e meia.', 'lowfuel', 90);
}

/** Avança a sessão um passo `dt` com os comandos do jogador. Pausada ou encerrada, nada avança. */
export function stepSession(S: ArcadeSession, input: Controls, dt: number) {
  if (S.paused || S.phase === 'finished') return;
  if (S.phase === 'retired') { S.clock += dt; S.car.u *= 0.98; return; }
  S.clock += dt;
  if (S.phase === 'running' && S.clock >= S.duration) {
    S.phase = 'chequered'; S.flag = 'chequered';
    post(S.feed, S.clock, 'info', 'Bandeira quadriculada: complete a volta e volte aos boxes.', 'cheq', 999);
  }
  const c = S.circuit, car = S.car;
  const ctl = pitControls(S, input);
  const prevS = car.s;
  const limiterOn = inPitLane(c, car) && inLimiterZone(c, car.s);
  const held = S.pit.phase === 'hold' || S.pit.phase === 'service';
  const out = stepCar(S.spec, car, ctl, { circuit: c, effects: S.fx, tyreGrip: tyreGripOf(S), gearMode: S.setup.gearMode, limiterKmh: limiterOn ? c.pit.limitKmh : null }, dt);
  if (held) { alignInBox(c, car, S.pit.boxS); }
  if (out.refused) post(S.feed, S.clock, 'info', out.refused, 'refused', 3);
  const speed = kmh(car);
  S.stats.distance += out.meters;
  S.stats.topKmh = Math.max(S.stats.topKmh, speed);
  damageStep(S, dt, out.meters, out);
  updatePit(S, dt);
  if (S.retired) return;

  // limites da pista: as quatro rodas além da linha branca anulam a volta
  if (car.allOff && !S.lastOff) {
    S.stats.offs++;
    if (invalidate(S.timing, 'Limites da pista')) {
      S.timing.warnings++;
      S.penalties.push({ t: S.clock, kind: 'volta-anulada', text: `Volta ${S.timing.laps.length + 1} anulada: limites da pista` });
      post(S.feed, S.clock, 'warn', 'Limites da pista: tempo da volta anulado.', 'limits', 4);
    }
  }
  S.lastOff = car.allOff;

  // falha que obriga a parar: bandeira preta e laranja; passar direto pela entrada dos boxes tira o carro da sessão
  if (S.mustPit) {
    if (S.flag !== 'chequered') S.flag = 'blackOrange';
    const gate = c.pit.entry + c.pit.ramp, step = forwardGap(prevS, car.s, c.length);
    const crossedGate = step < 50 && forwardGap(prevS, gate, c.length) <= step;
    if (crossedGate && S.pit.phase === 'none' && !inPitLane(c, car) && S.stats.distance - S.mustPitAt > 300) {
      retire(S, `${S.mustPit} — ignorou a bandeira preta e laranja`, 'blackOrange');
      return;
    }
  }

  // cronometragem
  const ev = updateTiming(S.timing, c, prevS, car.s, S.clock, S.compound, speed, inPitLane(c, car));
  if (ev.lap) onLap(S, ev.lap);
  if (ev.lap || (S.snapshot === null && !S.timing.out && S.timing.running)) S.snapshot = { car: clone(car), damage: clone(S.damage), compound: S.compound, out: S.timing.out };
  if (ev.sector && ev.sector.best) post(S.feed, S.clock, 'good', `Setor ${ev.sector.idx + 1}: ${ev.sector.time.toFixed(3)} (melhor)`, `sec${ev.sector.idx}`, 1);

  // bandeiras: carro parado na pista = amarela local
  const stoppedOnTrack = speed < 3 && S.pit.phase === 'none' && !inPitRange(c, car.s);
  S.stats.stopped = stoppedOnTrack ? S.stats.stopped + dt : 0;
  if (S.flag !== 'chequered' && !S.mustPit) S.flag = S.stats.stopped > 2 ? 'yellow' : 'green';
  if (S.phase === 'chequered' && (ev.lap || S.pit.phase === 'hold' || S.pit.phase === 'service')) finish(S);
}

function onLap(S: ArcadeSession, lap: LapRecord) {
  if (lap.out) return;
  const best = lap.valid && S.timing.best === lap.time;
  const txt = lap.valid ? `Volta ${lap.n}: ${fmtLap(lap.time)}${best ? ' — melhor volta!' : ''}` : `Volta ${lap.n}: ${fmtLap(lap.time)} (anulada: ${lap.reason})`;
  post(S.feed, S.clock, best ? 'good' : lap.valid ? 'info' : 'warn', txt, `lap${lap.n}`, 0);
  // KERS recarrega a cada volta; o ERS tem limites de uso e recuperação por volta
  S.car.deployLap = 0; S.car.harvestLap = 0;
  if (S.spec.hybrid === 'kers') S.car.energy = S.spec.hybridEnergy;
}

export function setPaused(S: ArcadeSession, paused: boolean) {
  if (S.phase === 'finished') return;
  S.paused = paused;
}

/** Reinicia a volta atual a partir do estado guardado na linha de chegada (sem a linha, volta à garagem). */
export function restartLap(S: ArcadeSession) {
  if (S.phase === 'finished' || S.retired && !S.snapshot) return false;
  if (!S.snapshot || S.pit.phase !== 'none') {
    // ainda na volta de saída: volta para a garagem
    alignInBox(S.circuit, S.car, S.pit.boxS);
    S.pit.phase = 'hold'; S.pit.auto = false;
    S.timing.running = false;
    if (S.phase === 'retired') return false;
    post(S.feed, S.clock, 'info', 'Carro de volta à garagem.', 'garage', 1);
    return true;
  }
  const snap = clone(S.snapshot);
  S.car = snap.car; S.damage = snap.damage; S.compound = snap.compound;
  S.fx = effects(S.damage, S.pullSide);
  const t = S.timing;
  t.lapStart = S.clock; t.sectorStart = S.clock; t.sector = 0; t.current = []; t.valid = true; t.reason = undefined; t.out = snap.out; t.inLap = false; t.topKmh = 0;
  S.lastOff = false; S.mustPit = null; S.retired = null; S.flag = 'green';
  if (S.phase === 'retired') S.phase = S.clock >= S.duration ? 'chequered' : 'running';
  post(S.feed, S.clock, 'info', 'Volta reiniciada.', 'restartlap', 1);
  return true;
}

export function finish(S: ArcadeSession) {
  if (S.phase === 'finished') return;
  S.phase = 'finished'; S.paused = false;
  if (S.flag !== 'blackOrange') S.flag = 'chequered';
}

export type SessionStatus = 'concluida' | 'abandono' | 'encerrada' | 'reiniciada';

export interface SessionSummary {
  id: string;
  date: number;
  status: SessionStatus;
  year: number;
  trackId: string;
  trackName: string;
  teamId: string;
  teamName: string;
  driverId: string;
  driverName: string;
  minutes: number;
  gearMode: GearMode;
  laps: LapRecord[];
  best: number | null;
  bestSectors: [number | null, number | null, number | null];
  ideal: number | null;
  topKmh: number;
  distanceKm: number;
  impacts: number;
  trackLimits: number;
  damage: ReturnType<typeof damageSummary>;
  worst: Severity;
  penalties: Penalty[];
  retired: string | null;
  stops: number;
  source?: SessionSetup['source'];
}

export function summarize(S: ArcadeSession, status?: SessionStatus): SessionSummary {
  return {
    id: S.id, date: Date.now(), status: status ?? (S.retired ? 'abandono' : S.clock >= S.duration ? 'concluida' : 'encerrada'),
    year: S.setup.year, trackId: S.setup.trackId, trackName: S.circuit.name, teamId: S.spec.teamId, teamName: S.spec.teamName,
    driverId: S.spec.driverId, driverName: S.spec.driverName, minutes: S.setup.minutes, gearMode: S.setup.gearMode,
    laps: clone(S.timing.laps), best: S.timing.best, bestSectors: [...S.timing.bestSectors] as SessionSummary['bestSectors'], ideal: idealLap(S.timing),
    topKmh: Math.round(S.stats.topKmh), distanceKm: Math.round(S.stats.distance / 100) / 10, impacts: S.stats.impacts, trackLimits: S.timing.warnings,
    damage: damageSummary(S.damage), worst: worstSeverity(S.damage), penalties: clone(S.penalties), retired: S.retired, stops: S.pit.stops,
    source: S.setup.source,
  };
}

