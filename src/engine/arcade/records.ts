// Registros da pilotagem: histórico das sessões, melhores voltas e preferências.
// Ficam em chaves próprias do armazenamento local — nunca tocam nos saves das carreiras.
import { type HudConfig, defaultHud, sanitizeHud } from './hud';
import type { GearMode } from './gearbox';
import type { SessionSetup, SessionSummary } from './session';

export interface KV {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}

export const ARCADE_KEYS = {
  log: 'f1m:arcade:log',
  records: 'f1m:arcade:records',
  settings: 'f1m:arcade:settings',
} as const;
