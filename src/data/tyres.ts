import type { Compound, DryCompound } from '../engine/types';

// ===== Pneus históricos 2010–2021 =====
// Duas camadas, que não se confundem:
//  - GAMA: todos os compostos que a fornecedora homologou para a temporada (TYRE_RANGE);
//  - SELEÇÃO POR GP: os compostos secos levados a cada etapa (GP_TYRES), sempre um
//    subconjunto da gama. Intermediário e chuva extrema estão disponíveis em todas as etapas.

/** Ordem de dureza (do mais macio ao mais duro) de todos os compostos secos que o jogo conhece. */
export const DRY_ORDER: DryCompound[] = ['HS', 'US', 'SS', 'S', 'M', 'H', 'SH', 'C5', 'C4', 'C3', 'C2', 'C1'];
export const WET_COMPOUNDS: Compound[] = ['I', 'W'];
