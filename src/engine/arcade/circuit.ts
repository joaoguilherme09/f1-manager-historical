// Circuito navegável da pilotagem arcade, construído a partir dos traçados reais já
// existentes no jogo (src/data/trackLayouts.ts) e das características de src/data/tracks.ts.
// Nada é inventado no traçado: a linha central é a do TrackMap, suavizada e levada à escala
// do comprimento oficial (TrackDef.lengthKm). Larguras, zebras, áreas de escape, barreiras
// e boxes são uma camada de navegação/colisão gerada sobre ela.
import { TRACK_LAYOUTS } from '../../data/trackLayouts';
import { getTrack } from '../../data/tracks';
import { catmullClosed, closedLength, resampleClosed, signedArea, smoothClosed } from './geometry';

export type Surface = 'asphalt' | 'kerb' | 'grass' | 'gravel' | 'runoff' | 'barrier' | 'pit' | 'pitwall';

/** Circuitos de rua cercados por muros (área de escape mínima). */
const WALLED = new Set(['monaco', 'marina_bay', 'valencia', 'baku', 'jeddah']);
/** Circuitos semipermanentes: muros mais próximos, mas com caixas de brita. */
const SEMI = new Set(['albert_park', 'montreal', 'sochi']);
/** Limite de velocidade nos boxes (km/h). Os circuitos mais apertados usam 60 km/h. */
const PIT_LIMIT_60 = new Set(['monaco', 'marina_bay']);

export interface PitLane {
  /** Lado da pista em que fica o pit lane (+1 / −1, no sentido da normal). */
  side: 1 | -1;
  /** Posição (m) onde a entrada se separa da pista e onde a saída volta a ela. */
  entry: number;
  exit: number;
  /** Comprimento total, da entrada à saída (no sentido da corrida). */
  length: number;
  /** Trecho com limitador obrigatório (linhas de controle de velocidade). */
  limitStart: number;
  limitEnd: number;
  limitKmh: number;
  /** Comprimento das rampas de entrada e saída (sem muro). */
  ramp: number;
  /** Distância lateral do centro do pit lane até a linha central da pista. */
  laneOffset: number;
  laneWidth: number;
  /** Posição dos boxes (m), na ordem das equipes. */
  boxes: number[];
  /** Linha de liberação: depois dela o piloto reassume o controle. */
  release: number;
}

export interface DrsZone { start: number; end: number }

