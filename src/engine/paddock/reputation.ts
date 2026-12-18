// Reputação e imagem pública: chefe, pilotos, equipes e fabricantes, mais os indicadores do jogador.
// As mudanças são graduais: quanto mais longe do neutro (50), menor o efeito de cada acontecimento.
import { clamp, round1 } from '../rng';
import type { Career, EngineSupplier, PressMeters } from '../types';
import { paddock } from './state';

export type RepKey = 'chefe' | `d:${string}` | `t:${string}` | `e:${string}`;

export function rep(career: Career, key: RepKey | string): number {
  return paddock(career).reputation[key] ?? 50;
}

/** Ajuste gradual: efeito reduzido perto dos extremos, limitado a ±8 por acontecimento. */
export function adjustRep(career: Career, key: RepKey | string, delta: number): number {
  const p = paddock(career);
  const cur = p.reputation[key] ?? 50;
  const d = clamp(delta, -8, 8);
  const away = (d > 0 && cur > 50) || (d < 0 && cur < 50);
  const damp = away ? Math.max(0.2, 1 - Math.abs(cur - 50) / 55) : 1;
  const next = round1(clamp(cur + d * damp, 5, 95));
  p.reputation[key] = next;
  return round1(next - cur);
}

export function adjustMeter(career: Career, m: keyof PressMeters, delta: number): number {
  const meters = paddock(career).meters;
  const cur = meters[m];
  const d = clamp(delta, -10, 10);
  const next = round1(clamp(cur + d, 0, 100));
  meters[m] = next;
  return round1(next - cur);
}

/** Relação da equipe do jogador com uma equipe rival ou fabricante (-30 a +30). */
export function relation(career: Career, key: string): number {
  return paddock(career).relations[key] ?? 0;
}
export function adjustRelation(career: Career, key: string, delta: number): number {
  const p = paddock(career);
  const cur = p.relations[key] ?? 0;
  const next = round1(clamp(cur + clamp(delta, -10, 10), -30, 30));
  p.relations[key] = next;
  return round1(next - cur);
}

export function moraleDelta(career: Career, driverId: string, delta: number): number {
  const st = career.drivers[driverId];
  if (!st) return 0;
  const cur = st.morale;
  st.morale = clamp(Math.round(cur + clamp(delta, -8, 8)), 20, 95);
  return st.morale - cur;
}

// ---------- Influência nos outros sistemas (sempre moderada) ----------

/** Multiplicador do patrocínio da equipe do jogador: interesse dos patrocinadores e imagem (±8%). */
export function sponsorFactor(career: Career, teamId: string): number {
  if (!career.paddock || teamId !== career.playerTeamId) return 1;
  const p = career.paddock;
  return clamp(1 + (p.meters.sponsors - 50) / 600 + (rep(career, `t:${teamId}`) - 50) / 1200, 0.92, 1.08);
}

/** Pedida dos pilotos: um chefe com boa reputação convence com menos dinheiro (±5%). */
export function bossOfferFactor(career: Career, teamId: string): number {
  if (!career.paddock || teamId !== career.playerTeamId) return 1;
  return clamp(1 - (rep(career, 'chefe') - 50) / 900, 0.95, 1.05);
}

/** Relação com o fabricante construída em declarações e no paddock (soma à relação comercial). */
export function supplierRelationBonus(career: Career, teamId: string, s: EngineSupplier): number {
  if (!career.paddock || teamId !== career.playerTeamId) return 0;
  return relation(career, `e:${s}`);
}

/** Imagem pública do piloto entra na reputação usada no mercado (±5 pontos). */
export function driverImageBonus(career: Career, driverId: string): number {
  if (!career.paddock) return 0;
  return clamp((rep(career, `d:${driverId}`) - 50) / 6, -5, 5);
}

/** Virada de temporada: tudo volta um pouco ao neutro (a memória fica no histórico). */
export function seasonDecay(career: Career) {
  const p = paddock(career);
  for (const k of Object.keys(p.reputation)) p.reputation[k] = round1(50 + (p.reputation[k] - 50) * 0.75);
  for (const k of Object.keys(p.relations)) p.relations[k] = round1(p.relations[k] * 0.6);
  const m = p.meters;
  m.pressure = round1(35 + (m.pressure - 35) * 0.5);
  m.fans = round1(50 + (m.fans - 50) * 0.6);
  m.owners = round1(60 + (m.owners - 60) * 0.6);
  m.staff = round1(60 + (m.staff - 60) * 0.6);
  m.sponsors = round1(50 + (m.sponsors - 50) * 0.7);
}

export function repLabel(v: number) {
  return v >= 80 ? 'Excelente' : v >= 65 ? 'Boa' : v >= 45 ? 'Neutra' : v >= 30 ? 'Desgastada' : 'Péssima';
}
