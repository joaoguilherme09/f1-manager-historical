// Especificação física do carro na pilotagem arcade, derivada dos sistemas existentes:
// atributos do carro (computeAttrs), regulamento da temporada (getRegs/eventRegs),
// características do circuito (TrackDef) e avaliações do piloto (driverRatings).
import { DRIVERS } from '../../data/drivers';
import { getRegs } from '../../data/regulations';
import { SEASONS } from '../../data/seasons';
import { getTrack } from '../../data/tracks';
import { computeAttrs } from '../car';
import { buildTeam } from '../career';
import { driverRatings } from '../people';
import { Rng, clamp } from '../rng';
import type { AttrId, DriverRatings, TeamState, TrackDef } from '../types';

export const G = 9.81;
export const RHO = 1.2;
