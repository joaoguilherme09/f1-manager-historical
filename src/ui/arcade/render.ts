// Renderização 2D (canvas) da pilotagem: pista em tons de cinza, zebras, grama, brita, barreiras,
// linha de largada, placas de frenagem, pit lane com boxes e carros parados, e o carro no formato da
// sua era com a pintura histórica da equipe (livery.ts), com os danos visíveis. Os caminhos da pista
// são montados uma vez (Path2D em metros).
import { type ArcadeSession, type BrakeBoard, type Circuit, type DamageState, BOARD_D, BOARD_W, frac, headingAt, inPitRange, pitTaper, pointAt, wrapS } from '../../engine/arcade';
import type { Cam } from './camera';
import { type EraShape, type Livery, parseHex } from './livery';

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

export interface Scene {
  /** Equipes da temporada (boxes e carros parados), na ordem dos boxes. */
  teams: { id: string; color: string; color2: string }[];
  /** Pintura de cada equipe (design histórico da temporada). */
  livery: (teamId: string, color: string, color2: string) => Livery;
  boards: BrakeBoard[];
}

/** Raio (m) visível a partir do centro da câmera, para não desenhar o que está fora da tela. */
const viewRadius = (cam: Cam, w: number, h: number) => Math.hypot(w, h) / cam.scale;

export function drawWorld(ctx: CanvasRenderingContext2D, S: ArcadeSession, paths: TrackPaths, cam: Cam, w: number, h: number, scene: Scene, t: number) {
  const c = S.circuit;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#183320';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(cam.ax, cam.ay);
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

  const R = viewRadius(cam, w, h);
  drawStartLine(ctx, c);
  drawBoards(ctx, scene.boards, cam, R);
  drawBoxes(ctx, c, scene.teams, S.pit.boxS);
  drawParkedCars(ctx, S, scene, cam, R);
  const me = scene.livery(S.spec.teamId, S.spec.color, S.spec.color2);
  drawCar(ctx, S, me, t);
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

/** Placas de distância: painel atravessado à pista, número sempre de pé na tela. */
export function drawBoards(ctx: CanvasRenderingContext2D, boards: BrakeBoard[], cam: Cam, radius: number) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const b of boards) {
    if (Math.abs(b.x - cam.x) > radius || Math.abs(b.y - cam.y) > radius) continue;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.h);
    // poste/sombra e painel (largura atravessada à pista)
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(-BOARD_D / 2 + 0.15, -BOARD_W / 2 + 0.15, BOARD_D, BOARD_W);
    ctx.fillStyle = b.dist === 50 ? '#ffd60a' : '#f5f5f5';
    ctx.fillRect(-BOARD_D / 2, -BOARD_W / 2, BOARD_D, BOARD_W);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 0.1;
    ctx.strokeRect(-BOARD_D / 2, -BOARD_W / 2, BOARD_D, BOARD_W);
    // número de pé para quem olha a tela (desfaz a rotação da pista e da câmera)
    ctx.rotate(-b.h - cam.rot);
    ctx.scale(0.05, 0.05);
    ctx.fillStyle = '#111';
    ctx.font = '800 17px "Titillium Web", system-ui, sans-serif';
    ctx.fillText(String(b.dist), 0, 1);
    ctx.restore();
  }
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

/** Carros das outras equipes parados nos seus boxes, cada um com o design da própria equipe/temporada. */
export function drawParkedCars(ctx: CanvasRenderingContext2D, S: ArcadeSession, scene: Scene, cam: Cam, radius: number) {
  const c = S.circuit, p = c.pit, sp = S.spec;
  p.boxes.forEach((s, k) => {
    const team = scene.teams[k];
    if (!team || team.id === sp.teamId || Math.abs(s - S.pit.boxS) < 1) return;
    const a = pointAt(c, s, p.side * (p.laneOffset + 2.2));
    if (Math.abs(a.x - cam.x) > radius || Math.abs(a.y - cam.y) > radius) return;
    const h = headingAt(c, s);
    drawCarShape(ctx, { x: a.x, y: a.y, h, steer: 0, L: sp.length, W: sp.width }, scene.livery(team.id, team.color, team.color2), null);
  });
}

