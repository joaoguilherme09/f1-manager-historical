// ===== Tipos do Driver Career (Modo Carreira de Piloto) =====
// O jogador controla só um piloto. O campeonato de base (F2) reaproveita a estrutura `Career`
// do motor (equipes, pilotos, calendário, resultados) e a F1 é o mesmo universo do Team Management.
import type { Career, Difficulty, RaceEntryResult, WeekendState } from '../types';

/** Categorias da escada. 'F3' fica reservada para a fase futura de expansão das categorias. */
export type CategoryId = 'F3' | 'F2' | 'F1';

export type DCAttrId = 'quali' | 'race' | 'consistency' | 'tyres' | 'experience';
export type DCAttrs = Record<DCAttrId, number>;

/** Aparência básica: cores e desenho do capacete. */
export interface DCLook {
  helmet: string;
  helmet2: string;
  design: 'liso' | 'faixa' | 'listras' | 'estrela';
}
