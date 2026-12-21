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

/** Lê o teclado enquanto `active`; ações de toque único vão para a fila (consumida pelo laço do jogo). */
export function useKeyboard(active: boolean) {
  const ref = useRef<InputRef>({ held: { throttle: false, brake: false, left: false, right: false, drs: false, boost: false }, touch: {}, queue: [] });
  useEffect(() => {
    if (!active) return;
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const h = HOLD[e.code];
      if (h) { ref.current.held[h] = true; e.preventDefault(); }
      const p = PRESS[e.code];
      if (p && !e.repeat) { ref.current.queue.push(p); e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => { const h = HOLD[e.code]; if (h) ref.current.held[h] = false; };
    const blur = () => { const r = ref.current.held; (Object.keys(r) as (keyof Held)[]).forEach((k) => (r[k] = false)); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [active]);
  return ref;
}

export const KEY_HELP: [string, string][] = [
  ['W / ↑', 'Acelerar'], ['S / ↓', 'Frear (parado: ré)'], ['A / ←', 'Virar à esquerda'], ['D / →', 'Virar à direita'],
  ['E', 'Subir marcha (manual)'], ['Q', 'Reduzir marcha (manual)'], ['ESC', 'Pausar'], ['P', 'Pedir box'],
  ['F (segurar)', 'DRS, onde o regulamento permite'], ['R (segurar)', 'KERS (2011–2013) · poupar ERS (2014+)'],
  ['C', 'Alternar câmera'], ['Backspace', 'Reiniciar a volta (com confirmação)'],
];
