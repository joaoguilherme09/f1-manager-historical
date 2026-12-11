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

/**
 * Regulamento do GP: o da temporada com os compostos secos da etapa (dryCompounds), seus nomes,
 * cores e siglas de época, e o ajuste de maciez de cada composto (tyreShift) — a média da temporada
 * é zero, então o equilíbrio geral da simulação não muda.
 */
export function eventRegs(year: number, round: number): Regulations {
  const regs = getRegs(year);
  const style = TYRE_STYLE[year];
  const { dry, historical } = gpSelection(year, round);
  const names: Record<Compound, string> = { ...COMPOUND_NAMES };
  const labels: Partial<Record<Compound, string>> = { ...COMPOUND_LABELS };
  const colors: Partial<Record<Compound, string>> = { ...(style?.colors ?? regs.compoundColors ?? {}) };
  if (style) { colors.I = style.wet.I; colors.W = style.wet.W; }
  const means = roleMeans(year, dry.length);
  const shift: Partial<Record<Compound, number>> = {};
  dry.forEach((c, i) => {
    const role = roleOf(dry, c)!;
    if (style?.roleColors) colors[c] = style.roleColors[role];
    if (style?.roleLabels) labels[c] = style.roleLabels[role];
    if (/^C\d$/.test(c)) names[c] = `${ROLE_NAME[role]} (${c})`;
    shift[c] = Math.round((SOFTNESS[c] - means[i]) * 100) / 100;
  });
  return { ...regs, dryCompounds: dry, compoundNames: names, compoundColors: colors, compoundLabels: labels, tyreShift: shift, tyreHistorical: historical };
}

/** Regulamento do GP atual da carreira. */
export const careerEventRegs = (career: Career) => eventRegs(career.year, Math.min(career.round, Math.max(0, career.calendar.length - 1)));

/** Composto seco válido para o GP: se não pertence à seleção (ex.: save antigo), usa o equivalente mais próximo. */
export function nearestAllowed(regs: Regulations, c: Compound): Compound {
  if (!isDryCompound(c) || regs.dryCompounds.includes(c)) return c;
  const sel = regs.dryCompounds as DryCompound[];
  return sel.reduce((best, o) => (Math.abs(SOFTNESS[o] - SOFTNESS[c]) < Math.abs(SOFTNESS[best] - SOFTNESS[c]) ? o : best), sel[0]);
}
