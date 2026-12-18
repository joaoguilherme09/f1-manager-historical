// Rivalidades dinâmicas: nascem só de acontecimentos da simulação (toques, ordens ignoradas,
// disputas apertadas, declarações) e esfriam com o tempo. Nada de rivalidade artificial por temporada.
import { clamp, round1 } from '../rng';
import type { Career, Rivalry, RivalryKind } from '../types';
import { paddock } from './state';

/** Intensidade mínima para a rivalidade ser reconhecida pelo paddock. */
export const RIVALRY_ON = 28;
export const RIVALRY_OFF = 15;

const pairKey = (kind: RivalryKind, a: string, b: string) => `${kind}:${[a, b].sort().join('|')}`;

export function findRivalry(career: Career, a: string, b: string): Rivalry | null {
  return paddock(career).rivalries.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a)) ?? null;
}

export function activeRivalries(career: Career): Rivalry[] {
  return paddock(career).rivalries.filter((r) => r.active).sort((x, y) => y.intensity - x.intensity);
}

/** Rivalidades (ativas ou antigas) que envolvem um piloto ou equipe. */
export function rivalriesOf(career: Career, id: string): Rivalry[] {
  return paddock(career).rivalries.filter((r) => r.a === id || r.b === id).sort((x, y) => y.intensity - x.intensity);
}

export interface BumpResult { rivalry: Rivalry; created: boolean; escalated: boolean; reignited: boolean }

/**
 * Soma tensão entre dois envolvidos. A rivalidade só passa a existir publicamente quando a
 * intensidade acumulada chega a RIVALRY_ON (um toque isolado não basta).
 */
export function bumpRivalry(career: Career, kind: RivalryKind, a: string, b: string, amount: number, cause: string, text: string): BumpResult | null {
  if (!a || !b || a === b) return null;
  const p = paddock(career);
  const id = pairKey(kind, a, b);
  let r = p.rivalries.find((x) => x.id === id);
  const wasActive = !!r?.active;
  const wasOld = !!r && !r.active && r.events.length > 0 && r.intensity < RIVALRY_OFF && r.since < career.year;
  if (!r) {
    r = { id, kind, a, b, intensity: 0, since: career.year, cause, events: [], lastYear: career.year, lastRound: career.round, active: false };
    p.rivalries.push(r);
  }
  const before = r.intensity;
  r.intensity = round1(clamp(r.intensity + amount, 0, 100));
  r.events.push({ year: career.year, round: Math.max(0, career.round - 1), text });
  if (r.events.length > 25) r.events.splice(0, r.events.length - 25);
  r.lastYear = career.year;
  r.lastRound = career.round;
  let created = false;
  if (!r.active && r.intensity >= RIVALRY_ON) {
    r.active = true;
    created = !wasActive;
    if (!r.events.slice(0, -1).some((e) => e.year < career.year)) r.cause = cause;
  }
  const escalated = wasActive && Math.floor(before / 25) < Math.floor(r.intensity / 25) && r.intensity >= 50;
  return { rivalry: r, created: created && !wasOld, escalated, reignited: created && wasOld };
}

/** Esfriamento a cada GP sem novos episódios. */
export function coolRivalries(career: Career) {
  for (const r of paddock(career).rivalries) {
    if (r.lastYear === career.year && r.lastRound === career.round) continue;
    r.intensity = round1(Math.max(0, r.intensity - 0.5));
    if (r.active && r.intensity < RIVALRY_OFF) r.active = false;
  }
}

/** Virada de temporada: as rivalidades perdem força, mas ficam registradas na memória do paddock. */
export function seasonCoolRivalries(career: Career) {
  const p = paddock(career);
  for (const r of p.rivalries) {
    r.intensity = round1(r.intensity * 0.55);
    if (r.active && r.intensity < RIVALRY_OFF) r.active = false;
  }
  // descarta tensões que nunca viraram rivalidade e já não importam
  p.rivalries = p.rivalries.filter((r) => r.active || r.events.length >= 3 || r.intensity >= 5);
  if (p.rivalries.length > 120) p.rivalries = p.rivalries.sort((x, y) => y.intensity - x.intensity).slice(0, 120);
}

export const RIVALRY_KIND_LABEL: Record<RivalryKind, string> = {
  companheiros: 'Companheiros de equipe', pilotos: 'Pilotos', chefes: 'Chefes de equipe', equipes: 'Escuderias', fabricantes: 'Fabricantes de motores',
};

export function rivalryHeat(v: number) {
  return v >= 75 ? 'Explosiva' : v >= 55 ? 'Quente' : v >= RIVALRY_ON ? 'Morna' : 'Fria';
}
