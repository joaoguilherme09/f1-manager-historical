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

const P_RED = '#ff3b30', P_YELLOW = '#ffd60a', P_WHITE = '#f2f2f2', P_SILVER = '#9ea3ad', P_ORANGE = '#ff9500';
const P_PURPLE = '#af52de', P_PINK = '#ff6fb5', P_ICE = '#7fdbff', P_GREEN = '#34c759', P_BLUE = '#0a84ff', P_LIGHTBLUE = '#5ac8fa';
const BS_GREEN = '#30d158', BS_PLAIN = '#8e8e93';

const PIRELLI_2012_2015: SeasonTyreStyle = {
  supplier: 'Pirelli', colors: { SS: P_RED, S: P_YELLOW, M: P_WHITE, H: P_ORANGE }, wet: { I: P_GREEN, W: P_BLUE },
};
const PIRELLI_2016_2017: SeasonTyreStyle = {
  supplier: 'Pirelli', colors: { US: P_PURPLE, SS: P_RED, S: P_YELLOW, M: P_WHITE, H: P_ORANGE }, wet: { I: P_GREEN, W: P_BLUE },
};
const PIRELLI_C: SeasonTyreStyle = {
  supplier: 'Pirelli', roleColors: { soft: P_RED, medium: P_YELLOW, hard: P_WHITE }, roleLabels: { soft: 'S', medium: 'M', hard: 'H' },
  wet: { I: P_GREEN, W: P_BLUE },
};

/** Identidade visual de cada temporada — nunca cores de outra época. */
export const TYRE_STYLE: Record<number, SeasonTyreStyle> = {
  // Bridgestone: pneus pretos; o composto mais macio do fim de semana leva a marcação verde no flanco
  2010: { supplier: 'Bridgestone', roleColors: { soft: BS_GREEN, medium: BS_PLAIN, hard: BS_PLAIN }, wet: { I: BS_PLAIN, W: BS_PLAIN } },
  // Pirelli 2011: inscrições vermelha / amarela / branca / prata; intermediário azul-claro e chuva laranja
  2011: { supplier: 'Pirelli', colors: { SS: P_RED, S: P_YELLOW, M: P_WHITE, H: P_SILVER }, wet: { I: P_LIGHTBLUE, W: P_ORANGE } },
  // 2012–2015: duro passa a laranja; intermediário verde e chuva azul
  2012: PIRELLI_2012_2015, 2013: PIRELLI_2012_2015, 2014: PIRELLI_2012_2015, 2015: PIRELLI_2012_2015,
  // 2016–2017: estreia do ultramacio roxo
  2016: PIRELLI_2016_2017, 2017: PIRELLI_2016_2017,
  // 2018: sete cores — hipermacio rosa, duro azul-gelo e superduro laranja
  2018: { supplier: 'Pirelli', colors: { HS: P_PINK, US: P_PURPLE, SS: P_RED, S: P_YELLOW, M: P_WHITE, H: P_ICE, SH: P_ORANGE }, wet: { I: P_GREEN, W: P_BLUE } },
  2019: PIRELLI_C, 2020: PIRELLI_C, 2021: PIRELLI_C,
};

/** Seleção de um GP: [pista, compostos secos do mais macio ao mais duro]. `null` = sem dado histórico cadastrado. */
export type GpTyreSel = [string, ...DryCompound[]] | [string, null];

/** Seleção usada quando a etapa não tem dado histórico cadastrado. */
export const DEFAULT_SELECTION: Record<number, DryCompound[]> = {
  2010: ['S', 'H'], 2011: ['S', 'H'], 2012: ['S', 'M'], 2013: ['M', 'H'], 2014: ['S', 'M'], 2015: ['S', 'M'],
  2016: ['SS', 'S', 'M'], 2017: ['US', 'SS', 'S'], 2018: ['SS', 'S', 'M'],
  2019: ['C4', 'C3', 'C2'], 2020: ['C4', 'C3', 'C2'], 2021: ['C4', 'C3', 'C2'],
};

const C123: DryCompound[] = ['C3', 'C2', 'C1'];
const C234: DryCompound[] = ['C4', 'C3', 'C2'];
const C345: DryCompound[] = ['C5', 'C4', 'C3'];
const g = (track: string, sel: DryCompound[] | null): GpTyreSel => (sel ? [track, ...sel] : [track, null]);

/**
 * Compostos secos levados a cada etapa, na ordem do calendário do jogo (src/data/seasons.ts).
 * 2010: anúncios da Bridgestone (um composto de intervalo entre os dois); Valência, Silverstone e
 * Hungaroring sem dado confirmado → seleção padrão da temporada.
 */
