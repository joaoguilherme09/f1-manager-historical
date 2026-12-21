// Física arcade do carro: simples e responsiva, mas coerente — aceleração limitada por
// potência, marcha e tração; frenagem limitada por freios e aderência (com travamento);
// curvas limitadas pela aderência mecânica + aerodinâmica, com transferência de peso,
// sub/sobre-esterço, derrapagem e perda de controle.
import { clamp } from '../rng';
import { type Circuit, type Surface, inLimiterZone, locate, surfaceAt } from './circuit';
import type { Effects } from './damage';
import { autoShift, manualShift, powerCurve, rpmFrac, rpmOf, type GearMode } from './gearbox';
import { G, RHO, type CarSpec } from './spec';

export interface Controls {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // −1 (esquerda) .. 1 (direita)
  shiftUp?: boolean;
  shiftDown?: boolean;
  /** DRS pedido (segurar) e KERS/ERS manual (segurar). */
  drs?: boolean;
  boost?: boolean;
}

export const NO_INPUT: Controls = { throttle: 0, brake: 0, steer: 0 };

export interface CarState {
  x: number;
  y: number;
  /** Direção do carro (rad) e velocidades no referencial do carro: u para frente, v lateral (m/s), r guinada (rad/s). */
  h: number;
  u: number;
  v: number;
  r: number;
  gear: number;
  rpm: number;
  shiftTimer: number;
  steer: number;
  throttle: number;
  brake: number;
  /** Posição na pista. */
  hint: number;
  s: number;
  d: number;
  surface: Surface;
  /** Todas as rodas além da linha branca. */
  allOff: boolean;
  fuel: number;
  /** Energia híbrida: armazenada, usada e recuperada na volta (J). */
  energy: number;
  deployLap: number;
  harvestLap: number;
  boosting: boolean;
  drsOpen: boolean;
  wheelspin: number;
  lockup: number;
  /** Ângulo de deriva (rad) — quanto o carro anda de lado. */
  slip: number;
  limiter: boolean;
  reverse: boolean;
  stillTime: number;
  odometer: number;
}

export interface StepEnv {
  circuit: Circuit;
  effects: Effects;
  /** Aderência dos pneus (composto × desgaste × piloto). */
  tyreGrip: number;
  gearMode: GearMode;
  /** Limitador de velocidade ligado (km/h) ou null. */
  limiterKmh: number | null;
  /** Componente com falha que tira o carro de ação (sem tração). */
  disabled?: boolean;
}

export interface StepOut {
  meters: number;
  shifts: number;
  impact?: { vn: number; zone: 'front' | 'side' | 'rear' };
  refused?: string;
  /** Uso da aderência (0..1+) e velocidade de escorregamento, para o desgaste dos pneus. */
  usage: number;
  slide: number;
  braking: number;
  rpmRel: number;
}

const SURFACE_GRIP: Record<Surface, number> = { asphalt: 1, kerb: 0.92, pit: 1, runoff: 0.93, grass: 0.45, gravel: 0.38, barrier: 0.6, pitwall: 0.6 };
/**
 * Resistência extra ao rolamento: a0 (some com o carro parado, para ele conseguir sair devagar),
 * a1·u e a2·u² (m/s²). Grama freia; brita freia muito.
 */
const SURFACE_DRAG: Record<Surface, [number, number, number]> = {
  asphalt: [0, 0, 0], kerb: [0.2, 0, 0], pit: [0, 0, 0], runoff: [0.1, 0, 0], grass: [0.8, 0.03, 0.0026],
  gravel: [2, 0.12, 0.02], barrier: [2, 0, 0], pitwall: [2, 0, 0],
};
const surfDrag = (sf: Surface, u: number) => { const [a0, a1, a2] = SURFACE_DRAG[sf]; return a0 * Math.min(1, u / 3) + a1 * u + a2 * u * u; };

export function initCar(spec: CarSpec, c: Circuit, s: number, d: number, fuel: number): CarState {
  const i = Math.floor(((s % c.length) + c.length) % c.length / c.ds) % c.n;
  const x = c.x[i] + c.nx[i] * d, y = c.y[i] + c.ny[i] * d;
  return {
    x, y, h: Math.atan2(c.ty[i], c.tx[i]), u: 0, v: 0, r: 0, gear: 1, rpm: spec.rpmIdle, shiftTimer: 0,
    steer: 0, throttle: 0, brake: 0, hint: i, s, d, surface: 'asphalt', allOff: false, fuel,
    energy: spec.hybrid === 'ers' ? spec.hybridEnergy * 0.5 : spec.hybridEnergy, deployLap: 0, harvestLap: 0,
    boosting: false, drsOpen: false, wheelspin: 0, lockup: 0, slip: 0, limiter: false, reverse: false, stillTime: 0, odometer: 0,
  };
}

