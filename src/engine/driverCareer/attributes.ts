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
