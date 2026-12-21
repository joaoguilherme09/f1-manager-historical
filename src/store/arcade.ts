import { create } from 'zustand';
import {
  type ArcadeSettings, type KV, type SessionOverrides, type SessionSetup, type SessionSummary, defaultSettings, loadSettings, saveSettings,
} from '../engine/arcade';
import { kvGet, kvSet } from './persist';

// Estado da pilotagem arcade: independente das carreiras (não altera nenhum save).

export const arcadeKV: KV = { get: kvGet, set: kvSet };

export type ArcadeScreen = 'setup' | 'drive' | 'summary' | 'history';
