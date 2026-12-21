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