export interface Circuit {
  id: string;
  name: string;
  /** Comprimento real (m) e passo entre amostras. */
  length: number;
  ds: number;
  n: number;
  x: Float64Array;
  y: Float64Array;
  tx: Float64Array;
  ty: Float64Array;
  /** Normal (−ty, tx). d > 0 é o lado da normal. */
  nx: Float64Array;
  ny: Float64Array;
  /** Curvatura assinada suavizada (1/m); positiva = curva para o lado da normal. */
  curv: Float64Array;
  /** Meia largura da pista (até a linha branca). */
  hw: number;
  /** Largura das zebras em cada lado (0 = sem zebra). */
  kerbPos: Float32Array;
  kerbNeg: Float32Array;
  /** Distância da linha central até a barreira em cada lado. */
  edgePos: Float32Array;
  edgeNeg: Float32Array;
  /** 1 = área de escape em brita; 0 = grama (ou asfalto, nos circuitos de rua). */
  gravelPos: Uint8Array;
  gravelNeg: Uint8Array;
  /** Tipo da área de escape comum. */
  runoff: 'grass' | 'runoff';
  street: boolean;
  /** Fim dos setores 1 e 2 (m). A linha de chegada é s = 0. */
  sectors: [number, number];
  pit: PitLane;
  drs: DrsZone[];
  clockwise: boolean;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

const cache = new Map<string, Circuit>();

/** Circuitos que podem ser pilotados (os que têm traçado real cadastrado). */
export const drivableTracks = () => Object.keys(TRACK_LAYOUTS).filter((id) => !!getTrack(id));
export const isDrivable = (trackId: string) => trackId in TRACK_LAYOUTS && !!getTrack(trackId);

/** Índice de amostra (com volta) e posição contínua. */
export const idx = (c: Circuit, i: number) => ((i % c.n) + c.n) % c.n;
export const sampleAt = (c: Circuit, s: number) => idx(c, Math.floor(wrapS(c, s) / c.ds));
export function wrapS(c: Circuit, s: number) {
  const r = s % c.length;
  return r < 0 ? r + c.length : r;
}

/** Ponto do mundo a `s` metros da largada e `d` metros para o lado da normal. */
export function pointAt(c: Circuit, s: number, d = 0) {
  const ss = wrapS(c, s);
  const i = Math.floor(ss / c.ds) % c.n, j = (i + 1) % c.n;
  const f = ss / c.ds - Math.floor(ss / c.ds);
  const x = c.x[i] + (c.x[j] - c.x[i]) * f, y = c.y[i] + (c.y[j] - c.y[i]) * f;
  const nx = c.nx[i] + (c.nx[j] - c.nx[i]) * f, ny = c.ny[i] + (c.ny[j] - c.ny[i]) * f;
  const nl = Math.hypot(nx, ny) || 1;
  return { x: x + (nx / nl) * d, y: y + (ny / nl) * d };
}

/** Direção da pista (ângulo) em `s`. */
export function headingAt(c: Circuit, s: number) {
  const i = sampleAt(c, s);
  return Math.atan2(c.ty[i], c.tx[i]);
}

/** Curvatura máxima (em módulo) num trecho à frente — usada para zebras, brita e velocidade-alvo. */
export function maxCurvAhead(c: Circuit, i: number, ahead: number, behind = 0) {
  let m = 0;
  for (let k = -behind; k <= ahead; k++) m = Math.max(m, Math.abs(c.curv[idx(c, i + k)]));
  return m;
}

function buildArrays(pts: [number, number][]) {
  const n = pts.length;
  const x = new Float64Array(n), y = new Float64Array(n), tx = new Float64Array(n), ty = new Float64Array(n);
  const nx = new Float64Array(n), ny = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = pts[i][0]; y[i] = pts[i][1];
  }
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    tx[i] = dx / l; ty[i] = dy / l; nx[i] = -ty[i]; ny[i] = tx[i];
  }
  return { x, y, tx, ty, nx, ny };
}

function curvature(tx: Float64Array, ty: Float64Array, ds: number, smooth: number) {
  const n = tx.length;
  let k = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const cr = tx[i] * ty[j] - ty[i] * tx[j], dt = tx[i] * tx[j] + ty[i] * ty[j];
    // a normal é (−ty, tx): girar a tangente no sentido da normal dá produto vetorial positivo
    k[i] = Math.atan2(cr, dt) / ds;
  }
  for (let p = 0; p < smooth; p++) {
    const o = new Float64Array(n);
    for (let i = 0; i < n; i++) o[i] = (k[(i - 2 + n) % n] + 2 * k[(i - 1 + n) % n] + 3 * k[i] + 2 * k[(i + 1) % n] + k[(i + 2) % n]) / 9;
    k = o;
  }
  return k;
}

/** Espaço livre lateral até outro trecho da pista (paralelos, grampos e o cruzamento de Suzuka). */
function clearances(c: { n: number; ds: number; x: Float64Array; y: Float64Array; tx: Float64Array; ty: Float64Array; nx: Float64Array; ny: Float64Array }) {
  const pos = new Float32Array(c.n).fill(1e9), neg = new Float32Array(c.n).fill(1e9);
  const L = c.n * c.ds;
  for (let i = 0; i < c.n; i++) {
    for (let j = 0; j < c.n; j++) {
      if (i === j) continue;
      const rx = c.x[j] - c.x[i], ry = c.y[j] - c.y[i];
      const eu = Math.hypot(rx, ry);
      if (eu > 160) continue;
      const path = Math.min(Math.abs(i - j), c.n - Math.abs(i - j)) * c.ds;
      if (path < eu * 2.2 + 12 || path > L) continue; // mesmo trecho da pista
      const along = rx * c.tx[i] + ry * c.ty[i];
      if (Math.abs(along) > 14) continue;
      const lat = rx * c.nx[i] + ry * c.ny[i];
      if (lat > 0) pos[i] = Math.min(pos[i], lat); else neg[i] = Math.min(neg[i], -lat);
    }
  }
  return { pos, neg };
}

