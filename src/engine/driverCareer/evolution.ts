// Evolução gradual dos atributos do piloto: um pouco a cada etapa (resultados, pole, vitórias,
// regularidade, experiência) e um ajuste no fim da temporada. Limites por etapa e por temporada
// impedem que o piloto fique excepcional depois de poucas corridas.
import { clamp, round1 } from '../rng';
import { ATTR_IDS, attrsDiff } from './attributes';
import { playerAge, syncPlayer } from './driver';
import type { DCAttrId, DCAttrs, DCRoundRecord, DriverCareer } from './types';

export const EVOLUTION = {
  /** Ganho máximo de um atributo numa etapa. */
  perRound: 0.35,
  /** Ganho máximo de um atributo numa temporada (somando etapas e o ajuste final). */
  perSeason: 4,
  /** Teto: perto dele o ganho fica bem menor. */
  ceiling: 97,
};

/** Jovens evoluem mais rápido; depois dos 28 o ganho cai bastante. */
export function ageFactor(age: number) {
  return age <= 21 ? 1.1 : age <= 24 ? 1 : age <= 27 ? 0.8 : age <= 30 ? 0.55 : 0.35;
}
