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
