// Placas de distância (150, 100 e 50 m) antes das curvas de frenagem. As curvas saem da geometria do
// circuito: um perfil de velocidade genérico (aderência lateral e frenagem de um F1 médio, sem depender
// do carro escolhido) mostra onde é preciso frear; a referência da curva é o fim da frenagem (entrada
// da curva). Cada placa fica exatamente à distância indicada dessa referência, medida pelo traçado.
// Quando não há reta suficiente ou espaço livre ao lado da pista, a placa é omitida (nunca deslocada
// para uma distância que não é a dela).
import { type Circuit, idx, inPitRange, pitTaper, pointAt, headingAt, wrapS } from './circuit';

const G = 9.81;
/** Aderência lateral efetiva (em g) e desaceleração média de frenagem de referência. */
const LAT_G = 2.9;
const BRAKE = 4.0 * G;
const ACCEL = 1.2 * G;
const VMAX = 90;
/** Só recebe placas a curva que exige frenagem forte. */
const MIN_DROP = 15; // m/s (54 km/h)
const MAX_EXIT = 70; // m/s (252 km/h)

export const BOARD_DISTANCES = [150, 100, 50] as const;
export type BoardDistance = (typeof BOARD_DISTANCES)[number];

/** Tamanho das placas (m): largura (atravessada à pista) e profundidade. */
export const BOARD_W = 2.2;
export const BOARD_D = 1.3;

export interface BrakingCorner {
  /** Fim da frenagem / entrada da curva (m). */
  ref: number;
  /** Início da frenagem (m). */
  brakeStart: number;
  vIn: number;
  vOut: number;
  /** Lado de dentro da curva (+1 = lado da normal). */
  inside: 1 | -1;
}

export interface BrakeBoard {
  s: number;
  d: number;
  x: number;
  y: number;
  /** Direção da pista no ponto (rad). */
  h: number;
  dist: BoardDistance;
  /** Referência da curva a que a placa pertence (m). */
  ref: number;
  /** Atrás da barreira (circuitos de rua sem área de escape). */
  onBarrier: boolean;
}

/** Perfil de velocidade genérico do circuito (m/s), com aceleração e frenagem limitadas. */
export function referenceProfile(c: Circuit): Float64Array {
  const n = c.n, v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.abs(c.curv[i]);
    v[i] = k < 1e-6 ? VMAX : Math.min(VMAX, Math.sqrt((LAT_G * G) / k));
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 1; k <= n; k++) { const i = idx(c, k), j = idx(c, k - 1); v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * ACCEL * c.ds)); }
    for (let k = n - 1; k >= 0; k--) { const i = k, j = idx(c, k + 1); v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * BRAKE * c.ds)); }
  }
  return v;
}

/** Curvas que exigem frenagem forte, em ordem ao longo da volta. */
export function brakingCorners(c: Circuit): BrakingCorner[] {
  const v = referenceProfile(c), n = c.n;
  const out: BrakingCorner[] = [];
  const falling = (i: number) => v[idx(c, i + 1)] < v[i] - 1e-6;
  // começa num ponto que não está freando, para não cortar uma frenagem ao meio
  let start = 0;
  while (falling(start) && start < n) start++;
  for (let k = 0; k < n; k++) {
    const i = idx(c, start + k);
    if (!falling(i) || falling(idx(c, i - 1))) continue;
    let j = i, steps = 0;
    while (falling(j) && steps < n) { j = idx(c, j + 1); steps++; }
    const vIn = v[i], vOut = v[j];
    if (vIn - vOut < MIN_DROP || vOut > MAX_EXIT) continue;
    let sum = 0;
    for (let q = 0; q < Math.round(40 / c.ds); q++) sum += c.curv[idx(c, j + q)];
    out.push({ ref: j * c.ds, brakeStart: i * c.ds, vIn, vOut, inside: sum >= 0 ? 1 : -1 });
  }
  return out.sort((a, b) => a.ref - b.ref);
}

/** Distância do ponto ao trecho de pista mais próximo, ignorando a vizinhança de `s` (outros trechos do traçado). */
function clearOfOtherTrack(c: Circuit, s: number, x: number, y: number, need: number) {
  const skip = 90;
  for (let i = 0; i < c.n; i++) {
    const gap = Math.abs(wrapS(c, i * c.ds - s + c.length / 2) - c.length / 2);
    if (gap < skip) continue;
    if (Math.hypot(c.x[i] - x, c.y[i] - y) < c.hw + need) return false;
  }
  return true;
}

function placeBoard(c: Circuit, s: number, prefer: 1 | -1): { d: number; onBarrier: boolean } | null {
  const i = idx(c, Math.round(wrapS(c, s) / c.ds));
  for (const side of [prefer, -prefer as 1 | -1]) {
    // pit lane, muro dos boxes e rampas ocupam esse lado
    if (side === c.pit.side && (inPitRange(c, s) || pitTaper(c, s) > 0)) continue;
    // a área de escape varia de amostra para amostra: vale a mais estreita (e a zebra mais larga) sob a placa
    let kerb = 0, edge = Infinity, edgeMax = 0;
    const span = Math.ceil(BOARD_D / c.ds) + 2;
    for (let k = -span; k <= span; k++) {
      const q = idx(c, i + k);
      const e = side > 0 ? c.edgePos[q] : c.edgeNeg[q];
      kerb = Math.max(kerb, side > 0 ? c.kerbPos[q] : c.kerbNeg[q]);
      edge = Math.min(edge, e);
      edgeMax = Math.max(edgeMax, e);
    }
    const inner = c.hw + kerb + 1.0 + BOARD_W / 2;
    const outer = edge - 0.6 - BOARD_W / 2;
    let d: number, onBarrier = false;
    if (inner <= outer) d = inner;
    else { d = edgeMax + 0.8 + BOARD_W / 2; onBarrier = true; } // sem área de escape: placa presa atrás da barreira
    const p = pointAt(c, s, side * d);
    if (!clearOfOtherTrack(c, s, p.x, p.y, BOARD_W + 1.5)) continue;
    return { d: side * d, onBarrier };
  }
  return null;
}

const cache = new WeakMap<Circuit, BrakeBoard[]>();

/** Placas de 150/100/50 m de todas as curvas de frenagem do circuito (calculadas uma vez por circuito). */
export function brakeBoards(c: Circuit): BrakeBoard[] {
  const hit = cache.get(c);
  if (hit) return hit;
  const corners = brakingCorners(c);
  const prof = referenceProfile(c);
  const boards: BrakeBoard[] = [];
  corners.forEach((cn, k) => {
    const prev = corners[(k - 1 + corners.length) % corners.length];
    // espaço de reta desde a curva anterior (sua referência + 30 m de saída)
    const room = corners.length > 1 ? wrapS(c, cn.ref - prev.ref) - 30 : c.length;
    for (const dist of BOARD_DISTANCES) {
      if (dist > room) continue;
      const s = wrapS(c, cn.ref - dist);
      // a placa só serve se ali ainda se chega mais rápido do que a curva (senão é saída da curva anterior)
      if (prof[idx(c, Math.round(s / c.ds))] < cn.vOut + 3) continue;
      const spot = placeBoard(c, s, (-cn.inside) as 1 | -1);
      if (!spot) continue;
      const p = pointAt(c, s, spot.d);
      if (boards.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < BOARD_W + 1)) continue;
      boards.push({ s, d: spot.d, x: p.x, y: p.y, h: headingAt(c, s), dist, ref: cn.ref, onBarrier: spot.onBarrier });
    }
  });
  cache.set(c, boards);
  return boards;
}