/** Ângulo máximo das rodas (rad): esterço sensível à velocidade, como num jogo de teclado. */
export const maxSteerAt = (u: number) => 0.45 / (1 + Math.abs(u) / 28);

/** Velocidade em km/h. */
export const kmh = (car: CarState) => Math.hypot(car.u, car.v) * 3.6;

/** DRS pode abrir aqui? (regulamento da temporada + zona ou uso livre nos treinos de 2011–2012). */
export function drsAllowed(spec: CarSpec, c: Circuit, s: number) {
  if (!spec.drs) return false;
  if (spec.drsFree) return true;
  return c.drs.some((z) => (z.end >= z.start ? s >= z.start && s <= z.end : s >= z.start || s <= z.end));
}

/** Avança a física um passo `dt` (s). */
export function stepCar(spec: CarSpec, car: CarState, ctl: Controls, env: StepEnv, dt: number): StepOut {
  const c = env.circuit, fx = env.effects;
  const out: StepOut = { meters: 0, shifts: 0, usage: 0, slide: 0, braking: 0, rpmRel: 0 };

  // ---- comandos (teclado é digital: suaviza direção e pedais)
  const steerRate = Math.abs(ctl.steer) > Math.abs(car.steer) ? 3.2 : 5.5;
  car.steer += clamp(ctl.steer - car.steer, -steerRate * dt, steerRate * dt);
  car.throttle += clamp(ctl.throttle - car.throttle, -8 * dt, 6 * dt);
  car.brake += clamp(ctl.brake - car.brake, -10 * dt, 10 * dt);
  const throttle = env.disabled || car.fuel <= 0 ? 0 : car.throttle;

  // ---- marcha
  if (car.shiftTimer > 0) car.shiftTimer -= dt;
  const lost = fx.lostGears;
  let gear = car.gear;
  if (env.gearMode === 'auto') gear = autoShift(spec, car.gear, car.u, lost);
  else if (ctl.shiftUp || ctl.shiftDown) {
    const r = manualShift(spec, car.gear, ctl.shiftUp ? 1 : -1, car.u, lost);
    gear = r.gear; if (r.refused) out.refused = r.refused;
  }
  if (gear > spec.gears - lost) gear = spec.gears - lost;
  if (gear !== car.gear) { car.gear = gear; car.shiftTimer = spec.shiftTime + fx.shiftExtra; out.shifts = 1; }
  const rf = rpmFrac(spec, car.gear, car.u);
  car.rpm = rpmOf(spec, car.gear, car.u);
  out.rpmRel = clamp(rf, 0, 1);

  // ---- superfície sob as rodas (média dos dois lados do carro)
  const half = spec.width / 2;
  const sL = surfaceAt(c, car.hint, car.s, car.d - half), sR = surfaceAt(c, car.hint, car.s, car.d + half);
  const surfGrip = (SURFACE_GRIP[sL] + SURFACE_GRIP[sR]) / 2;

  // ---- DRS e energia híbrida
  const drsOk = drsAllowed(spec, c, car.s) && car.u > 25;
  car.drsOpen = !!ctl.drs && drsOk && car.brake < 0.1 && (car.drsOpen || car.throttle > 0.8);
  const mass = spec.mass + car.fuel;
  const u = car.u, au = Math.abs(u);
  const aero = spec.kDown * fx.downforce * (car.drsOpen ? 0.9 : 1) * u * u;
  const grip = spec.mu * spec.mods.grip * env.tyreGrip * surfGrip * (G + aero);
  let boostW = 0;
  car.boosting = false;
  if (spec.hybrid === 'kers' && ctl.boost && throttle > 0.5 && car.deployLap < spec.hybridEnergy) boostW = spec.hybridPower;
  if (spec.hybrid === 'ers' && throttle > 0.9 && car.energy > 0 && car.deployLap < spec.hybridEnergy && ctl.boost !== false) boostW = spec.hybridPower;
  if (boostW) {
    const e = boostW * dt;
    car.deployLap += e; car.boosting = true;
    if (spec.hybrid === 'ers') car.energy = Math.max(0, car.energy - e);
  }

  // ---- longitudinal
  const lim = env.limiterKmh ? env.limiterKmh / 3.6 : Infinity;
  car.limiter = env.limiterKmh !== null;
  const shifting = car.shiftTimer > 0;
  const pw = (spec.power * fx.power * powerCurve(rf) * (shifting ? 0.3 : 1) + boostW) * throttle;
  let aDrive = car.reverse ? 0 : pw / mass / Math.max(au, 6);
  if (u >= lim - 0.2) aDrive = 0; // limitador dos boxes
  const tractionCap = spec.traction * grip * 0.62;
  car.wheelspin = aDrive > tractionCap ? clamp((aDrive - tractionCap) / tractionCap, 0, 1) : 0;
  aDrive = Math.min(aDrive, tractionCap * (1 - 0.25 * car.wheelspin));
  const brakeSys = spec.brakeMax * fx.brake;
  const brakeGrip = grip * 1.08 * spec.mods.brakeSkill;
  const brakeDemand = car.brake * brakeSys;
  car.lockup = brakeDemand > brakeGrip ? clamp((brakeDemand - brakeGrip) / brakeGrip, 0, 1) : 0;
  const aBrake = Math.min(brakeDemand, brakeGrip * (1 - 0.15 * car.lockup));
  out.braking = clamp(aBrake / 50, 0, 1);
  const aDrag = (0.5 * RHO * spec.cdA * fx.drag * (car.drsOpen ? 0.86 : 1) * u * u) / mass;
  const aEngineBrake = throttle < 0.05 && au > 2 ? 0.8 + 0.6 * rf : 0;
  const aRes = 0.15 + (surfDrag(sL, au) + surfDrag(sR, au)) / 2 + aEngineBrake;

  // ré: com o carro parado, segurar o freio engata a ré (até 15 km/h)
  if (au < 0.5 && car.brake > 0.5 && throttle < 0.05) car.stillTime += dt; else if (throttle > 0.1 || au > 1) car.stillTime = 0;
  if (!car.reverse && car.stillTime > 0.45) car.reverse = true;
  if (car.reverse && throttle > 0.1 && u > -0.3) car.reverse = false;

  let du: number;
  if (car.reverse) {
    du = u > -4.2 ? -car.brake * 3.5 : 0;
    if (throttle > 0.1) du = 6;
    du += u < 0 ? aRes * 0.5 : 0;
  } else {
    du = aDrive - aDrag - Math.sign(u || 1) * (aBrake + aRes);
    if (u + du * dt < 0 && u >= 0) du = -u / dt; // frear até parar, sem andar de ré sozinho
  }

  // ---- transferência de peso e aderência por eixo
  const ax = clamp(du, -6 * G, 3 * G);
  const front = clamp(0.5 - 0.06 * (ax / G), 0.32, 0.68);
  const frontCap = grip * 2 * front * fx.frontGrip * (1 - 0.65 * car.lockup);
  let rearCap = grip * 2 * (1 - front) * fx.rearGrip * (1 - 0.55 * car.wheelspin);
  rearCap = Math.sqrt(Math.max(0, rearCap * rearCap - (aDrive * 0.8) ** 2)); // círculo de atrito: tração tira aderência lateral

  // ---- direção e guinada
  const steerIn = clamp(car.steer + fx.pull + (fx.shake ? Math.sin(car.odometer * 0.9) * fx.shake * 0.04 : 0), -1, 1);
  const maxSteer = maxSteerAt(au);
  const delta = steerIn * maxSteer;
  let rDes = (u * Math.tan(delta)) / spec.wheelbase;
  if (au > 1 && Math.abs(rDes * u) > frontCap) rDes = Math.sign(rDes) * frontCap / au; // subesterço
  const stab = spec.mods.stability;
  const tau = 0.06 + 0.05 * (1 - stab) + (spec.attrs.stability < 80 ? 0.02 : 0);
  car.r += (rDes - car.r) * Math.min(1, dt / tau);

  // ---- lateral: os pneus tentam alinhar a velocidade com o carro, até o limite de aderência
  const capLat = (frontCap + rearCap) / 2;
  const want = u * car.r - 9 * car.v;
  const ay = clamp(want, -capLat, capLat);
  const sat = capLat > 0 ? Math.abs(want) / capLat : 2;
  let dv = ay - u * car.r;
  if (au > 4 && sat > 0.95 && rearCap < frontCap * 0.98) {
    // traseira saturada antes da dianteira: o carro "solta" a traseira (sobre-esterço)
    car.r += Math.sign(car.r || car.steer || 1) * ((frontCap - rearCap) / Math.max(frontCap, 1)) * Math.min(0.8, sat - 0.95) * 10 * (1 - 0.55 * stab) * dt;
  }
  car.r = clamp(car.r, -4, 4);
  if (au < 1) { car.r = rDes; dv = -car.v * 8; }
  car.v += dv * dt;
  car.u = u + (du + car.v * car.r) * dt;
  if (!car.reverse && car.u < 0 && u >= 0) car.u = 0;
  car.slip = Math.atan2(car.v, Math.max(1, au));
  out.usage = clamp(Math.hypot(ax, ay) / Math.max(1, grip), 0, 1.5);
  out.slide = Math.max(0, Math.abs(car.v) - 0.4) + car.lockup * au * 0.3 + car.wheelspin * 6;

  // ---- energia: KERS recarrega a cada volta (na linha); ERS recupera na frenagem
  if (spec.hybrid === 'ers' && aBrake > 0 && car.harvestLap < 2_000_000) {
    const e = Math.min(spec.hybridPower, aBrake * mass * au) * dt;
    car.energy = Math.min(spec.hybridEnergy, car.energy + e); car.harvestLap += e;
  }

  // ---- integração
  const cosH = Math.cos(car.h), sinH = Math.sin(car.h);
  car.h += car.r * dt;
  const vx = car.u * cosH - car.v * sinH, vy = car.u * sinH + car.v * cosH;
  const px = car.x, py = car.y;
  car.x += vx * dt; car.y += vy * dt;
  out.meters = Math.hypot(car.x - px, car.y - py);
  car.odometer += out.meters;
  car.fuel = Math.max(0, car.fuel - spec.fuelPerKm * (0.3 + 0.7 * throttle) * (out.meters / 1000));

  // ---- posição na pista e colisões
  const pos = locate(c, car.x, car.y, car.hint);
  car.hint = pos.i; car.s = pos.s; car.d = pos.d;
  collide(spec, car, c, out);
  car.surface = surfaceAt(c, car.hint, car.s, car.d);
  const inPit = car.surface === 'pit' || surfaceAt(c, car.hint, car.s, car.d + Math.sign(car.d) * half) === 'pit';
  car.allOff = !inPit && Math.abs(car.d) - half > c.hw;
  return out;
}

