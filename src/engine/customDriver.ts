import type { DriverDef } from './types';

export interface CustomDriverInput {
  name: string;
  nat: string;
  age: number;
  overall: number;
  potential: number;
  /** Equipe em que começa como reserva; null = livre no mercado. */
  teamId: string | null;
}

export const CUSTOM_LIMITS = { minAge: 18, maxAge: 40, minRating: 50, maxRating: 99 };

export function validateCustomDriver(i: CustomDriverInput): string | null {
  const L = CUSTOM_LIMITS;
  const inRange = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;
  if (!i.name.trim()) return 'Informe o nome do piloto.';
  if (!inRange(i.age, L.minAge, L.maxAge)) return `A idade deve ficar entre ${L.minAge} e ${L.maxAge} anos.`;
  if (!inRange(i.overall, L.minRating, L.maxRating)) return `O overall deve ficar entre ${L.minRating} e ${L.maxRating}.`;
  if (!inRange(i.potential, i.overall, L.maxRating)) return `O potencial deve ficar entre o overall e ${L.maxRating}.`;
  return null;
}

export function makeCustomDriver(i: CustomDriverInput, year: number): DriverDef {
  const name = i.name.trim().replace(/\s+/g, ' ');
  const letters = name.split(' ').slice(-1)[0].normalize('NFD').replace(/[^a-zA-Z]/g, '').toUpperCase();
  return {
    id: 'custom1', name, code: (letters || 'PIL').slice(0, 3).padEnd(3, 'X'), nat: i.nat, born: year - i.age, peak: i.potential,
    avail: [[year, 2030]], custom: { startYear: year, overall: i.overall, potential: i.potential },
  };
}
