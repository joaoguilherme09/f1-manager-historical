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
