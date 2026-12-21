import { useEffect, useRef } from 'react';
import type { Controls } from '../../engine/arcade';

// Teclado: W acelera, S freia, A/D viram, E sobe marcha, Q reduz, ESC pausa.
// Extras: P pede box, F segura o DRS, R segura o KERS (ou desliga o ERS), setas como alternativa.

// ESC (pausa) é tratado pela tela de pilotagem, junto com os diálogos.
export type KeyAction = 'pit' | 'shiftUp' | 'shiftDown' | 'restartLap' | 'camera';

const HOLD: Record<string, keyof Held> = {
  KeyW: 'throttle', ArrowUp: 'throttle',
  KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyF: 'drs', KeyR: 'boost',
};
const PRESS: Record<string, KeyAction> = {
  KeyP: 'pit', KeyE: 'shiftUp', KeyQ: 'shiftDown', Backspace: 'restartLap', KeyC: 'camera',
};

interface Held { throttle: boolean; brake: boolean; left: boolean; right: boolean; drs: boolean; boost: boolean }

export interface InputRef {
  held: Held;
  /** Toques na tela (controles móveis) somam aos do teclado. */
  touch: Partial<Held>;
  queue: KeyAction[];
}

export function readControls(r: InputRef, ersAuto: boolean): Controls {
  const h = { ...r.held };
  for (const k of Object.keys(r.touch) as (keyof Held)[]) h[k] = h[k] || !!r.touch[k];
  const shiftUp = r.queue.includes('shiftUp'), shiftDown = r.queue.includes('shiftDown');
  return {
    throttle: h.throttle ? 1 : 0, brake: h.brake ? 1 : 0, steer: (h.right ? 1 : 0) - (h.left ? 1 : 0),
    shiftUp, shiftDown, drs: h.drs,
    // KERS: segurar R ativa. ERS: automático; segurar R poupa a bateria.
    boost: ersAuto ? !h.boost : h.boost,
  };
}
