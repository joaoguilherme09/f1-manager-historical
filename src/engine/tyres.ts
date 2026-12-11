import { getRegs } from '../data/regulations';
import { SEASONS } from '../data/seasons';
import { COMPOUND_LABELS, COMPOUND_NAMES, DEFAULT_SELECTION, GP_TYRES, SOFTNESS, TYRE_STYLE, type TyreRole } from '../data/tyres';
import type { Career, Compound, DryCompound, Regulations } from './types';

export const isDryCompound = (c: Compound): c is DryCompound => c !== 'I' && c !== 'W';

const ROLE_NAME: Record<TyreRole, string> = { soft: 'Macio', medium: 'Médio', hard: 'Duro' };

/** Papel de um composto dentro da seleção do GP (o mais macio, o(s) intermediário(s), o mais duro). */
export function roleOf(sel: DryCompound[], c: DryCompound): TyreRole | null {
  const i = sel.indexOf(c);
  if (i < 0) return null;
  if (i === 0) return 'soft';
  return i === sel.length - 1 ? 'hard' : 'medium';
}

/** Compostos secos levados ao GP (subconjunto da gama). Sem dado cadastrado → seleção padrão da temporada. */
export function gpSelection(year: number, round: number): { dry: DryCompound[]; historical: boolean } {
  const row = GP_TYRES[year]?.[round];
  const track = SEASONS[year]?.calendar[round]?.track;
  if (row && row[0] === track && row[1] !== null) return { dry: row.slice(1) as DryCompound[], historical: true };
  return { dry: [...(DEFAULT_SELECTION[year] ?? (getRegs(year).dryCompounds as DryCompound[]))], historical: false };
}

const meanCache = new Map<string, number[]>();
/** Maciez média de cada posição da seleção ao longo da temporada (referência para o ajuste de cada composto). */
function roleMeans(year: number, n: number): number[] {
  const key = `${year}:${n}`;
  const hit = meanCache.get(key);
  if (hit) return hit;
  const cal = SEASONS[year]?.calendar ?? [];
  const sels = cal.map((_, r) => gpSelection(year, r).dry).filter((s) => s.length === n);
  const out = Array.from({ length: n }, (_, i) => (sels.length ? sels.reduce((a, s) => a + SOFTNESS[s[i]], 0) / sels.length : 0));
  meanCache.set(key, out);
  return out;
}
