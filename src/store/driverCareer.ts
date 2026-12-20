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
