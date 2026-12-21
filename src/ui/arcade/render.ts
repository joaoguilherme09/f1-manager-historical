// Renderização 2D (canvas) da pilotagem: pista em tons de cinza, zebras, grama, brita, barreiras,
// linha de largada, pit lane com boxes, e o carro como sprite geométrico nas cores da equipe,
// com os danos visíveis. Os caminhos da pista são montados uma vez (Path2D em metros).
import { type ArcadeSession, type Circuit, type DamageState, frac, inPitRange, pitTaper, pointAt, wrapS } from '../../engine/arcade';

export interface TrackPaths {
  runoff: Path2D;
  gravel: Path2D;
  pitLane: Path2D;
  pitWall: Path2D;
  asphalt: Path2D;
  lines: Path2D;
  barriers: Path2D;
  kerbs: Path2D;
  limiter: Path2D;
  sectors: Path2D;
  drs: Path2D;
}

function offsetLoop(c: Circuit, d: (i: number) => number) {
  const p = new Path2D();
  for (let i = 0; i <= c.n; i++) {
    const k = i % c.n, dd = d(k);
    const x = c.x[k] + c.nx[k] * dd, y = c.y[k] + c.ny[k] * dd;
    if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
  }
  return p;
}

/** Quadriláteros entre duas distâncias laterais nas amostras em que `on(i)` vale. */
function bands(c: Circuit, on: (i: number) => boolean, d0: (i: number) => number, d1: (i: number) => number) {
  const p = new Path2D();
  for (let i = 0; i < c.n; i++) {
    const j = (i + 1) % c.n;
    if (!on(i) || !on(j)) continue;
    const a0 = d0(i), a1 = d1(i), b0 = d0(j), b1 = d1(j);
    p.moveTo(c.x[i] + c.nx[i] * a0, c.y[i] + c.ny[i] * a0);
    p.lineTo(c.x[i] + c.nx[i] * a1, c.y[i] + c.ny[i] * a1);
    p.lineTo(c.x[j] + c.nx[j] * b1, c.y[j] + c.ny[j] * b1);
    p.lineTo(c.x[j] + c.nx[j] * b0, c.y[j] + c.ny[j] * b0);
    p.closePath();
  }
  return p;
}

/** Trechos contínuos (zebras) como linhas abertas a uma distância lateral. */
function runs(c: Circuit, width: Float32Array, sign: 1 | -1, hw: number) {
  const p = new Path2D();
  let open = false;
  for (let i = 0; i <= c.n; i++) {
    const k = i % c.n, w = width[k];
    if (w > 0) {
      const d = sign * (hw + w / 2 - 0.3);
      const x = c.x[k] + c.nx[k] * d, y = c.y[k] + c.ny[k] * d;
      if (!open) { p.moveTo(x, y); open = true; } else p.lineTo(x, y);
    } else open = false;
  }
  return p;
}

function across(p: Path2D, c: Circuit, s: number, d0: number, d1: number) {
  const a = pointAt(c, s, d0), b = pointAt(c, s, d1);
  p.moveTo(a.x, a.y); p.lineTo(b.x, b.y);
}

export function buildTrackPaths(c: Circuit, drsZones = true): TrackPaths {
  const ring = new Path2D();
  ring.addPath(offsetLoop(c, (i) => c.edgePos[i]));
  ring.addPath(offsetLoop(c, (i) => -c.edgeNeg[i]));
  const asphalt = offsetLoop(c, () => 0);
  const lines = new Path2D();
  lines.addPath(offsetLoop(c, () => c.hw - 0.15));
  lines.addPath(offsetLoop(c, () => -(c.hw - 0.15)));
  const barriers = new Path2D();
  barriers.addPath(offsetLoop(c, (i) => c.edgePos[i]));
  barriers.addPath(offsetLoop(c, (i) => -c.edgeNeg[i]));
  const gravel = new Path2D();
  gravel.addPath(bands(c, (i) => !!c.gravelPos[i], (i) => c.hw + c.kerbPos[i] + 2, (i) => c.edgePos[i] - 0.5));
  gravel.addPath(bands(c, (i) => !!c.gravelNeg[i], (i) => -(c.hw + c.kerbNeg[i] + 2), (i) => -(c.edgeNeg[i] - 0.5)));
  const kerbs = new Path2D();
  kerbs.addPath(runs(c, c.kerbPos, 1, c.hw));
  kerbs.addPath(runs(c, c.kerbNeg, -1, c.hw));
  const p = c.pit, side = p.side;
  const sOf = (i: number) => i * c.ds;
  const pitLane = bands(c, (i) => inPitRange(c, sOf(i)) && pitTaper(c, sOf(i)) > 0, () => side * (c.hw - 0.2), (i) => side * (c.hw + (2.6 + p.laneWidth) * pitTaper(c, sOf(i))));
  const pitWall = bands(c, (i) => inPitRange(c, sOf(i)) && pitTaper(c, sOf(i)) >= 1, () => side * (c.hw + 0.5), () => side * (c.hw + 2.0));
  const limiter = new Path2D();
  across(limiter, c, p.limitStart, side * (c.hw + 2.1), side * (c.hw + 2.6 + p.laneWidth));
  across(limiter, c, p.limitEnd, side * (c.hw + 2.1), side * (c.hw + 2.6 + p.laneWidth));
  const sectors = new Path2D();
  for (const s of c.sectors) across(sectors, c, s, -(c.hw + 1.5), -(c.hw + 0.4));
  const drs = new Path2D();
  if (drsZones) for (const z of c.drs) { across(drs, c, z.start, c.hw + 0.4, c.hw + 2.5); across(drs, c, z.start, -(c.hw + 0.4), -(c.hw + 2.5)); }
  return { runoff: ring, gravel, pitLane, pitWall, asphalt, lines, barriers, kerbs, limiter, sectors, drs };
}

export interface Cam { x: number; y: number; rot: number; scale: number }

/** Câmera atrás do carro (o carro aponta para cima) ou fixa com o norte para cima; afasta com a velocidade. */
export function cameraFor(S: ArcadeSession, mode: 'chase' | 'north', zoom: number, w: number, h: number): Cam {
  const car = S.car, speed = Math.hypot(car.u, car.v);
  const base = Math.min(w, h) / 70;
  const scale = base * zoom * (1.25 - Math.min(0.45, speed / 220));
  const ahead = Math.min(30, speed * 0.35);
  return { x: car.x + Math.cos(car.h) * ahead, y: car.y + Math.sin(car.h) * ahead, rot: mode === 'chase' ? -car.h - Math.PI / 2 : 0, scale };
}
