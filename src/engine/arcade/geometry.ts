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
