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

export function hudLayout(w: number, h: number, zoom = 1): HudLayout {
  const touch = isTouchLayout(w);
  const compact = w < 760 || h < 560;
  const side = compact ? Math.min(158, Math.max(128, w * 0.36)) : Math.min(250, Math.max(190, w * 0.17));
  const bottomSpace = touch ? TOUCH_BAR : PAD;
  const top0 = HEADER + 4;
  // topo: entre as laterais (telas largas) ou na largura toda (telas pequenas)
  const topH = compact ? 56 : 74;
  const topX = compact ? PAD : side + 2 * PAD;
  const top: ZoneBox = { x: topX, y: top0, w: w - 2 * topX, h: topH, dir: 'row', align: 'center' };
  const sideTop = compact ? top.y + top.h + 6 : top0;
  const alertsH = compact ? 64 : 120;
  const alerts: ZoneBox = { x: w - side - PAD, y: sideTop, w: side, h: alertsH, dir: 'col', align: 'end' };
  const radioH = compact ? 64 : 112;
  const radio: ZoneBox = { x: PAD, y: sideTop, w: compact ? side : Math.min(320, side + 70), h: radioH, dir: 'col', align: 'start' };
  // carro: entre o ponto de mira e o máximo do olhar à frente, mais meio carro (5,6 m) de margem
  const scale = baseScale(w, h, zoom);
  const carHalf = (5.6 / 2) * scale;
  const yMin = h * CAMERA.anchorChase - carHalf;
  const yMax = h * (CAMERA.anchorChase + CAMERA.aheadScreen) + carHalf;

  // centro inferior: velocidade e marcha em destaque (no celular, na largura toda, acima dos botões)
  const bottomH = compact ? 62 : 100;
  const bottomW = compact ? w - 2 * PAD : Math.min(640, w - 2 * (side + 2 * PAD));
  const bottom: ZoneBox = { x: (w - bottomW) / 2, y: h - bottomSpace - bottomH, w: bottomW, h: bottomH, dir: 'row', align: 'center' };
  // laterais: até o centro inferior; no celular em pé, só até a altura do carro (a pista dos lados fica livre)
  const sideEnd = compact ? (h > w ? Math.min(bottom.y, yMin) - 6 : bottom.y - 6) : h - bottomSpace;
  const left: ZoneBox = { x: PAD, y: radio.y + radio.h + 6, w: side, h: 0, dir: 'col', align: 'start' };
  left.h = Math.max(0, sideEnd - left.y);
  const right: ZoneBox = { x: w - side - PAD, y: alerts.y + alerts.h + 6, w: side, h: 0, dir: 'col', align: 'end' };
  right.h = Math.max(0, sideEnd - right.y);
  // radio largo não pode invadir o topo nas telas médias
  if (!compact && radio.x + radio.w > top.x - 4) radio.w = top.x - 4 - radio.x;

  const car: Rect = { x: w / 2 - carHalf, y: yMin, w: carHalf * 2, h: yMax - yMin };
  const corridorTop = h * 0.3;
  const corridor: Rect = { x: w / 2 - 24, y: corridorTop, w: 48, h: Math.max(0, yMin - corridorTop) };
  return { compact, touch, zones: { top, alerts, radio, left, right, bottom }, car, corridor };
}

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