/** Barreiras e muro dos boxes: empurra o carro de volta, rebate a velocidade e mede o impacto. */
function collide(spec: CarSpec, car: CarState, c: Circuit, out: StepOut) {
  const half = spec.width / 2;
  const side = car.d >= 0 ? 1 : -1;
  const a = Math.abs(car.d);
  const i = car.hint;
  const edge = side > 0 ? c.edgePos[i] : c.edgeNeg[i];
  let target: number | null = null, normalSign = side;
  const surf = surfaceAt(c, i, car.s, car.d + side * half);
  if (surf === 'pitwall' || surfaceAt(c, i, car.s, car.d) === 'pitwall') {
    // muro entre a pista e o pit lane: volta para o lado de onde o carro veio
    const fromTrack = a < c.hw + 1.25;
    target = side * (fromTrack ? c.hw + 0.5 - half - 0.02 : c.hw + 2.0 + half + 0.02);
    normalSign = fromTrack ? side : -side;
  } else if (surf === 'barrier' || a + half >= edge) {
    target = side * (Math.max(c.hw, edge - half - 0.02));
  }
  if (target === null) return;
  const nx = c.nx[i] * normalSign, ny = c.ny[i] * normalSign; // normal apontando para dentro da barreira
  const cosH = Math.cos(car.h), sinH = Math.sin(car.h);
  const vx = car.u * cosH - car.v * sinH, vy = car.u * sinH + car.v * cosH;
  const vn = vx * nx + vy * ny;
  car.x += c.nx[i] * (target - car.d); car.y += c.ny[i] * (target - car.d); car.d = target;
  if (vn <= 0) return;
  const e = 0.25, fric = clamp(0.15 + vn / 60, 0.15, 0.6);
  let wx = vx - (1 + e) * vn * nx, wy = vy - (1 + e) * vn * ny;
  wx *= 1 - fric; wy *= 1 - fric;
  car.u = wx * cosH + wy * sinH;
  car.v = -wx * sinH + wy * cosH;
  const facing = cosH * nx + sinH * ny;
  car.r = car.r * 0.4 + (facing > -0.6 && facing < 0.6 ? Math.sign(vn) * 0.6 * (1 - Math.abs(facing)) * normalSign : 0) * Math.min(1, vn / 20);
  if (vn > 1) out.impact = { vn, zone: facing > 0.55 ? 'front' : facing < -0.55 ? 'rear' : 'side' };
}

/** Limitador dos boxes nesse trecho? (para o HUD e para a sessão). */
export const limiterHere = (c: Circuit, car: CarState) => car.surface === 'pit' && inLimiterZone(c, car.s);
