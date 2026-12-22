// Câmera da pilotagem: o carro mantém um tamanho quase constante na tela (o afastamento com a
// velocidade é limitado a poucos por cento), o enquadramento olha para a pista à frente seguindo o
// traçado (mostra a próxima curva, não só a direção do bico) e todas as mudanças são suavizadas.
import { type ArcadeSession, headingAt, pointAt, wrapAngle } from '../../engine/arcade';

export type CameraMode = 'chase' | 'north';

export interface Cam {
  /** Ponto do mundo que fica no `ax, ay` da tela. */
  x: number;
  y: number;
  rot: number;
  /** Pixels por metro. */
  scale: number;
  ax: number;
  ay: number;
}

/** Estado suavizado da câmera (entre quadros). */
export interface CamState {
  offX: number;
  offY: number;
  rot: number;
  scale: number;
  ready: boolean;
}

export const CAMERA = {
  /** Pixels por metro de referência = média geométrica da tela ÷ este valor. */
  span: 88,
  /** Afastamento máximo com a velocidade (fração do zoom parado). */
  maxZoomOut: 0.14,
  /** Velocidade (m/s) em que o afastamento máximo é atingido. */
  zoomOutAt: 85,
  /** Olhar à frente: metros por m/s, mínimo e máximo. */
  aheadPerMs: 0.42,
  aheadMin: 4,
  aheadMax: 34,
  /** Limite do olhar à frente em fração da altura da tela (o carro nunca sai do terço de baixo). */
  aheadScreen: 0.17,
  /** Constantes de tempo (s) da suavização. */
  tauOffset: 0.45,
  tauScale: 0.9,
  tauRot: 0.2,
  /** Variação máxima do zoom por segundo (fração). */
  maxScaleRate: 0.18,
  /** Onde fica o ponto de mira na tela (atrás do carro: o carro fica mais embaixo para mostrar a pista). */
  anchorChase: 0.56,
  anchorNorth: 0.5,
} as const;

export const newCamState = (): CamState => ({ offX: 0, offY: 0, rot: 0, scale: 0, ready: false });

/** Zoom parado (px/m) para uma tela w×h com o ajuste do jogador; em telas pequenas (celular) não
 * deixa o carro ficar minúsculo. */
export const baseScale = (w: number, h: number, zoom: number) => Math.max(Math.sqrt(w * h) / CAMERA.span, Math.min(w, h) / 55) * zoom;

/** Zoom desejado para a velocidade: afasta no máximo `maxZoomOut`. */
export function targetScale(speed: number, w: number, h: number, zoom: number) {
  const out = CAMERA.maxZoomOut * Math.min(1, Math.max(0, speed) / CAMERA.zoomOutAt);
  return baseScale(w, h, zoom) * (1 - out);
}

/** Para onde olhar: um ponto do traçado à frente (ou o bico, se o carro estiver de lado ou ao contrário). */
export function lookAhead(S: ArcadeSession, scale: number, h: number) {
  const car = S.car, c = S.circuit;
  const speed = Math.hypot(car.u, car.v);
  const maxM = (h * CAMERA.aheadScreen) / Math.max(1e-3, scale);
  const ahead = Math.min(maxM, Math.max(CAMERA.aheadMin, Math.min(CAMERA.aheadMax, speed * CAMERA.aheadPerMs)));
  const align = Math.cos(wrapAngle(car.h - headingAt(c, car.s)));
  if (align > 0.5 && car.u > 0) {
    const p = pointAt(c, car.s + ahead, car.d * 0.6);
    const dx = p.x - car.x, dy = p.y - car.y, l = Math.hypot(dx, dy) || 1;
    // mantém o comprimento pedido (em curva a corda é mais curta que o arco)
    return { x: (dx / l) * ahead, y: (dy / l) * ahead };
  }
  return { x: Math.cos(car.h) * ahead * 0.5, y: Math.sin(car.h) * ahead * 0.5 };
}

const ease = (dt: number, tau: number) => 1 - Math.exp(-Math.max(0, dt) / tau);

/** Avança a câmera um quadro (dt em segundos) e devolve o enquadramento a desenhar. */
export function updateCamera(st: CamState, S: ArcadeSession, mode: CameraMode, zoom: number, w: number, h: number, dt: number): Cam {
  const car = S.car;
  const speed = Math.hypot(car.u, car.v);
  const wantScale = targetScale(speed, w, h, zoom);
  const wantRot = mode === 'chase' ? -car.h - Math.PI / 2 : 0;
  if (!st.ready) {
    st.scale = wantScale; st.rot = wantRot;
    const a = lookAhead(S, wantScale, h);
    st.offX = a.x; st.offY = a.y; st.ready = true;
  } else {
    const k = ease(dt, CAMERA.tauScale);
    let next = st.scale + (wantScale - st.scale) * k;
    const lim = st.scale * CAMERA.maxScaleRate * Math.max(0, dt);
    next = Math.max(st.scale - lim, Math.min(st.scale + lim, next));
    st.scale = next;
    st.rot += wrapAngle(wantRot - st.rot) * ease(dt, CAMERA.tauRot);
    st.rot = wrapAngle(st.rot);
    const a = lookAhead(S, st.scale, h);
    const ko = ease(dt, CAMERA.tauOffset);
    st.offX += (a.x - st.offX) * ko;
    st.offY += (a.y - st.offY) * ko;
  }
  const ay = h * (mode === 'chase' ? CAMERA.anchorChase : CAMERA.anchorNorth);
  return { x: car.x + st.offX, y: car.y + st.offY, rot: st.rot, scale: st.scale, ax: w / 2, ay };
}

/** Posição do carro na tela (px) para um enquadramento. */
export function carOnScreen(cam: Cam, x: number, y: number) {
  const dx = (x - cam.x) * cam.scale, dy = (y - cam.y) * cam.scale;
  const c = Math.cos(cam.rot), s = Math.sin(cam.rot);
  return { x: cam.ax + dx * c - dy * s, y: cam.ay + dx * s + dy * c };
}