export const GP_TYRES: Record<number, GpTyreSel[]> = {
  2010: [
    g('bahrain_end', ['SS', 'M']), g('albert_park', ['S', 'H']), g('sepang', ['S', 'H']), g('shanghai', ['S', 'H']),
    g('catalunya', ['S', 'H']), g('monaco', ['SS', 'M']), g('istanbul', ['S', 'H']), g('montreal', ['SS', 'M']),
    g('valencia', null), g('silverstone', null), g('hockenheim', ['SS', 'H']), g('hungaroring', null),
    g('spa', ['S', 'H']), g('monza', ['S', 'H']), g('marina_bay', ['SS', 'M']), g('suzuka', ['S', 'H']),
    g('yeongam', ['S', 'H']), g('interlagos', ['SS', 'M']), g('yas_marina', ['SS', 'M']),
  ],
  2011: [
    g('albert_park', ['S', 'H']), g('sepang', ['S', 'H']), g('shanghai', ['S', 'H']), g('istanbul', ['S', 'H']),
    g('catalunya', ['S', 'H']), g('monaco', ['SS', 'S']), g('montreal', ['SS', 'S']), g('valencia', ['S', 'M']),
    g('silverstone', ['S', 'H']), g('nurburgring', ['S', 'M']), g('hungaroring', ['SS', 'S']), g('spa', ['S', 'M']),
    g('monza', ['S', 'M']), g('marina_bay', ['SS', 'S']), g('suzuka', ['S', 'M']), g('yeongam', ['SS', 'S']),
    g('buddh', ['S', 'H']), g('yas_marina', ['S', 'M']), g('interlagos', ['S', 'M']),
  ],
  2012: [
    g('albert_park', ['S', 'M']), g('sepang', ['M', 'H']), g('shanghai', ['S', 'M']), g('bahrain', ['S', 'M']),
    g('catalunya', ['S', 'H']), g('monaco', ['SS', 'S']), g('montreal', ['SS', 'S']), g('valencia', ['S', 'M']),
    g('silverstone', ['S', 'H']), g('hockenheim', ['SS', 'M']), g('hungaroring', ['S', 'M']), g('spa', ['S', 'M']),
    g('monza', ['S', 'M']), g('marina_bay', ['SS', 'S']), g('suzuka', ['S', 'H']), g('yeongam', ['SS', 'H']),
    g('buddh', ['S', 'H']), g('yas_marina', ['S', 'M']), g('cota', ['M', 'H']), g('interlagos', ['S', 'M']),
  ],
  2013: [
    g('albert_park', ['SS', 'M']), g('sepang', ['M', 'H']), g('shanghai', ['S', 'M']), g('bahrain', ['M', 'H']),
    g('catalunya', ['M', 'H']), g('monaco', ['SS', 'S']), g('montreal', ['SS', 'M']), g('silverstone', ['M', 'H']),
    g('nurburgring', ['S', 'M']), g('hungaroring', ['S', 'M']), g('spa', ['M', 'H']), g('monza', ['M', 'H']),
    g('marina_bay', ['SS', 'M']), g('yeongam', ['SS', 'M']), g('suzuka', ['M', 'H']), g('buddh', ['S', 'M']),
    g('yas_marina', ['S', 'M']), g('cota', ['M', 'H']), g('interlagos', ['M', 'H']),
  ],
  2014: [
    g('albert_park', ['S', 'M']), g('sepang', ['M', 'H']), g('bahrain', ['S', 'M']), g('shanghai', ['S', 'M']),
    g('catalunya', ['M', 'H']), g('monaco', ['SS', 'S']), g('montreal', ['SS', 'S']), g('red_bull_ring', ['SS', 'S']),
    g('silverstone', ['M', 'H']), g('hockenheim', ['SS', 'S']), g('hungaroring', ['S', 'M']), g('spa', ['S', 'M']),
    g('monza', ['M', 'H']), g('marina_bay', ['SS', 'S']), g('suzuka', ['M', 'H']), g('sochi', ['S', 'M']),
    g('cota', ['S', 'M']), g('interlagos', ['S', 'M']), g('yas_marina', ['SS', 'S']),
  ],
  2015: [
    g('albert_park', ['S', 'M']), g('sepang', ['M', 'H']), g('shanghai', ['S', 'M']), g('bahrain', ['S', 'M']),
    g('catalunya', ['M', 'H']), g('monaco', ['SS', 'S']), g('montreal', ['SS', 'S']), g('red_bull_ring', ['SS', 'S']),
    g('silverstone', ['M', 'H']), g('hungaroring', ['S', 'M']), g('spa', ['S', 'M']), g('monza', ['S', 'M']),
    g('marina_bay', ['SS', 'S']), g('suzuka', ['M', 'H']), g('sochi', ['SS', 'S']), g('cota', ['S', 'M']),
    g('hermanos_rodriguez', ['S', 'M']), g('interlagos', ['S', 'M']), g('yas_marina', ['SS', 'S']),
  ],
  2016: [
    g('albert_park', ['SS', 'S', 'M']), g('bahrain', ['SS', 'S', 'M']), g('shanghai', ['SS', 'S', 'M']), g('sochi', ['SS', 'S', 'M']),
    g('catalunya', ['S', 'M', 'H']), g('monaco', ['US', 'SS', 'S']), g('montreal', ['US', 'SS', 'S']), g('baku', ['SS', 'S', 'M']),
    g('red_bull_ring', ['US', 'SS', 'S']), g('silverstone', ['S', 'M', 'H']), g('hungaroring', ['SS', 'S', 'M']), g('hockenheim', ['US', 'SS', 'S']),
    g('spa', ['SS', 'S', 'M']), g('monza', ['SS', 'S', 'M']), g('marina_bay', ['US', 'SS', 'S']), g('sepang', ['S', 'M', 'H']),
    g('suzuka', ['S', 'M', 'H']), g('cota', ['SS', 'S', 'M']), g('hermanos_rodriguez', ['SS', 'S', 'M']), g('interlagos', ['S', 'M', 'H']),
    g('yas_marina', ['US', 'SS', 'S']),
  ],
  2017: [
    g('albert_park', ['US', 'SS', 'S']), g('shanghai', ['SS', 'S', 'M']), g('bahrain', ['SS', 'S', 'M']), g('sochi', ['US', 'SS', 'S']),
    g('catalunya', ['S', 'M', 'H']), g('monaco', ['US', 'SS', 'S']), g('montreal', ['US', 'SS', 'S']), g('baku', ['US', 'SS', 'S']),
    g('red_bull_ring', ['US', 'SS', 'S']), g('silverstone', ['SS', 'S', 'M']), g('hungaroring', ['US', 'SS', 'S']), g('spa', ['US', 'SS', 'S']),
    g('monza', ['SS', 'S', 'M']), g('marina_bay', ['US', 'SS', 'S']), g('sepang', ['SS', 'S', 'M']), g('suzuka', ['SS', 'S', 'M']),
    g('cota', ['US', 'SS', 'S']), g('hermanos_rodriguez', ['US', 'SS', 'S']), g('interlagos', ['SS', 'S', 'M']), g('yas_marina', ['US', 'SS', 'S']),
  ],
  2018: [
    g('albert_park', ['US', 'SS', 'S']), g('bahrain', ['SS', 'S', 'M']), g('shanghai', ['SS', 'S', 'M']), g('baku', ['HS', 'US', 'SS']),
    g('catalunya', ['S', 'M', 'H']), g('monaco', ['HS', 'US', 'SS']), g('montreal', ['HS', 'US', 'SS']), g('paul_ricard', ['US', 'SS', 'S']),
    g('red_bull_ring', ['US', 'SS', 'S']), g('silverstone', ['SS', 'S', 'M']), g('hockenheim', ['HS', 'US', 'SS']), g('hungaroring', ['HS', 'US', 'SS']),
    g('spa', ['SS', 'S', 'M']), g('monza', ['SS', 'S', 'M']), g('marina_bay', ['HS', 'US', 'SS']), g('sochi', ['HS', 'US', 'SS']),
    g('suzuka', ['SS', 'S', 'M']), g('cota', ['US', 'SS', 'S']), g('hermanos_rodriguez', ['HS', 'US', 'SS']), g('interlagos', ['SS', 'S', 'M']),
    g('yas_marina', ['HS', 'US', 'SS']),
  ],
  2019: [
    g('albert_park', C234), g('bahrain', C123), g('shanghai', C234), g('baku', C345), g('catalunya', C123), g('monaco', C345),
    g('montreal', C345), g('paul_ricard', C234), g('red_bull_ring', C234), g('silverstone', C123), g('hockenheim', C234),
    g('hungaroring', C234), g('spa', C123), g('monza', C234), g('marina_bay', C345), g('sochi', C234), g('suzuka', C123),
    g('hermanos_rodriguez', C234), g('cota', C234), g('interlagos', C123), g('yas_marina', C345),
  ],
  2020: [
    g('red_bull_ring', C234), g('red_bull_ring', C234), g('hungaroring', C234), g('silverstone', C123), g('silverstone', C234),
    g('catalunya', C123), g('spa', C234), g('monza', C234), g('mugello', C123), g('sochi', C345), g('nurburgring', C234),
    g('portimao', C123), g('imola', C234), g('istanbul', C234), g('bahrain', C234), g('sakhir_outer', C345), g('yas_marina', C345),
  ],
  2021: [
    g('bahrain', C234), g('imola', C234), g('portimao', C123), g('catalunya', C123), g('monaco', C345), g('baku', C345),
    g('paul_ricard', C234), g('red_bull_ring', C234), g('red_bull_ring', C345), g('silverstone', C123), g('hungaroring', C234),
    g('spa', C234), g('zandvoort', C123), g('monza', C234), g('sochi', C345), g('istanbul', C234), g('cota', C234),
    g('hermanos_rodriguez', C234), g('interlagos', C234), g('losail', C123), g('jeddah', C234), g('yas_marina', C345),
  ],
};
