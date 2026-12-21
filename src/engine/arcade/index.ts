// Pilotagem arcade 2D — fachada do módulo. A física, a pista, os danos, os boxes e a
// cronometragem ficam em arquivos separados; a interface (canvas, teclado, HUD) fica em src/ui/arcade.
import { SEASONS, YEARS } from '../../data/seasons';
import { getTrack } from '../../data/tracks';
import { isDrivable } from './circuit';
import { roundOf, tyreContext } from './tyres';

export * from './circuit';
export * from './damage';
export * from './gearbox';
export * from './hud';
export * from './messages';
export * from './physics';
export * from './pit';
export * from './records';
export * from './session';
export * from './spec';
export * from './timing';
export { drive, speedProfile } from './autopilot';
export { compoundGrip, tyreContext, wearGrip } from './tyres';

/** Temporadas com pelo menos um circuito pilotável. */
export const arcadeYears = () => YEARS.filter((y) => arcadeTracks(y).length > 0);
