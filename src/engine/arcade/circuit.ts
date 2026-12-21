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
