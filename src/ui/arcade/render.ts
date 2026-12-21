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
