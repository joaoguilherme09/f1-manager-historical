import { DRIVERS } from '../../data/drivers';
import { standings } from '../../engine/career';
import { ATTR_IDS, ATTR_LABEL } from '../../engine/driverCareer/attributes';
import { PLAYER_ID } from '../../engine/driverCareer/driver';
import type { DCAttrs, DCLook, DriverCareer } from '../../engine/driverCareer/types';
import type { Career, RaceEntryResult } from '../../engine/types';
import { useDC } from '../../store/driverCareer';
import { Rating, Scroll, TeamDot } from '../components/ui';

/** Carreira aberta (re-renderiza a cada mutação). */
export function useDCareer() {
  useDC((s) => s.rev);
  return useDC((s) => s.dc)!;
}

/** Campeonato em que o piloto corre agora. */
export const champOf = (dc: DriverCareer): Career => (dc.category === 'F1' ? dc.world : dc.series!);
