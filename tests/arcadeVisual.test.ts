// Testes da atualização 1.1 da pilotagem arcade: câmera, placas de frenagem, HUD distribuído e
// designs históricos dos carros. Rodam sem navegador: o canvas é um contexto falso que registra as
// chamadas, os sprites originais são lidos dos PNG de public/cars e o HUD é renderizado no servidor.
import { renderToString } from 'react-dom/server';
import { createElement as h } from 'react';
import { getRegs } from '../src/data/regulations';
import { SEASONS, YEARS } from '../src/data/seasons';
import {
  type ArcadeSession, type HudWidget, type SessionSetup, BOARD_W, DEFAULT_ZONE, HUD_ZONES, NO_INPUT, brakeBoards, brakingCorners, buildCircuit,
  createSession, defaultHud, drivableTracks, drive, kmh, locate, moveWidget, referenceProfile, releaseCar, sanitizeHud, seasonEntries, setZone,
  stepSession, surfaceAt, toggleWidget, widgetMode, widgetsIn, wrapS, zoneOf,
} from '../src/engine/arcade';
import { spriteFor } from '../src/ui/components/CarSvg';
import { CAMERA, baseScale, carOnScreen, newCamState, updateCamera } from '../src/ui/arcade/camera';
import Hud from '../src/ui/arcade/Hud';
import { hudLayout, overlaps } from '../src/ui/arcade/hudLayout';
import { readControls } from '../src/ui/arcade/input';
import { type Livery, baseLivery, colorDistance, eraShape, liveryFromSprite, paletteFromPixels } from '../src/ui/arcade/livery';
import { type Scene, buildTrackPaths, drawCarShape, drawWorld } from '../src/ui/arcade/render';
import { readPng } from './helpers/png';

let failures = 0, checks = 0;
const assert = (cond: unknown, msg: string) => { checks++; if (!cond) { failures++; console.error('FALHA:', msg); } };
const DT = 1 / 120;

const setupFor = (year: number, trackId: string, teamIdx = 3, o: Partial<SessionSetup> = {}): SessionSetup => {
  const t = SEASONS[year].teams[teamIdx];
  return { year, trackId, teamId: t.id, driverId: t.drivers[0], compound: getRegs(year).dryCompounds[0], fuel: 30, gearMode: 'auto', pitAssist: true, minutes: 30, seed: 7, ...o };
};
const bot = (S: ArcadeSession) => (S.pit.auto || S.pit.phase === 'hold' || S.pit.phase === 'service' ? { ...NO_INPUT } : drive(S.spec, S.circuit, S.car, S.profile));

// ---------- contexto 2D falso: registra chamadas e números não finitos ----------
class P2D { addPath() {} moveTo() {} lineTo() {} closePath() {} }
(globalThis as { Path2D?: unknown }).Path2D = P2D;
interface Call { fn: string; args: unknown[]; fill?: unknown }
function fakeCtx() {
  const calls: Call[] = [];
  let bad = 0;
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (t, k: string) => {
      if (k in t) return t[k];
      if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
      return (...args: unknown[]) => { for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) bad++; calls.push({ fn: k, args, fill: t.fillStyle }); };
    },
    set: (t, k: string, v) => { t[k] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, bad: () => bad };
}