export interface CarPose { x: number; y: number; h: number; steer: number; L: number; W: number }

const DARK = '#15171c';

/** Faixa do sprite que pode pintar a carroceria (cinza escuro de pneu/contorno não pinta, salvo em carro escuro). */
function usableBand(band: string, base: string) {
  const [r, g, b] = parseHex(band), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const neutralDark = mx - mn < 22 && mx < 150;
  const [r0, g0, b0] = parseHex(base);
  const baseDark = Math.max(r0, g0, b0) < 70;
  return !neutralDark || baseDark;
}

/** Contorno da carroceria (bico, cockpit, sidepods, "garrafa de Coca-Cola" e câmbio) conforme a era. */
function bodyPath(ctx: CanvasRenderingContext2D, L: number, W: number, sh: EraShape, sidepodCut: number) {
  const tip = sh.nose === 'dedo' ? L / 2 - 0.12 : L / 2 - 0.3;
  const tipHalf = { alto: 0.17, degrau: 0.15, dedo: 0.05, curto: 0.11, largo: 0.16 }[sh.nose];
  const shoulder = sh.nose === 'dedo' ? 0.15 : sh.nose === 'alto' ? 0.25 : 0.22;
  const pod = W * (sh.wide ? 0.43 : 0.4);
  const coke = W * (sh.wide ? 0.17 : 0.21);
  const pts: [number, number][] = [
    [L / 2 - (sh.nose === 'dedo' ? 0.75 : 1.5), shoulder],
    [0.75, 0.33],
    [0.45, pod * 0.8],
    [0.2, pod],
    [-0.45, pod],
    [-1.35, coke],
    [-L / 2 + 0.55, 0.16],
  ];
  ctx.beginPath();
  ctx.moveTo(tip, -tipHalf);
  for (const [x, y] of pts) ctx.lineTo(x, -y);
  for (let i = pts.length - 1; i >= 0; i--) { const [x, y] = pts[i]; ctx.lineTo(x, i >= 2 && i <= 4 ? y * sidepodCut : y); }
  if (sh.nose === 'alto') ctx.quadraticCurveTo(tip + 0.14, 0, tip, -tipHalf);
  ctx.lineTo(tip, tipHalf);
  ctx.closePath();
}

/**
 * Carro visto de cima no formato da sua era e com a pintura da equipe/temporada. Danos (quando há)
 * entortam e arrancam asas, deixam a roda torta ou solta e amassam a lateral.
 */
