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
