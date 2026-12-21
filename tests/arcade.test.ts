// Testes da pilotagem arcade 2D (Etapas 1–3). Rodam sem navegador: o "piloto" dos testes
// é o piloto automático, que usa os mesmos comandos (acelerador, freio, direção) e a mesma física do jogador.
import { getRegs } from '../src/data/regulations';
import { SEASONS } from '../src/data/seasons';
import { getTrack } from '../src/data/tracks';
import {
  type ArcadeSession, type KV, type SessionSetup, ARCADE_KEYS, arcadeTracks, buildCircuit, createSession, defaultHud, drivableTracks, drive,
  effects, finish, freshDamage, idealLap, integrity, kmh, loadLog, loadRecords, loadSettings, locate, planService, recordKey, releaseCar,
  requestPit, restartLap, sanitizeHud, saveSession, saveSettings, setPaused, stepSession, summarize, surfaceAt, toggleWidget, widgetMode,
  applyImpact, checkFailures, buildSpec, seasonTeam, initCar, stepCar, NO_INPUT,
} from '../src/engine/arcade';
import { Rng } from '../src/engine/rng';
import { createCareer } from '../src/engine/career';
import { simulateWeekend } from '../src/engine/flow';
import { ratingsOf, teamDrivers } from '../src/engine/people';
import { readControls } from '../src/ui/arcade/input';

let failures = 0, checks = 0;
const assert = (cond: unknown, msg: string) => { checks++; if (!cond) { failures++; console.error('FALHA:', msg); } };
const DT = 1 / 120;

const setupFor = (year: number, trackId: string, teamIdx = 3, o: Partial<SessionSetup> = {}): SessionSetup => {
  const t = SEASONS[year].teams[teamIdx];
  return { year, trackId, teamId: t.id, driverId: t.drivers[0], compound: getRegs(year).dryCompounds[0], fuel: 30, gearMode: 'auto', pitAssist: true, minutes: 30, seed: 7, ...o };
};

/** Piloto de teste: segue a linha central, deixando os boxes com a assistência. */
const bot = (S: ArcadeSession) => (S.pit.auto || S.pit.phase === 'hold' || S.pit.phase === 'service' ? { ...NO_INPUT } : drive(S.spec, S.circuit, S.car, S.profile));
function run(S: ArcadeSession, secs: number, until?: (S: ArcadeSession) => boolean) {
  for (let k = 0; k < secs / DT; k++) {
    stepSession(S, bot(S), DT);
    if (until?.(S)) return true;
  }
  return false;
}
const timedLaps = (S: ArcadeSession) => S.timing.laps.filter((l) => !l.out);

function memKV(): KV & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return { data, get: async <T>(k: string) => data.get(k) as T | undefined, set: async (k, v) => { data.set(k, JSON.parse(JSON.stringify(v))); } };
}

// ---------- circuitos: construídos a partir dos traçados reais ----------
{
  const ids = drivableTracks();
  assert(ids.length >= 19, `circuitos pilotáveis: ${ids.length}`);
  for (const id of ids) {
    const c = buildCircuit(id);
    const L = getTrack(id).lengthKm * 1000;
    assert(Math.abs(c.length - L) / L < 0.01, `${id}: comprimento ${c.length.toFixed(0)} m ≈ oficial ${L} m`);
    assert(c.pit.length > 300 && c.pit.boxes.length >= 12, `${id}: pit lane com boxes`);
    assert(c.sectors[0] > 0 && c.sectors[1] > c.sectors[0] && c.sectors[1] < c.length, `${id}: setores`);
    const p = locate(c, c.x[10], c.y[10]);
    assert(p.i === 10 && Math.abs(p.d) < 0.01, `${id}: localizar um ponto da linha central`);
    assert(surfaceAt(c, 10, p.s, 0) === 'asphalt', `${id}: linha central é asfalto`);
    let barrier = 0;
    for (let i = 0; i < c.n; i += 5) if (surfaceAt(c, i, i * c.ds, (c.pit.side > 0 ? -1 : 1) * (c.edgeNeg[i] + 0.5)) === 'barrier' || surfaceAt(c, i, i * c.ds, -(c.edgeNeg[i] + 0.5)) === 'barrier') barrier++;
    assert(barrier > c.n / 5 / 2, `${id}: barreiras além da área de escape`);
  }
  assert(arcadeTracks(2012).length >= 15 && arcadeTracks(2021).length >= 8, 'circuitos por temporada');
}

