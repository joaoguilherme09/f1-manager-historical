// Piloto criado pelo jogador: validação, DriverDef usado pela simulação e registro na base de pilotos.
import { DRIVERS, registerCustomDrivers } from '../../data/drivers';
import type { DriverDef } from '../types';
import { CREATION, overallOf, ratingsFromAttrs, validateAttrs } from './attributes';
import type { DCAttrs, DCLook, DCPlayer, DriverCareer } from './types';

/** Id do piloto do jogador (o mesmo nos dois campeonatos: base e F1). */
export const PLAYER_ID = 'dcpilot';

export interface DCDriverInput {
  first: string;
  last: string;
  nat: string;
  age: number;
  number: number;
  look: DCLook;
  attrs: DCAttrs;
}
