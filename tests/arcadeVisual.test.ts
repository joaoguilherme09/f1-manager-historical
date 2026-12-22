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

// ======================= PLACAS =======================
{
  let total = 0;
  for (const id of drivableTracks()) {
    const c = buildCircuit(id);
    const boards = brakeBoards(c), corners = brakingCorners(c), prof = referenceProfile(c);
    total += boards.length;
    // 4. várias curvas, em todos os circuitos
    assert(corners.length >= 6, `4. ${id}: curvas de frenagem detectadas (${corners.length})`);
    assert(boards.length >= corners.length * 1.5, `4. ${id}: placas (${boards.length}) nas curvas`);
    assert(corners.some((cn) => [150, 100, 50].every((d) => boards.some((b) => b.ref === cn.ref && b.dist === d))), `4. ${id}: ao menos uma curva com as três placas`);
    let wrongDist = 0, notBraking = 0, onTrack = 0, inPit = 0, nearOther = 0, close = 0, inBarrier = 0;
    for (const b of boards) {
      // 5. distância exata até a referência da curva, medida pelo traçado
      if (Math.abs(wrapS(c, b.ref - b.s) - b.dist) > 0.01) wrongDist++;
      const i = Math.round(wrapS(c, b.s) / c.ds) % c.n, j = Math.round(b.ref / c.ds) % c.n;
      if (prof[i] < prof[j] + 3) notBraking++;
      // 6. nada em cima da pista, das zebras, do pit lane ou de outro trecho do traçado
      const kerb = b.d > 0 ? c.kerbPos[i] : c.kerbNeg[i];
      if (Math.abs(b.d) - BOARD_W / 2 < c.hw + kerb + 0.5) onTrack++;
      const loc = locate(c, b.x, b.y, i);
      const surf = surfaceAt(c, loc.i, loc.s, loc.d);
      if (surf === 'pit' || surf === 'pitwall') inPit++;
      if (!b.onBarrier && surf === 'barrier') inBarrier++;
      for (let k = 0; k < c.n; k += 2) {
        const gap = Math.abs(wrapS(c, k * c.ds - b.s + c.length / 2) - c.length / 2);
        if (gap > 90 && Math.hypot(c.x[k] - b.x, c.y[k] - b.y) < c.hw + 1.5) { nearOther++; break; }
      }
      if (boards.some((o) => o !== b && Math.hypot(o.x - b.x, o.y - b.y) < BOARD_W)) close++;
    }
    assert(wrongDist === 0, `5. ${id}: placas a 150/100/50 m exatos da curva (${wrongDist} erradas)`);
    assert(notBraking === 0, `5. ${id}: placas ficam na zona de frenagem, antes da curva (${notBraking} fora)`);
    assert(onTrack === 0, `6. ${id}: nenhuma placa sobre a pista ou zebra (${onTrack})`);
    assert(inPit === 0, `6. ${id}: nenhuma placa no pit lane (${inPit})`);
    assert(inBarrier === 0, `6. ${id}: placas dentro da área de escape ou presas na barreira (${inBarrier})`);
    assert(nearOther === 0, `6. ${id}: nenhuma placa invade outro trecho do circuito (${nearOther})`);
    assert(close === 0, `6. ${id}: placas sem sobreposição (${close})`);
  }
  assert(total > 400, `placas em todos os circuitos: ${total}`);
  // sem espaço: a placa é omitida, nunca deslocada
  const mon = buildCircuit('monaco');
  const mb = brakeBoards(mon);
  const partial = brakingCorners(mon).filter((cn) => mb.filter((b) => b.ref === cn.ref).length < 3);
  assert(partial.length > 0 && partial.every((cn) => mb.filter((b) => b.ref === cn.ref).every((b) => Math.abs(wrapS(mon, cn.ref - b.s) - b.dist) < 0.01)), '5. Mônaco: curvas sem reta suficiente recebem só as placas que cabem, na distância certa');
  assert(mb.some((b) => b.onBarrier), '6. circuito de rua: placas presas no muro (sem área de escape)');
  // placas desenhadas: número de pé na tela
  const S = createSession(setupFor(2012, 'monza'));
  const { ctx, calls } = fakeCtx();
  const paths = buildTrackPaths(S.circuit);
  const scene: Scene = { teams: seasonEntries(2012), boards: brakeBoards(S.circuit), livery: (id, a, b) => baseLivery(id, 2012, a, b) };
  drawWorld(ctx, S, paths, { x: S.car.x, y: S.car.y, rot: 0.3, scale: 0.05, ax: 640, ay: 400 }, 1280, 720, scene, 0);
  const texts = calls.filter((x) => x.fn === 'fillText').map((x) => x.args[0]);
  assert(['150', '100', '50'].every((t) => texts.includes(t)), '4. placas 150/100/50 desenhadas na pista');
}