// ---------- 1. acelera e freia ----------
{
  const spec = buildSpec({ year: 2012, trackId: 'monza', team: seasonTeam(2012, 'mclaren'), driverId: 'hamilton' });
  const c = buildCircuit('monza');
  const fx = effects(freshDamage(), 1);
  const env = { circuit: c, effects: fx, tyreGrip: 1, gearMode: 'auto' as const, limiterKmh: null };
  // começo da maior reta de Monza (a zona de DRS começa 110 m depois dele)
  const s0 = c.drs[0].start - 110;
  const car = initCar(spec, c, s0, 0, 30);
  let t100 = 0, t200 = 0, t = 0;
  // a direção vem do piloto automático (a reta tem leves curvas); pedais no máximo
  const steerOf = (k: typeof car) => drive(spec, c, k, new Float64Array(c.n).fill(999)).steer;
  while (t < 20 && kmh(car) < 300) { stepCar(spec, car, { throttle: 1, brake: 0, steer: steerOf(car) }, env, DT); t += DT; if (!t100 && kmh(car) >= 100) t100 = t; if (!t200 && kmh(car) >= 200) t200 = t; }
  assert(t100 > 1.6 && t100 < 3.8, `0–100 km/h em ${t100.toFixed(2)} s`);
  assert(t200 > 3.5 && t200 < 8, `0–200 km/h em ${t200.toFixed(2)} s`);
  assert(car.gear >= 6, `câmbio automático subiu as marchas (marcha ${car.gear})`);
  const v0 = kmh(car), x0 = car.odometer;
  let tb = 0;
  while (kmh(car) > 100 && tb < 10) { stepCar(spec, car, { throttle: 0, brake: 1, steer: steerOf(car) }, env, DT); tb += DT; }
  const dist = car.odometer - x0;
  assert(tb < 3.5 && dist < 190, `frenagem ${v0.toFixed(0)}→100 km/h em ${tb.toFixed(2)} s / ${dist.toFixed(0)} m`);
  // sem frear (só soltando o acelerador) o carro perde velocidade bem mais devagar
  const car2 = initCar(spec, c, s0, 0, 30);
  for (let k = 0; k < 12 / DT && kmh(car2) < kmh(car) + v0 - 100; k++) stepCar(spec, car2, { throttle: 1, brake: 0, steer: steerOf(car2) }, env, DT);
  const x1 = car2.odometer;
  while (kmh(car2) > 100 && car2.odometer - x1 < 2000) stepCar(spec, car2, { ...NO_INPUT, steer: steerOf(car2) }, env, DT);
  assert(car2.odometer - x1 > dist * 2, 'freio desacelera muito mais do que tirar o pé');
  // velocidade máxima limitada pelo arrasto
  const car3 = initCar(spec, c, s0, 0, 30);
  for (let k = 0; k < 14 / DT; k++) stepCar(spec, car3, { throttle: 1, brake: 0, steer: steerOf(car3) }, env, DT);
  assert(kmh(car3) < spec.vmax * 3.6 * 1.03 + 1, `velocidade máxima ${kmh(car3).toFixed(0)} km/h ≤ ${(spec.vmax * 3.6).toFixed(0)}`);
  // câmbio manual: recusa redução que estouraria o giro
  const man = { ...env, gearMode: 'manual' as const };
  const car4 = initCar(spec, c, s0, 0, 30);
  for (let k = 0; k < 3.5 / DT; k++) stepCar(spec, car4, { throttle: 1, brake: 0, steer: steerOf(car4) }, man, DT);
  assert(car4.gear === 1 && car4.rpm >= spec.rpmMax * 0.99, 'manual: fica na marcha até o jogador trocar (limitador de giro)');
  const r = stepCar(spec, car4, { throttle: 1, brake: 0, steer: 0, shiftUp: true }, man, DT);
  assert(car4.gear === 2 && r.shifts === 1, 'manual: E sobe a marcha');
  for (let k = 0; k < 1.5 / DT; k++) stepCar(spec, car4, { throttle: 1, brake: 0, steer: steerOf(car4) }, man, DT);
  const down = stepCar(spec, car4, { throttle: 1, brake: 0, steer: 0, shiftDown: true }, man, DT);
  assert(car4.gear === 2 && !!down.refused, 'manual: redução recusada com giro alto');
}
