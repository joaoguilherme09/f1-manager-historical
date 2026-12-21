import { create } from 'zustand';
import {
  type ArcadeSettings, type KV, type SessionOverrides, type SessionSetup, type SessionSummary, defaultSettings, loadSettings, saveSettings,
} from '../engine/arcade';
import { kvGet, kvSet } from './persist';

// Estado da pilotagem arcade: independente das carreiras (não altera nenhum save).

export const arcadeKV: KV = { get: kvGet, set: kvSet };

export type ArcadeScreen = 'setup' | 'drive' | 'summary' | 'history';

export interface Launch {
  setup: SessionSetup;
  overrides?: SessionOverrides;
}

/** Aberto a partir do fim de semana de uma carreira: temporada, circuito e equipe vêm dela. */
export interface CareerLink {
  year: number;
  trackId: string;
  teamId: string;
  drivers: string[];
  overrides: SessionOverrides;
  source: SessionSetup['source'];
}

interface ArcadeState {
  open: boolean;
  screen: ArcadeScreen;
  settings: ArcadeSettings;
  launch: Launch | null;
  career: CareerLink | null;
  summary: SessionSummary | null;
  enter: (career?: CareerLink) => void;
  exit: () => void;
  setScreen: (s: ArcadeScreen) => void;
  start: (l: Launch) => void;
  done: (sum: SessionSummary | null) => void;
  updateSettings: (patch: Partial<ArcadeSettings>) => void;
}

export const useArcade = create<ArcadeState>((setState, getState) => ({
  open: false,
  screen: 'setup',
  settings: defaultSettings(),
  launch: null,
  career: null,
  summary: null,
  enter: (career) => {
    setState({ open: true, screen: 'setup', launch: null, career: career ?? null, summary: null });
    void loadSettings(arcadeKV).then((settings) => setState({ settings })).catch(() => undefined);
  },
  exit: () => setState({ open: false, launch: null, screen: 'setup', career: null, summary: null }),
  setScreen: (screen) => setState({ screen }),
  start: (launch) => {
    setState({ launch, screen: 'drive', summary: null });
    const s = launch.setup;
    getState().updateSettings({ gearMode: s.gearMode, pitAssist: s.pitAssist, minutes: s.minutes, last: { year: s.year, trackId: s.trackId, teamId: s.teamId, driverId: s.driverId, compound: s.compound, fuel: s.fuel } });
  },
  done: (summary) => setState({ summary, screen: summary ? 'summary' : 'setup' }),
  updateSettings: (patch) => {
    const settings = { ...getState().settings, ...patch };
    setState({ settings });
    void saveSettings(arcadeKV, settings).catch(() => undefined);
  },
}));