// ======================= HUD =======================
{
  // 7–9. regiões em várias resoluções: dentro da tela, sem sobreposição e sem cobrir carro ou pista à frente
  for (const [w, hh] of [[360, 640], [390, 844], [640, 360], [844, 390], [768, 1024], [1024, 768], [1280, 720], [1366, 768], [1920, 1080], [2560, 1440], [3840, 2160]]) {
    const L = hudLayout(w, hh);
    const z = Object.entries(L.zones);
    let bad = 0;
    for (let i = 0; i < z.length; i++) {
      const r = z[i][1];
      if (r.x < 0 || r.y < 0 || r.x + r.w > w + 0.5 || r.y + r.h > hh + 0.5 || r.w < 40 || r.h < 40) bad++;
      if (overlaps(r, L.car) || overlaps(r, L.corridor)) bad++;
      for (let j = i + 1; j < z.length; j++) if (overlaps(r, z[j][1])) bad++;
    }
    assert(bad === 0, `8/9. HUD em ${w}x${hh}: regiões separadas, sem cobrir o carro nem a pista à frente`);
    assert(L.zones.bottom.x + L.zones.bottom.w / 2 === w / 2, `7. ${w}x${hh}: velocidade e marcha centralizadas embaixo`);
  }
  // distribuição padrão: nada concentrado num canto só
  const cfg = defaultHud();
  const used = new Set(cfg.order.map((id) => zoneOf(cfg, id)));
  assert(used.size === HUD_ZONES.length, 'HUD padrão usa todas as regiões da tela');
  assert(zoneOf(cfg, 'speed') === 'bottom' && zoneOf(cfg, 'timing') === 'top' && zoneOf(cfg, 'tyres') === 'left' && zoneOf(cfg, 'components') === 'right' && zoneOf(cfg, 'flags') === 'alerts' && zoneOf(cfg, 'messages') === 'radio', 'regiões padrão conforme a especificação');
  assert(Math.max(...HUD_ZONES.map((z) => widgetsIn(cfg, z.id).length)) <= 3, 'no máximo três indicadores por região');
  // personalização preservada: mover de região, reordenar na região, desligar, críticos nunca somem
  let c2 = setZone(cfg, 'minimap', 'right');
  assert(zoneOf(c2, 'minimap') === 'right' && widgetsIn(c2, 'left').every((id) => id !== 'minimap'), 'indicador muda de região');
  c2 = moveWidget(c2, 'fuel', -1);
  assert(widgetsIn(c2, 'left')[0] === 'fuel', 'reordenar dentro da região');
  c2 = toggleWidget(toggleWidget(c2, 'flags'), 'tyres');
  const spec = createSession(setupFor(2015, 'monza')).spec;
  assert(widgetMode(c2, spec, 'flags') === 'compact' && widgetMode(c2, spec, 'tyres') === 'off', 'crítico desligado fica compacto; os outros somem');
  const back = sanitizeHud(JSON.parse(JSON.stringify(c2)));
  assert(JSON.stringify(back) === JSON.stringify(c2), 'configuração com regiões é salva e lida igual');
  const legacy = sanitizeHud({ order: ['speed', 'timing', 'lap'] as HudWidget[], hidden: ['minimap'] } as never);
  assert(legacy.hidden.includes('minimap') && Object.keys(legacy.zones).length === 0 && zoneOf(legacy, 'speed') === 'bottom', 'HUD salvo na versão 1.0 migra para a nova distribuição sem perder o que foi desligado');
  assert(zoneOf(sanitizeHud({ ...cfg, zones: { speed: 'nada' as never } }), 'speed') === DEFAULT_ZONE.speed, 'região inválida volta ao padrão');
  // HUD renderizado em várias telas: cada região aparece e nada sai "undefined"/NaN
  const S = createSession(setupFor(2018, 'interlagos'));
  releaseCar(S);
  for (let k = 0; k < 150 / DT; k++) stepSession(S, bot(S), DT);
  S.damage.frontWing.damage = 70;
  for (const [w, hh] of [[390, 844], [1280, 720], [1920, 1080]]) {
    const html = renderToString(h(Hud, { S, cfg, drsAllowed: true, layout: hudLayout(w, hh) }));
    const text = html.replace(/<[^>]+>/g, ' ');
    assert(!/undefined|NaN|Infinity/.test(text), `7. HUD ${w}x${hh} sem valores quebrados`);
    for (const z of HUD_ZONES) assert(html.includes(`aria-label="${z.name}"`), `HUD ${w}x${hh}: região "${z.name}" presente`);
    assert(/km\/h/.test(text) && /Volta/.test(text) && /Integridade/.test(text), `7. HUD ${w}x${hh}: velocidade, volta e componentes visíveis`);
  }
}
