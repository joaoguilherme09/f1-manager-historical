// Reputação e imagem pública: chefe, pilotos, equipes e fabricantes, mais os indicadores do jogador.
// As mudanças são graduais: quanto mais longe do neutro (50), menor o efeito de cada acontecimento.
import { clamp, round1 } from '../rng';
import type { Career, EngineSupplier, PressMeters } from '../types';
import { paddock } from './state';

export type RepKey = 'chefe' | `d:${string}` | `t:${string}` | `e:${string}`;

export function rep(career: Career, key: RepKey | string): number {
  return paddock(career).reputation[key] ?? 50;
}
