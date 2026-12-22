// Distribuição do HUD pela tela: retângulos de cada região calculados a partir do tamanho da tela,
// deixando livres o carro e o corredor da pista à frente dele. Em telas pequenas (celular) as laterais
// ficam mais estreitas, o topo ocupa a largura toda e o centro inferior sobe acima dos botões de toque.
import type { HudZone } from '../../engine/arcade';
import { CAMERA, baseScale } from './camera';

export interface Rect { x: number; y: number; w: number; h: number }
export interface ZoneBox extends Rect { dir: 'row' | 'col'; align: 'start' | 'center' | 'end' }
export interface HudLayout {
  compact: boolean;
  touch: boolean;
  zones: Record<HudZone, ZoneBox>;
  /** Onde o carro pode aparecer (câmera atrás do carro). */
  car: Rect;
  /** Pista logo à frente do carro: nada do HUD pode cobrir. */
  corridor: Rect;
}

/** Altura da barra superior (piloto, equipe, pausa, box). */
export const HEADER = 48;
/** Altura reservada aos botões de toque (só em telas estreitas, como no CSS `sm:hidden`). */
export const TOUCH_BAR = 88;
const PAD = 8;

export const isTouchLayout = (w: number) => w < 640;
