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

export function drawWorld(ctx: CanvasRenderingContext2D, S: ArcadeSession, paths: TrackPaths, cam: Cam, w: number, h: number, teams: { color: string; color2: string }[], t: number) {
  const c = S.circuit;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#183320';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h * 0.58);
  ctx.rotate(cam.rot);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);
  ctx.lineJoin = 'round';

  ctx.fillStyle = c.street ? '#3b4048' : '#2c6332';
  ctx.fill(paths.runoff, 'evenodd');
  ctx.fillStyle = '#b9a47a';
  ctx.fill(paths.gravel);
  ctx.fillStyle = '#4a4f58';
  ctx.fill(paths.pitLane);
  ctx.strokeStyle = '#555b66';
  ctx.lineWidth = c.hw * 2;
  ctx.stroke(paths.asphalt);
  ctx.fillStyle = '#9aa1ad';
  ctx.fill(paths.pitWall);

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#d8323a';
  ctx.stroke(paths.kerbs);
  ctx.setLineDash([2.2, 2.2]);
  ctx.strokeStyle = '#f2f2f2';
  ctx.stroke(paths.kerbs);
  ctx.setLineDash([]);

  ctx.lineWidth = 0.25;
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.stroke(paths.lines);
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke(paths.limiter);
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = 0.6;
  ctx.stroke(paths.sectors);
  ctx.strokeStyle = '#30d158';
  ctx.stroke(paths.drs);

  ctx.lineWidth = 1.1;
  ctx.strokeStyle = c.street ? '#c9ccd2' : '#e4e6ea';
  ctx.stroke(paths.barriers);
  ctx.lineWidth = 0.4;
  ctx.setLineDash([1.2, 1.2]);
  ctx.strokeStyle = '#2a2d33';
  ctx.stroke(paths.barriers);
  ctx.setLineDash([]);

  drawStartLine(ctx, c);
  drawBoxes(ctx, c, teams, S.pit.boxS);
  drawCar(ctx, S, t);
}

function drawStartLine(ctx: CanvasRenderingContext2D, c: Circuit) {
  const cells = 12, cw = (c.hw * 2) / cells;
  const h = Math.atan2(c.ty[0], c.tx[0]);
  ctx.save();
  ctx.translate(c.x[0], c.y[0]);
  ctx.rotate(h);
  for (let r = 0; r < 2; r++) for (let k = 0; k < cells; k++) {
    ctx.fillStyle = (k + r) % 2 ? '#111' : '#fff';
    ctx.fillRect(r * 0.6 - 0.6, -c.hw + k * cw, 0.6, cw);
  }
  ctx.restore();
}

function drawBoxes(ctx: CanvasRenderingContext2D, c: Circuit, teams: { color: string; color2: string }[], playerBox: number) {
  const p = c.pit;
  p.boxes.forEach((s, k) => {
    const team = teams[k];
    if (!team) return;
    const a = pointAt(c, s, p.side * (p.laneOffset + 2.2));
    const h = Math.atan2(c.ty[Math.floor(wrapS(c, s) / c.ds) % c.n], c.tx[Math.floor(wrapS(c, s) / c.ds) % c.n]);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(h);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(-4, -1.6, 8, 3.2);
    ctx.strokeStyle = Math.abs(s - playerBox) < 1 ? '#ffd60a' : team.color;
    ctx.lineWidth = Math.abs(s - playerBox) < 1 ? 0.5 : 0.3;
    ctx.strokeRect(-4, -1.6, 8, 3.2);
    ctx.fillStyle = team.color;
    ctx.fillRect(-4, p.side * 1.6 - (p.side > 0 ? 0 : 0.8), 8, 0.8);
    ctx.restore();
  });
}