/** Trechos retos longos (candidatos a zona de DRS), do maior para o menor. */
function straights(c: { n: number; ds: number; curv: Float64Array }, minLen: number) {
  const n = c.n, flat = (i: number) => Math.abs(c.curv[(i + n) % n]) < 1 / 700;
  let start = 0;
  while (flat(start) && start < n) start++; // começa num ponto curvo para não partir uma reta ao meio
  const out: { from: number; len: number }[] = [];
  let run = -1;
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (flat(i)) { if (run < 0) run = i; }
    else if (run >= 0) {
      const len = (((i - run + n) % n) || n) * c.ds;
      if (len >= minLen) out.push({ from: run * c.ds, len });
      run = -1;
    }
  }
  return out.sort((a, b) => b.len - a.len);
}

/** Constrói (e guarda em cache) o circuito navegável de um traçado real. */
export function buildCircuit(trackId: string): Circuit {
  const hit = cache.get(trackId);
  if (hit) return hit;
  const raw = TRACK_LAYOUTS[trackId];
  const def = getTrack(trackId);
  if (!raw || !def) throw new Error(`Circuito sem traçado navegável: ${trackId}`);
  const street = WALLED.has(trackId);
  const semi = SEMI.has(trackId) || (!!def.street && !street);

  // 1) traçado real suavizado e levado à escala do comprimento oficial
  const smooth = smoothClosed(raw, 3, 0.5);
  const dense = catmullClosed(smooth, 6);
  const scaleK = (def.lengthKm * 1000) / closedLength(dense);
  const scaled = dense.map(([px, py]) => [px * scaleK, py * scaleK] as [number, number]);
  const pts = resampleClosed(scaled, 4);
  const n = pts.length;
  const length = closedLength(pts);
  const ds = length / n;
  const base = buildArrays(pts);
  const curv = curvature(base.tx, base.ty, ds, 6);
  const clockwise = signedArea(pts) > 0;

  // 2) largura, zebras e áreas de escape
  const hw = trackId === 'monaco' ? 5 : street ? 5.8 : 6.5;
  const kerbPos = new Float32Array(n), kerbNeg = new Float32Array(n);
  const edgePos = new Float32Array(n), edgeNeg = new Float32Array(n);
  const gravelPos = new Uint8Array(n), gravelNeg = new Uint8Array(n);
  const win = Math.round(28 / ds);
  const clr = clearances({ n, ds, ...base });
  for (let i = 0; i < n; i++) {
    let kmax = 0, ksum = 0;
    for (let k = -win; k <= win; k++) { const v = curv[(i + k + n) % n]; kmax = Math.max(kmax, Math.abs(v)); ksum += v; }
    const cornerSide = ksum >= 0 ? 1 : -1; // lado de dentro da curva
    const corner = kmax > 1 / 320;
    if (corner) {
      const inner = 1.3, outer = kmax > 1 / 120 ? 1.9 : 1.5;
      if (cornerSide > 0) { kerbPos[i] = inner; kerbNeg[i] = outer; } else { kerbNeg[i] = inner; kerbPos[i] = outer; }
    }
    const tight = kmax > 1 / 200;
    const runIn = street ? (tight ? 3.5 : 1.6) : semi ? (tight ? 16 : 6) : (tight ? 24 : 13);
    const runOut = street ? (tight ? 7 : 2.2) : semi ? (tight ? 22 : 8) : (tight ? 34 : 15);
    const wantPos = hw + (cornerSide > 0 ? runIn : runOut), wantNeg = hw + (cornerSide > 0 ? runOut : runIn);
    edgePos[i] = Math.max(hw + 1.2, Math.min(wantPos, clr.pos[i] / 2));
    edgeNeg[i] = Math.max(hw + 1.2, Math.min(wantNeg, clr.neg[i] / 2));
    if (!street && tight) { if (cornerSide > 0) gravelNeg[i] = 1; else gravelPos[i] = 1; }
  }

  // 3) pit lane ao longo da reta de largada, do lado com mais espaço livre
  const pitLen = trackId === 'monaco' ? 360 : 470;
  const entry = length - pitLen * 0.44, exit = pitLen * 0.56;
  const range = (f: (i: number) => void) => { for (let s = entry; s < length + exit; s += ds) f(Math.floor((s % length) / ds) % n); };
  let freePos = 0, freeNeg = 0;
  range((i) => { freePos += Math.min(clr.pos[i], 60); freeNeg += Math.min(clr.neg[i], 60); });
  const side: 1 | -1 = freePos >= freeNeg ? 1 : -1;
  const laneWidth = 7, laneOffset = hw + 2.6 + laneWidth / 2, ramp = 90;
  range((i) => {
    const e = side > 0 ? edgePos : edgeNeg, k = side > 0 ? kerbPos : kerbNeg, g = side > 0 ? gravelPos : gravelNeg;
    e[i] = Math.max(e[i], hw + 2.6 + laneWidth + 0.8); k[i] = 0; g[i] = 0;
  });
  const teams = 13, first = entry + ramp + 45, last = length + exit - ramp - 45;
  const boxes = Array.from({ length: teams }, (_, t) => (first + ((last - first) * (t + 0.5)) / teams) % length);
  const pit: PitLane = {
    side, entry, exit, length: pitLen, ramp, laneOffset, laneWidth, boxes,
    limitStart: entry + ramp * 0.6, limitEnd: (exit - ramp * 0.6 + length) % length,
    limitKmh: PIT_LIMIT_60.has(trackId) ? 60 : 80,
    release: (last + 30) % length,
  };

  // 4) DRS: as duas maiores retas (o regulamento da temporada decide se existe)
  const drs = straights({ n, ds, curv }, 520).slice(0, 2).map((st) => ({ start: (st.from + 110) % length, end: (st.from + st.len - 90) % length }));

  const xs = Array.from(base.x), ys = Array.from(base.y);
  const pad = 80;
  const circuit: Circuit = {
    id: trackId, name: def.name, length, ds, n, ...base, curv, hw,
    kerbPos, kerbNeg, edgePos, edgeNeg, gravelPos, gravelNeg,
    runoff: street ? 'runoff' : 'grass', street, sectors: [length / 3, (2 * length) / 3], pit, drs, clockwise,
    bounds: { minX: Math.min(...xs) - pad, minY: Math.min(...ys) - pad, maxX: Math.max(...xs) + pad, maxY: Math.max(...ys) + pad },
  };
  cache.set(trackId, circuit);
  return circuit;
}

