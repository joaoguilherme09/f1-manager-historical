import type { Compound, DryCompound } from '../engine/types';

// ===== Pneus históricos 2010–2021 =====
// Duas camadas, que não se confundem:
//  - GAMA: todos os compostos que a fornecedora homologou para a temporada (TYRE_RANGE);
//  - SELEÇÃO POR GP: os compostos secos levados a cada etapa (GP_TYRES), sempre um
//    subconjunto da gama. Intermediário e chuva extrema estão disponíveis em todas as etapas.

/** Ordem de dureza (do mais macio ao mais duro) de todos os compostos secos que o jogo conhece. */
export const DRY_ORDER: DryCompound[] = ['HS', 'US', 'SS', 'S', 'M', 'H', 'SH', 'C5', 'C4', 'C3', 'C2', 'C1'];
export const WET_COMPOUNDS: Compound[] = ['I', 'W'];

/** Maciez absoluta (escala própria de cada família: nomes ou códigos C). */
export const SOFTNESS: Record<DryCompound, number> = {
  SH: 0, H: 1, M: 2, S: 3, SS: 4, US: 5, HS: 6,
  C1: 1, C2: 2, C3: 3, C4: 4, C5: 5,
};

const ERA_2010_2015: DryCompound[] = ['SS', 'S', 'M', 'H'];
const ERA_2016_2017: DryCompound[] = ['US', 'SS', 'S', 'M', 'H'];
const ERA_2018: DryCompound[] = ['HS', 'US', 'SS', 'S', 'M', 'H', 'SH'];
const ERA_C: DryCompound[] = ['C5', 'C4', 'C3', 'C2', 'C1'];

/** Gama oficial de compostos secos de cada temporada (do mais macio ao mais duro). */
export const TYRE_RANGE: Record<number, DryCompound[]> = {
  2010: ERA_2010_2015, 2011: ERA_2010_2015, 2012: ERA_2010_2015, 2013: ERA_2010_2015, 2014: ERA_2010_2015, 2015: ERA_2010_2015,
  2016: ERA_2016_2017, 2017: ERA_2016_2017,
  2018: ERA_2018,
  2019: ERA_C, 2020: ERA_C, 2021: ERA_C,
};

/** Nomes da gama (os códigos C são técnicos: no GP aparecem como Duro / Médio / Macio). */
export const COMPOUND_NAMES: Record<Compound, string> = {
  HS: 'Hipermacio', US: 'Ultramacio', SS: 'Supermacio', S: 'Macio', M: 'Médio', H: 'Duro', SH: 'Superduro',
  C1: 'C1', C2: 'C2', C3: 'C3', C4: 'C4', C5: 'C5',
  I: 'Intermediário', W: 'Chuva extrema',
};
export const COMPOUND_NAMES_EN: Record<Compound, string> = {
  HS: 'Hyper Soft', US: 'Ultra Soft', SS: 'Super Soft', S: 'Soft', M: 'Medium', H: 'Hard', SH: 'Super Hard',
  C1: 'C1', C2: 'C2', C3: 'C3', C4: 'C4', C5: 'C5',
  I: 'Intermediate', W: 'Wet',
};
/** Sigla exibida no desenho do pneu. */
export const COMPOUND_LABELS: Record<Compound, string> = {
  HS: 'HS', US: 'US', SS: 'SS', S: 'S', M: 'M', H: 'H', SH: 'SH',
  C1: 'C1', C2: 'C2', C3: 'C3', C4: 'C4', C5: 'C5',
  I: 'I', W: 'W',
};

/** Papel do composto dentro da seleção do GP (2010 e 2019–2021 usam cores por papel). */
export type TyreRole = 'soft' | 'medium' | 'hard';

export interface SeasonTyreStyle {
  supplier: 'Bridgestone' | 'Pirelli';
  /** Cores fixas por composto (Pirelli 2011–2018). */
  colors?: Partial<Record<Compound, string>>;
  /** Cores por papel no GP (Bridgestone 2010: listra verde no mais macio; Pirelli 2019–2021: branco/amarelo/vermelho). */
  roleColors?: Record<TyreRole, string>;
  /** Siglas por papel no GP (2019–2021: S/M/H sobre o código C). */
  roleLabels?: Record<TyreRole, string>;
  wet: { I: string; W: string };
}
