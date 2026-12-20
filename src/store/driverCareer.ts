import { create } from 'zustand';
import type { DriverCareer } from '../engine/driverCareer';
import { dcStore } from '../engine/driverCareer/saves';
import { useGame } from './game';
import { kvDel, kvGet, kvSet } from './persist';

// Estado do Driver Career: independente do store do Team Management (outro save, outra tela).

export type DCScreen =
  | 'hub' | 'new' | 'dashboard' | 'driver' | 'team' | 'calendar' | 'race' | 'standings' | 'stats' | 'history' | 'evolution' | 'offers' | 'settings';

export const driverSaves = dcStore({ get: kvGet, set: kvSet, del: kvDel });

interface DCState {
  /** O modo Driver Career está aberto (menu de saves ou uma carreira). */
  open: boolean;
  dc: DriverCareer | null;
  rev: number;
  screen: DCScreen;
  saving: boolean;
  enter: () => void;
  exit: () => void;
  setScreen: (s: DCScreen) => void;
  start: (dc: DriverCareer) => void;
  mutate: <T>(fn: (dc: DriverCareer) => T) => T | undefined;
  saveNow: () => Promise<void>;
  quit: () => Promise<void>;
}

let timer: ReturnType<typeof setTimeout> | null = null;

export const useDC = create<DCState>((setState, getState) => ({
  open: false,
  dc: null,
  rev: 0,
  screen: 'hub',
  saving: false,
  enter: () => setState({ open: true, dc: null, screen: 'hub' }),
  exit: () => { void getState().saveNow(); setState({ open: false, dc: null, screen: 'hub' }); },
  setScreen: (screen) => { setState({ screen }); window.scrollTo?.(0, 0); },
  start: (dc) => {
    setState({ dc, rev: getState().rev + 1, screen: dc.phase === 'setup' ? 'new' : dc.phase === 'season' ? 'dashboard' : 'offers' });
  },
  mutate: (fn) => {
    const dc = getState().dc;
    if (!dc) return undefined;
    const r = fn(dc);
    dc.updatedAt = Date.now();
    setState({ rev: getState().rev + 1 });
    if (dc.phase !== 'setup') {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void getState().saveNow().catch((e: Error) => useGame.getState().toast(e.message, 'err')), 400);
    }
    return r;
  },
  saveNow: async () => {
    const dc = getState().dc;
    if (!dc || dc.phase === 'setup') return;
    setState({ saving: true });
    try { await driverSaves.save(dc); } finally { setState({ saving: false }); }
  },
  quit: async () => {
    await getState().saveNow();
    setState({ dc: null, screen: 'hub' });
  },
}));

if (typeof window !== 'undefined') {
  const flush = () => { const dc = useDC.getState().dc; if (dc && dc.phase !== 'setup') void driverSaves.save(dc).catch(() => undefined); };
  window.addEventListener('pagehide', flush);
}
