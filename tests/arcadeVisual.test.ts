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

// ======================= CÂMERA =======================
{
  const S = createSession(setupFor(2012, 'monza'));
  releaseCar(S);
  for (let k = 0; k < 60 / DT && S.car.s < 200; k++) stepSession(S, bot(S), DT);
  const [w, hh] = [1280, 720];
  const sizeAt = (kmhTarget: number) => {
    const st = newCamState();
    S.car.u = kmhTarget / 3.6; S.car.v = 0;
    let cam = updateCamera(st, S, 'chase', 1, w, hh, 1 / 60);
    for (let f = 0; f < 600; f++) cam = updateCamera(st, S, 'chase', 1, w, hh, 1 / 60);
    return { px: S.spec.length * cam.scale, pos: carOnScreen(cam, S.car.x, S.car.y) };
  };
  // 1. baixa, média e alta velocidade
  const low = sizeAt(60), mid = sizeAt(170), high = sizeAt(320);
  assert(low.px >= 50 && mid.px >= 45 && high.px >= 45, `1. carro com tamanho visível em qualquer velocidade (${low.px.toFixed(0)}/${mid.px.toFixed(0)}/${high.px.toFixed(0)} px)`);
  // 2. tamanho quase constante: afasta no máximo 14%
  assert(high.px / low.px >= 1 - CAMERA.maxZoomOut - 1e-9, `2. afastamento limitado (${((1 - high.px / low.px) * 100).toFixed(1)}%)`);
  for (const [cw, ch] of [[360, 640], [390, 844], [1280, 720], [1920, 1080], [3840, 2160]]) {
    const px = S.spec.length * baseScale(cw, ch, 1) * (1 - CAMERA.maxZoomOut);
    assert(px >= 28 && px / Math.sqrt(cw * ch) > 0.045, `2. carro legível em ${cw}x${ch} (${px.toFixed(0)} px)`);
  }
  // 3. enquadramento estável numa volta completa (60 qps): sem saltos de zoom, posição ou rotação
  for (const tr of ['monza', 'monaco', 'suzuka']) {
    const R = createSession(setupFor(2018, tr));
    releaseCar(R);
    const st = newCamState();
    let prev: { x: number; y: number } | null = null, prevScale = 0, prevRot = 0;
    let maxJump = 0, maxScaleStep = 0, maxRotStep = 0, outOfBand = 0, frames = 0, laps0 = 0;
    for (let k = 0; k < 400 / DT && R.timing.laps.length < 2; k++) {
      stepSession(R, bot(R), DT);
      if (k % 2) continue; // um quadro a cada 2 passos de física = 60 qps
      const cam = updateCamera(st, R, 'chase', 1, w, hh, 1 / 60);
      const pos = carOnScreen(cam, R.car.x, R.car.y);
      if (prev) {
        maxJump = Math.max(maxJump, Math.hypot(pos.x - prev.x, pos.y - prev.y));
        maxScaleStep = Math.max(maxScaleStep, Math.abs(cam.scale - prevScale) / prevScale);
        maxRotStep = Math.max(maxRotStep, Math.abs(Math.atan2(Math.sin(cam.rot - prevRot), Math.cos(cam.rot - prevRot))));
      }
      if (R.pit.phase === 'none' && (pos.y < hh * 0.5 || pos.y > hh * 0.8 || Math.abs(pos.x - w / 2) > w * 0.12)) outOfBand++;
      prev = pos; prevScale = cam.scale; prevRot = cam.rot; frames++;
      laps0 = R.timing.laps.length;
    }
    assert(laps0 >= 1, `3. ${tr}: volta completa com a câmera nova`);
    assert(maxScaleStep < 0.004, `3. ${tr}: zoom muda suavemente (máx. ${(maxScaleStep * 100).toFixed(2)}% por quadro)`);
    assert(maxJump < 14, `3. ${tr}: o carro não salta na tela (máx. ${maxJump.toFixed(1)} px por quadro)`);
    assert(maxRotStep < 0.08, `3. ${tr}: a rotação não dá trancos (máx. ${maxRotStep.toFixed(3)} rad por quadro)`);
    assert(outOfBand / frames < 0.01, `3. ${tr}: o carro fica no terço de baixo, centralizado (${outOfBand}/${frames} quadros fora)`);
  }
  // olhar à frente segue o traçado: numa curva o ponto de mira fica do lado de dentro
  const C = createSession(setupFor(2012, 'monza'));
  const c = C.circuit;
  const corner = brakingCorners(c)[0];
  C.car.s = corner.ref + 10; C.car.d = 0;
  const p0 = { x: c.x[Math.round(C.car.s / c.ds)], y: c.y[Math.round(C.car.s / c.ds)] };
  C.car.x = p0.x; C.car.y = p0.y; C.car.h = Math.atan2(c.ty[Math.round(C.car.s / c.ds)], c.tx[Math.round(C.car.s / c.ds)]); C.car.u = 30;
  const st = newCamState();
  const cam = updateCamera(st, C, 'north', 1, w, hh, 1 / 60);
  const i = Math.round(C.car.s / c.ds);
  const side = (cam.x - C.car.x) * c.nx[i] + (cam.y - C.car.y) * c.ny[i];
  assert(Math.sign(side) === corner.inside, '3. em curva, a câmera mira o traçado à frente (lado de dentro), não a reta do bico');
}