/** Sprite geométrico do carro: asas, rodas, carroceria e cockpit; danos alteram o desenho. */
export function drawCar(ctx: CanvasRenderingContext2D, S: ArcadeSession, t: number) {
  const car = S.car, sp = S.spec, dm: DamageState = S.damage;
  const L = sp.length, W = sp.width;
  const speed = Math.hypot(car.u, car.v);
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.h);
  // fumaça (motor danificado ou superaquecido) e faíscas (assoalho raspando)
  if (frac(dm, 'engine') < 0.35 || S.fx.heat > 0.6) {
    for (let k = 0; k < 6; k++) {
      const ph = (t * 1.7 + k / 6) % 1;
      ctx.fillStyle = `rgba(200,200,200,${0.35 * (1 - ph)})`;
      ctx.beginPath(); ctx.arc(-L / 2 - ph * 6, Math.sin(k * 7 + t * 3) * 0.6, 0.6 + ph * 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (frac(dm, 'floor') < 0.6 && speed > 40 && Math.floor(t * 20) % 3 === 0) {
    ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 0.12;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-L / 2 + 0.5, (k - 1) * 0.4); ctx.lineTo(-L / 2 - 1.5 - k * 0.5, (k - 1) * 0.7); ctx.stroke(); }
  }
  // rodas (roda danificada fica torta; solta, some)
  const whl = frac(dm, 'wheels');
  const wheel = (x: number, y: number, k: number) => {
    if (dm.wheels.failed && k === 0) return;
    ctx.save(); ctx.translate(x, y);
    if (x > 0) ctx.rotate(car.steer * 0.35);
    if (whl < 0.45 && k === 0) ctx.rotate(0.35);
    ctx.fillStyle = '#121212'; ctx.fillRect(-0.36, -0.21, 0.72, 0.42);
    ctx.restore();
  };
  const wx = L / 2 - 0.95, wy = W / 2 - 0.2;
  wheel(wx, -wy, 0); wheel(wx, wy, 1); wheel(-wx + 0.15, -wy, 2); wheel(-wx + 0.15, wy, 3);
  // asa traseira
  const rw = frac(dm, 'rearWing');
  if (rw > 0.15 && !dm.rearWing.failed) {
    ctx.save(); ctx.translate(-L / 2 + 0.25, 0); if (rw < 0.45) ctx.rotate(0.25);
    ctx.fillStyle = sp.color2; ctx.fillRect(-0.25, -W * 0.42 * (rw < 0.65 ? 0.75 : 1), 0.5, W * 0.84 * (rw < 0.65 ? 0.75 : 1));
    ctx.restore();
  }
  // carroceria
  const bo = frac(dm, 'bodywork');
  ctx.fillStyle = sp.color;
  ctx.beginPath();
  ctx.moveTo(L / 2 - 0.35, 0);
  ctx.lineTo(L / 2 - 1.5, -0.28); ctx.lineTo(0.6, -0.42); ctx.lineTo(0.3, -W * 0.38); ctx.lineTo(-1.3, -W * 0.36); ctx.lineTo(-L / 2 + 0.6, -0.3);
  ctx.lineTo(-L / 2 + 0.6, 0.3); ctx.lineTo(-1.3, W * 0.36 * (bo < 0.5 ? 0.6 : 1)); ctx.lineTo(0.3, W * 0.38); ctx.lineTo(0.6, 0.42); ctx.lineTo(L / 2 - 1.5, 0.28);
  ctx.closePath(); ctx.fill();
  if (bo < 0.75) { ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.moveTo(0.1, -0.5); ctx.lineTo(-0.9, -0.2); ctx.moveTo(-0.3, 0.5); ctx.lineTo(-1.1, 0.25); ctx.stroke(); }
  // cockpit e halo
  ctx.fillStyle = '#0b0b0b';
  ctx.beginPath(); ctx.ellipse(-0.1, 0, 0.55, 0.26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f5f5f5';
  ctx.beginPath(); ctx.arc(-0.15, 0, 0.14, 0, Math.PI * 2); ctx.fill();
  if (sp.halo) { ctx.strokeStyle = '#1c1c1c'; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.ellipse(0, 0, 0.5, 0.3, 0, 0, Math.PI * 2); ctx.moveTo(0.5, 0); ctx.lineTo(0.95, 0); ctx.stroke(); }
  // asa dianteira: perde as pontas, entorta e some conforme o dano
  const fw = frac(dm, 'frontWing');
  if (fw > 0.15 && !dm.frontWing.failed) {
    ctx.save(); ctx.translate(L / 2 - 0.2, 0); if (fw < 0.45) ctx.rotate(-0.18);
    const left = fw < 0.65 ? 0.45 : 1;
    ctx.fillStyle = sp.color2; ctx.fillRect(-0.2, -W / 2, 0.38, W / 2 + (W / 2) * left);
    ctx.restore();
  }
  ctx.restore();
}

/** Desenho miniatura do traçado (mapa) com setores, boxes e o carro. */
export function drawMinimap(ctx: CanvasRenderingContext2D, S: ArcadeSession, w: number, h: number) {
  const c = S.circuit, b = c.bounds;
  const k = Math.min((w - 12) / (b.maxX - b.minX), (h - 12) / (b.maxY - b.minY));
  const ox = (w - (b.maxX - b.minX) * k) / 2 - b.minX * k, oy = (h - (b.maxY - b.minY) * k) / 2 - b.minY * k;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const P = (s: number, d = 0) => { const p = pointAt(c, s, d); return [p.x * k + ox, p.y * k + oy] as const; };
  const sec = ['#ff453a', '#0a84ff', '#ffd60a'];
  const bounds = [0, c.sectors[0], c.sectors[1], c.length];
  ctx.lineWidth = 3; ctx.lineJoin = 'round';
  for (let q = 0; q < 3; q++) {
    ctx.strokeStyle = sec[q]; ctx.beginPath();
    for (let s = bounds[q]; s <= bounds[q + 1]; s += c.ds * 3) { const [x, y] = P(s); if (s === bounds[q]) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    const [x, y] = P(bounds[q + 1]); ctx.lineTo(x, y);
    ctx.stroke();
  }
  // pit lane
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let g = 0; g <= c.pit.length; g += 10) { const [x, y] = P(c.pit.entry + g, c.pit.side * (c.hw + 6) * pitTaper(c, c.pit.entry + g)); if (g === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
  ctx.stroke();
  const [sx, sy] = P(0);
  ctx.fillStyle = '#fff'; ctx.fillRect(sx - 2, sy - 2, 4, 4);
  const [cx, cy] = [S.car.x * k + ox, S.car.y * k + oy];
  ctx.fillStyle = S.spec.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