export function drawCarShape(ctx: CanvasRenderingContext2D, pose: CarPose, liv: Livery, dm: DamageState | null) {
  const { L, W } = pose, sh = liv.shape;
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.h);
  // sombra
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath(); ctx.ellipse(-0.1, 0.12, L / 2, W / 2 - 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // assoalho (com o corte diagonal de 2021 diante das rodas traseiras)
  const fx0 = -L / 2 + 1.05, fx1 = L / 2 - 1.55, fw = W * 0.4;
  ctx.fillStyle = DARK;
  ctx.beginPath();
  ctx.moveTo(fx1, -fw * 0.9); ctx.lineTo(fx0 + (sh.floorCut ? 0.45 : 0), -fw); ctx.lineTo(fx0, -fw * (sh.floorCut ? 0.8 : 1));
  ctx.lineTo(fx0, fw * (sh.floorCut ? 0.8 : 1)); ctx.lineTo(fx0 + (sh.floorCut ? 0.45 : 0), fw); ctx.lineTo(fx1, fw * 0.9);
  ctx.closePath(); ctx.fill();
  // rodas (traseiras mais largas; carros largos de 2017+ com pneus mais largos)
  const whl = dm ? frac(dm, 'wheels') : 1;
  const rearW = sh.wide ? 0.405 : 0.36, frontW = sh.wide ? 0.305 : 0.27, wl = 0.66;
  const wheel = (x: number, y: number, ww: number, k: number) => {
    if (dm?.wheels.failed && k === 0) return;
    ctx.save(); ctx.translate(x, y);
    if (x > 0) ctx.rotate(pose.steer * 0.35);
    if (dm && whl < 0.45 && k === 0) ctx.rotate(0.35);
    ctx.fillStyle = '#121212'; ctx.fillRect(-wl / 2, -ww / 2, wl, ww);
    ctx.fillStyle = '#2b2e35'; ctx.fillRect(-wl / 2 + 0.08, -0.03, wl - 0.16, 0.06);
    ctx.restore();
  };
  const rx = -L / 2 + 0.78, fxw = L / 2 - 1.0;
  wheel(fxw, -(W / 2 - frontW / 2), frontW, 0); wheel(fxw, W / 2 - frontW / 2, frontW, 1);
  wheel(rx, -(W / 2 - rearW / 2), rearW, 2); wheel(rx, W / 2 - rearW / 2, rearW, 3);
  // braços de suspensão
  ctx.strokeStyle = '#3a3d44'; ctx.lineWidth = 0.05;
  ctx.beginPath();
  for (const sy of [-1, 1]) { ctx.moveTo(fxw, sy * (W / 2 - frontW)); ctx.lineTo(fxw + 0.25, sy * 0.2); ctx.moveTo(fxw, sy * (W / 2 - frontW)); ctx.lineTo(fxw - 0.3, sy * 0.25); ctx.moveTo(rx, sy * (W / 2 - rearW)); ctx.lineTo(rx + 0.35, sy * 0.18); }
  ctx.stroke();
  // asa traseira: plano principal na segunda cor, endplates escuros (como no desenho lateral)
  const rw = dm ? frac(dm, 'rearWing') : 1;
  if (rw > 0.15 && !dm?.rearWing.failed) {
    const span = sh.rearWing * (rw < 0.65 ? 0.75 : 1);
    ctx.save(); ctx.translate(-L / 2 + 0.22, 0); if (rw < 0.45) ctx.rotate(0.25);
    ctx.fillStyle = liv.accent; ctx.fillRect(-0.21, -span / 2, 0.42, span);
    ctx.fillStyle = DARK; ctx.fillRect(-0.24, -span / 2 - 0.05, 0.48, 0.07); ctx.fillRect(-0.24, span / 2 - 0.02, 0.48, 0.07);
    ctx.restore();
  }
  if (sh.tWing) { ctx.fillStyle = DARK; ctx.fillRect(-L / 2 + 0.85, -0.3, 0.08, 0.6); }
  // carroceria: cor principal + faixas da pintura original
  const bo = dm ? frac(dm, 'bodywork') : 1;
  ctx.save();
  bodyPath(ctx, L, W, sh, bo < 0.5 ? 0.6 : 1);
  ctx.fillStyle = liv.base;
  ctx.fill();
  ctx.clip();
  const tip = L / 2 - 0.12, tail = -L / 2 + 0.55;
  if (liv.bands && liv.bands.length) {
    const n = liv.bands.length, step = (tip - tail) / n;
    liv.bands.forEach((band, k) => {
      if (!usableBand(band, liv.base)) return;
      ctx.fillStyle = band;
      ctx.fillRect(tip - (k + 1) * step - 0.01, -W, step + 0.02, W * 2);
    });
  } else {
    // sem sprite: a faixa da segunda cor do desenho lateral, do cockpit à traseira e no bico
    ctx.fillStyle = liv.accent;
    ctx.fillRect(tail, -0.09, -0.6 - tail, 0.18);
    ctx.fillRect(L / 2 - 1.5, -0.05, 0.9, 0.1);
  }
  // sombreado lateral para dar volume
  const g = ctx.createLinearGradient(0, -W / 2, 0, W / 2);
  g.addColorStop(0, 'rgba(0,0,0,.28)'); g.addColorStop(0.35, 'rgba(255,255,255,.06)'); g.addColorStop(0.65, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.28)');
  ctx.fillStyle = g; ctx.fillRect(-L / 2, -W / 2, L, W);
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 0.04;
  bodyPath(ctx, L, W, sh, bo < 0.5 ? 0.6 : 1); ctx.stroke();
  if (sh.nose === 'degrau') { ctx.beginPath(); ctx.moveTo(L / 2 - 1.45, -0.21); ctx.lineTo(L / 2 - 1.45, 0.21); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 0.05; ctx.stroke(); }
  if (dm && bo < 0.75) { ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.moveTo(0.1, -0.5); ctx.lineTo(-0.9, -0.2); ctx.moveTo(-0.3, 0.5); ctx.lineTo(-1.1, 0.25); ctx.stroke(); }
  // entradas de ar dos sidepods e defletores (bargeboards) da era dos carros largos
  const pod = W * (sh.wide ? 0.43 : 0.4);
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(0.12, -pod + 0.04, 0.12, 0.22); ctx.fillRect(0.12, pod - 0.26, 0.12, 0.22);
  if (sh.bargeboards) { ctx.strokeStyle = DARK; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(1.05, -pod); ctx.lineTo(0.55, -pod - 0.02); ctx.moveTo(1.05, pod); ctx.lineTo(0.55, pod + 0.02); ctx.stroke(); }
  // barbatana sobre a cobertura do motor (2010, 2017) e entrada de ar acima do piloto
  if (sh.fin) { ctx.strokeStyle = liv.accent; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.moveTo(-0.55, 0); ctx.lineTo(-L / 2 + 0.7, 0); ctx.stroke(); }
  ctx.fillStyle = '#0b0d12'; ctx.fillRect(-0.62, -0.08, 0.16, 0.16);
  // cockpit, capacete (segunda cor, como no desenho lateral) e Halo
  ctx.fillStyle = '#0b0b0b';
  ctx.beginPath(); ctx.ellipse(-0.1, 0, 0.55, 0.26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = liv.accent;
  ctx.beginPath(); ctx.arc(-0.15, 0, 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 0.03; ctx.stroke();
  if (sh.halo) { ctx.strokeStyle = '#1c1c1c'; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.ellipse(0, 0, 0.5, 0.3, 0, 0, Math.PI * 2); ctx.moveTo(0.5, 0); ctx.lineTo(0.95, 0); ctx.stroke(); }
  // asa dianteira: elementos escuros, endplates na segunda cor; perde as pontas, entorta e some com o dano
  const fwi = dm ? frac(dm, 'frontWing') : 1;
  if (fwi > 0.15 && !dm?.frontWing.failed) {
    const half = sh.frontWing / 2, left = fwi < 0.65 ? 0.45 : 1;
    ctx.save(); ctx.translate(L / 2 - 0.2, 0); if (fwi < 0.45) ctx.rotate(-0.18);
    const y0 = -half * left, span = half + half * left;
    ctx.fillStyle = DARK;
    if (sh.simpleFrontWing) ctx.fillRect(-0.2, y0, 0.4, span);
    else { ctx.fillRect(-0.05, y0, 0.25, span); ctx.fillRect(-0.24, y0 + 0.12, 0.14, span - 0.24); }
    ctx.fillStyle = liv.accent;
    if (left === 1) ctx.fillRect(-0.24, -half, 0.46, 0.07);
    ctx.fillRect(-0.24, half - 0.07, 0.46, 0.07);
    ctx.restore();
  }
  ctx.restore();
}

/** O carro do jogador: o desenho da era/equipe com danos, fumaça e faíscas. */
export function drawCar(ctx: CanvasRenderingContext2D, S: ArcadeSession, liv: Livery, t: number) {
  const car = S.car, sp = S.spec, dm: DamageState = S.damage;
  const L = sp.length;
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
  ctx.restore();
  drawCarShape(ctx, { x: car.x, y: car.y, h: car.h, steer: car.steer, L, W: sp.width }, liv, dm);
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