export interface TrackPos {
  /** Amostra mais próxima (usada como dica na próxima consulta). */
  i: number;
  /** Distância percorrida desde a linha de chegada (0..length). */
  s: number;
  /** Deslocamento lateral assinado em relação à linha central. */
  d: number;
}

/**
 * Localiza um ponto do mundo na pista. Com `hint`, procura só nas amostras vizinhas
 * (o carro nunca pula de um trecho para outro, mesmo no cruzamento de Suzuka).
 */
export function locate(c: Circuit, x: number, y: number, hint?: number, window = 24): TrackPos {
  let best = -1, bd = Infinity;
  if (hint === undefined) {
    for (let i = 0; i < c.n; i++) { const d = (c.x[i] - x) ** 2 + (c.y[i] - y) ** 2; if (d < bd) { bd = d; best = i; } }
  } else {
    for (let k = -window; k <= window; k++) {
      const i = idx(c, hint + k);
      const d = (c.x[i] - x) ** 2 + (c.y[i] - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
  }
  // refina projetando no segmento anterior ou no seguinte
  let s = best * c.ds, lat = (x - c.x[best]) * c.nx[best] + (y - c.y[best]) * c.ny[best];
  let bestDist = Infinity;
  for (const a of [idx(c, best - 1), best]) {
    const b = idx(c, a + 1);
    const sx = c.x[b] - c.x[a], sy = c.y[b] - c.y[a], sl = sx * sx + sy * sy || 1;
    const t = Math.max(0, Math.min(1, ((x - c.x[a]) * sx + (y - c.y[a]) * sy) / sl));
    const px = c.x[a] + sx * t, py = c.y[a] + sy * t;
    const dist = (x - px) ** 2 + (y - py) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      s = wrapS(c, (a + t) * c.ds);
      const nx = c.nx[a] + (c.nx[b] - c.nx[a]) * t, ny = c.ny[a] + (c.ny[b] - c.ny[a]) * t, nl = Math.hypot(nx, ny) || 1;
      lat = ((x - px) * nx + (y - py) * ny) / nl;
    }
  }
  return { i: best, s, d: lat };
}

/** Distância (m) de `s` ao trecho do pit lane, em fração 0..1 da largura das rampas (0 fora, 1 no trecho com muro). */
export function pitTaper(c: Circuit, s: number) {
  const p = c.pit;
  const fromEntry = wrapS(c, s - p.entry);
  if (fromEntry > p.length) return 0;
  const toExit = p.length - fromEntry;
  return Math.max(0, Math.min(1, fromEntry / p.ramp, toExit / p.ramp));
}

/** O trecho `s` está dentro do pit lane (entre a entrada e a saída)? */
export const inPitRange = (c: Circuit, s: number) => wrapS(c, s - c.pit.entry) <= c.pit.length;

/** Dentro das linhas de controle de velocidade? */
export function inLimiterZone(c: Circuit, s: number) {
  const p = c.pit;
  const span = wrapS(c, p.limitEnd - p.limitStart);
  return wrapS(c, s - p.limitStart) <= span;
}

/** Superfície no ponto (s, d) — `i` é a amostra devolvida por `locate`. */
export function surfaceAt(c: Circuit, i: number, s: number, d: number): Surface {
  const side = d >= 0 ? 1 : -1, a = Math.abs(d);
  const p = c.pit;
  if (side === p.side && a > c.hw && inPitRange(c, s)) {
    const taper = pitTaper(c, s);
    const outer = c.hw + (2.6 + p.laneWidth) * taper;
    if (taper >= 1 && a > c.hw + 0.5 && a < c.hw + 2.0) return 'pitwall';
    if (a <= outer) return 'pit';
    if (taper >= 1) return 'barrier';
  }
  if (a <= c.hw - 0.3) return 'asphalt';
  const kerb = side > 0 ? c.kerbPos[i] : c.kerbNeg[i];
  if (kerb > 0 && a <= c.hw + kerb) return 'kerb';
  if (a <= c.hw) return 'asphalt';
  const edge = side > 0 ? c.edgePos[i] : c.edgeNeg[i];
  if (a >= edge) return 'barrier';
  const gravel = side > 0 ? c.gravelPos[i] : c.gravelNeg[i];
  if (gravel && a > c.hw + kerb + 2) return 'gravel';
  return c.runoff;
}

/** Posição lateral desejada no pit lane para quem segue a linha dos boxes (entrada, faixa e saída). */
export function pitPathOffset(c: Circuit, s: number, boxS?: number) {
  const p = c.pit;
  const taper = pitTaper(c, s);
  let off = c.hw * 0.45 + (p.laneOffset - c.hw * 0.45) * taper;
  if (boxS !== undefined) {
    const g = wrapS(c, s - boxS + 40);
    if (g <= 80) off += 2.2 * Math.sin((g / 80) * Math.PI); // encosta na vaga do box e volta à faixa
  }
  return p.side * off;
}
