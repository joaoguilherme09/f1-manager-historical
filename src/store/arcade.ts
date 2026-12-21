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
