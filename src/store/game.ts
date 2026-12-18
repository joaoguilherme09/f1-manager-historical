import { create } from 'zustand';
import { registerCustomDrivers } from '../data/drivers';
import { SAVE_VERSION, createCareer, type NewCareerOpts } from '../engine/career';
import type { Career } from '../engine/types';
import { cloneCareer, renameCareer } from '../engine/saves';
import { ensureEngineContracts } from '../engine/engines';
import { ensureRegistry } from '../engine/grid';
import { paddock } from '../engine/paddock';
import { SLOTS, cloudSave, getCloudCode, saveLocal, storeCareer, usedSlots } from './persist';

export type Screen =
  | 'home' | 'new' | 'load' | 'hq' | 'weekend' | 'drivers' | 'staff' | 'car' | 'facilities' | 'finance'
  | 'market' | 'calendar' | 'standings' | 'history' | 'news' | 'settings' | 'season' | 'lineups' | 'engines' | 'grid' | 'paddock';

export type SyncStatus = 'idle' | 'saving' | 'saved' | 'local' | 'error';

interface Toast { id: number; text: string; kind: 'ok' | 'err' | 'info' }

interface ConfirmReq { text: string; resolve: (ok: boolean) => void }

interface GameState {
  confirmReq: ConfirmReq | null;
  askConfirm: (text: string) => Promise<boolean>;
  career: Career | null;
  rev: number;
  screen: Screen;
  sync: SyncStatus;
  syncMsg: string;
  cloudCode: string;
  toasts: Toast[];
  setScreen: (s: Screen) => void;
  newCareer: (o: NewCareerOpts) => void;
  loadCareer: (c: Career) => void;
  mutate: <T>(fn: (c: Career) => T, opts?: { save?: boolean }) => T | undefined;
  saveNow: () => Promise<void>;
  quit: () => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  setCloudCode: (c: string) => void;
  /** Cria uma carreira alternativa a partir de `src` (o original não é alterado). */
  duplicateCareer: (src: Career, name?: string) => Promise<Career>;
  /** Renomeia um save que não está aberto (o aberto é renomeado via mutate). */
  renameStored: (c: Career, name: string) => Promise<void>;
}

let localTimer: ReturnType<typeof setTimeout> | null = null;
let cloudTimer: ReturnType<typeof setTimeout> | null = null;

export const useGame = create<GameState>((setState, getState) => ({
  career: null,
  rev: 0,
  screen: 'home',
  sync: 'idle',
  syncMsg: '',
  cloudCode: typeof localStorage !== 'undefined' ? getCloudCode() : '',
  toasts: [],
  confirmReq: null,
  askConfirm: (text) => new Promise<boolean>((resolve) => setState({ confirmReq: { text, resolve: (ok) => { setState({ confirmReq: null }); resolve(ok); } } })),
  setScreen: (screen) => { setState({ screen }); window.scrollTo?.(0, 0); },
  newCareer: (o) => {
    const c = createCareer(o);
    setState({ career: c, rev: getState().rev + 1, screen: 'hq' });
    void getState().saveNow();
  },
  loadCareer: (c) => {
    registerCustomDrivers(c.customDrivers);
    if (c.version !== SAVE_VERSION) c.version = SAVE_VERSION;
    ensureEngineContracts(c); // saves antigos: registra o fornecimento da temporada em curso
    ensureRegistry(c); // saves antigos: grid dinâmico e histórico das equipes reconstruído dos resumos
    paddock(c); // saves antigos: paddock começa vazio (nada do save é alterado)
    setState({ career: c, rev: getState().rev + 1, screen: c.weekend ? 'weekend' : c.phase === 'season' ? 'hq' : 'season' });
  },
  mutate: (fn, opts) => {
    const c = getState().career;
    if (!c) return undefined;
    const r = fn(c);
    c.updatedAt = Date.now();
    setState({ rev: getState().rev + 1 });
    if (opts?.save !== false) scheduleSave(getState);
    return r;
  },
  saveNow: async () => {
    const c = getState().career;
    if (!c) return;
    c.updatedAt = Date.now();
    try { await saveLocal(c); } catch { /* ignore */ }
    await pushCloud(getState, setState);
  },
  quit: () => { void getState().saveNow(); setState({ career: null, screen: 'home' }); },
  toast: (text, kind = 'info') => {
    const id = Date.now() + Math.random();
    setState({ toasts: [...getState().toasts, { id, text, kind }].slice(-3) });
    setTimeout(() => setState({ toasts: getState().toasts.filter((t) => t.id !== id) }), 4200);
  },
  setCloudCode: (cloudCode) => setState({ cloudCode }),
  duplicateCareer: async (src, name) => {
    const code = getState().cloudCode;
    const used = await usedSlots(code);
    const slot = SLOTS.find((s) => !used.includes(s));
    if (!slot) throw new Error(`Os ${SLOTS.length} espaços estão ocupados — apague uma carreira antes de duplicar.`);
    const copy = cloneCareer(src, slot, name);
    await storeCareer(code, copy);
    return copy;
  },
  renameStored: async (c, name) => {
    const err = renameCareer(c, name);
    if (err) throw new Error(err);
    await storeCareer(getState().cloudCode, c);
  },
}));

function scheduleSave(getState: () => GameState) {
  if (localTimer) clearTimeout(localTimer);
  localTimer = setTimeout(() => { const c = getState().career; if (c) void saveLocal(c); }, 300);
  if (cloudTimer) clearTimeout(cloudTimer);
  cloudTimer = setTimeout(() => void pushCloud(getState, useGame.setState), 2500);
}

async function pushCloud(getState: () => GameState, setState: (p: Partial<GameState>) => void) {
  const c = getState().career;
  if (!c) return;
  setState({ sync: 'saving' });
  try {
    await cloudSave(getState().cloudCode, c);
    setState({ sync: 'saved', syncMsg: `Nuvem: ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` });
  } catch (e) {
    setState({ sync: 'local', syncMsg: (e as Error).message || 'Salvo apenas neste aparelho' });
  }
}

// salva ao fechar/ocultar a aba
if (typeof window !== 'undefined') {
  const flush = () => { const c = useGame.getState().career; if (c) void saveLocal(c); };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}
