import { SEASONS } from './seasons';
import type { CalendarEntry } from '../engine/types';

// ===== Categorias de base do Driver Career =====
// A base histórica da F2 (e da GP2, sua antecessora até 2016) ainda é parcial no jogo:
// - as equipes abaixo disputaram a categoria nas temporadas indicadas (equipes de que não há
//   registro confiável ficaram de fora, então alguns grids são menores que os reais);
// - a força de cada equipe é uma ESTIMATIVA do jogo (carro único; muda só a operação da equipe);
// - os pilotos do grid são simulados: prospectos da base de dados que ainda não chegaram à F1 e
//   nomes fictícios gerados pelo jogo. Nenhum resultado aqui é apresentado como oficial.

/** Categorias da escada de formação (F3 reservada para uma fase futura). */
export type FeederCategory = 'F2';

export interface FeederTeamDef {
  id: string;
  name: string;
  short: string;
  nat: string;
  color: string;
  color2: string;
  /** Temporadas disputadas (inclusive). */
  years: [number, number];
  /** Estimativa do jogo (0–100) da força da equipe. */
  strength: number;
}
