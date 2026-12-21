// Vetores 2D e utilidades geométricas da pilotagem arcade (unidades: metros, segundos, radianos).
// O mundo usa o mesmo sistema do TrackMap/canvas: x para a direita, y para baixo.

export interface Vec { x: number; y: number }

export const vec = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y;
export const cross = (a: Vec, b: Vec) => a.x * b.y - a.y * b.x;
export const len = (a: Vec) => Math.hypot(a.x, a.y);

/** Ângulo normalizado em (−π, π]. */
export function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/** Gira um vetor (coordenadas locais do carro → mundo). */
export function rotate(a: Vec, ang: number): Vec {
  const c = Math.cos(ang), s = Math.sin(ang);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}

/** Distância percorrida num circuito fechado de comprimento `L`, sempre no sentido da corrida (0..L). */
export function forwardGap(from: number, to: number, L: number) {
  const g = (to - from) % L;
  return g < 0 ? g + L : g;
}

/** Diferença assinada mais curta entre duas posições de um circuito fechado (−L/2..L/2). */
export function signedGap(from: number, to: number, L: number) {
  const g = forwardGap(from, to, L);
  return g > L / 2 ? g - L : g;
}

/** Catmull-Rom fechado (centrípeto simplificado): reamostra um polígono fechado com `per` pontos por segmento. */
export function catmullClosed(pts: [number, number][], per: number): [number, number][] {
  const n = pts.length, out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

/** Suavização laplaciana de um polígono fechado (remove o serrilhado da extração das imagens). */
export function smoothClosed(pts: [number, number][], passes: number, k = 0.5): [number, number][] {
  let cur = pts;
  for (let p = 0; p < passes; p++) {
    const n = cur.length;
    cur = cur.map((q, i) => {
      const a = cur[(i - 1 + n) % n], b = cur[(i + 1) % n];
      return [q[0] + k * ((a[0] + b[0]) / 2 - q[0]), q[1] + k * ((a[1] + b[1]) / 2 - q[1])];
    });
  }
  return cur;
}

/** Comprimento de um polígono fechado. */
export function closedLength(pts: [number, number][]) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    L += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return L;
}

/** Reamostra um polígono fechado em passos de comprimento constante `ds` (o ponto 0 é mantido). */
export function resampleClosed(pts: [number, number][], ds: number): [number, number][] {
  const L = closedLength(pts);
  const n = Math.max(8, Math.round(L / ds));
  const step = L / n;
  const out: [number, number][] = [];
  let seg = 0, segStart = 0;
  const segLen = (i: number) => { const a = pts[i], b = pts[(i + 1) % pts.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
  let curLen = segLen(0);
  for (let k = 0; k < n; k++) {
    const target = k * step;
    while (segStart + curLen < target && seg < pts.length - 1) { segStart += curLen; seg++; curLen = segLen(seg); }
    const a = pts[seg], b = pts[(seg + 1) % pts.length];
    const t = curLen > 0 ? (target - segStart) / curLen : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/** Área assinada (positiva = sentido horário na tela, com y para baixo). */
export function signedArea(pts: [number, number][]) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}
