// Atributos do piloto do Driver Career e a conversão para as avaliações usadas pela simulação.
import { clamp, round1 } from '../rng';
import type { DriverRatings } from '../types';
import type { DCAttrId, DCAttrs } from './types';

export const ATTR_IDS: DCAttrId[] = ['quali', 'race', 'consistency', 'tyres', 'experience'];

export const ATTR_LABEL: Record<DCAttrId, string> = {
  quali: 'Ritmo de classificação',
  race: 'Ritmo de corrida',
  consistency: 'Consistência',
  tyres: 'Controle de pneus',
  experience: 'Experiência',
};

export const ATTR_DESC: Record<DCAttrId, string> = {
  quali: 'Velocidade numa volta lançada: treinos e classificação.',
  race: 'Ritmo e disputa de posição ao longo da corrida.',
  consistency: 'Menos erros, rodadas e voltas perdidas.',
  tyres: 'Desgaste menor e stints mais longos.',
  experience: 'Leitura de corrida, pista molhada e regularidade.',
};

/** Limites da criação: atributos entre min e max com um total de pontos fixo. */
export const CREATION = { minAge: 18, maxAge: 30, min: 55, max: 80, budget: 340, minNumber: 1, maxNumber: 99 };

/** Pilotos mais velhos podem começar com mais experiência. */
export const maxExperienceFor = (age: number) => clamp(58 + (age - 18) * 2, 58, CREATION.max);

export function defaultAttrs(): DCAttrs {
  return { quali: 71, race: 71, consistency: 69, tyres: 69, experience: 60 };
}

export const attrsTotal = (a: DCAttrs) => ATTR_IDS.reduce((s, k) => s + a[k], 0);

export function validateAttrs(a: DCAttrs, age: number): string | null {
  for (const k of ATTR_IDS) {
    const v = a[k];
    if (!Number.isInteger(v) || v < CREATION.min || v > CREATION.max) return `${ATTR_LABEL[k]} deve ficar entre ${CREATION.min} e ${CREATION.max}.`;
  }
  if (a.experience > maxExperienceFor(age)) return `Com ${age} anos a experiência inicial vai até ${maxExperienceFor(age)}.`;
  const total = attrsTotal(a);
  if (total > CREATION.budget) return `Distribua no máximo ${CREATION.budget} pontos (atual: ${total}).`;
  return null;
}
