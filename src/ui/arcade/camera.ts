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
