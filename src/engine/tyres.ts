import { getRegs } from '../data/regulations';
import { SEASONS } from '../data/seasons';
import { COMPOUND_LABELS, COMPOUND_NAMES, DEFAULT_SELECTION, GP_TYRES, SOFTNESS, TYRE_STYLE, type TyreRole } from '../data/tyres';
import type { Career, Compound, DryCompound, Regulations } from './types';

export const isDryCompound = (c: Compound): c is DryCompound => c !== 'I' && c !== 'W';
