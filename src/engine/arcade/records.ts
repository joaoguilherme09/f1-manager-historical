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

/** Quantas sessões o histórico guarda (as mais antigas saem). */
export const LOG_LIMIT = 40;

export interface BestLap {
  year: number;
  trackId: string;
  teamId: string;
  teamName: string;
  driverId: string;
  driverName: string;
  time: number;
  sectors: [number, number, number];
  compound: string;
  date: number;
  sessionId: string;
}

export type Records = Record<string, BestLap>;

/** Recorde por temporada, circuito e equipe (o carro de cada ano é diferente). */
export const recordKey = (year: number, trackId: string, teamId: string) => `${year}:${trackId}:${teamId}`;

export interface ArcadeSettings {
  gearMode: GearMode;
  pitAssist: boolean;
  camera: 'chase' | 'north';
  zoom: number;
  minutes: number;
  hud: HudConfig;
  last?: Partial<SessionSetup>;
}

export const defaultSettings = (): ArcadeSettings => ({ gearMode: 'auto', pitAssist: true, camera: 'chase', zoom: 1, minutes: 30, hud: defaultHud() });

export async function loadSettings(kv: KV): Promise<ArcadeSettings> {
  const raw = await kv.get<Partial<ArcadeSettings>>(ARCADE_KEYS.settings);
  const d = defaultSettings();
  return {
    ...d, ...(raw ?? {}),
    gearMode: raw?.gearMode === 'manual' ? 'manual' : 'auto',
    camera: raw?.camera === 'north' ? 'north' : 'chase',
    zoom: typeof raw?.zoom === 'number' ? Math.min(2, Math.max(0.5, raw.zoom)) : d.zoom,
    hud: sanitizeHud(raw?.hud),
  };
}

export async function saveSettings(kv: KV, s: ArcadeSettings) {
  await kv.set(ARCADE_KEYS.settings, { ...s, hud: sanitizeHud(s.hud) });
}

export async function loadLog(kv: KV): Promise<SessionSummary[]> {
  return (await kv.get<SessionSummary[]>(ARCADE_KEYS.log)) ?? [];
}

export async function loadRecords(kv: KV): Promise<Records> {
  return (await kv.get<Records>(ARCADE_KEYS.records)) ?? {};
}
