// Estatísticas e histórico do piloto do Driver Career.
import { DRIVERS } from '../../data/drivers';
import { standings } from '../career';
import type { Career, EventResult, RaceEntryResult } from '../types';
import { PLAYER_ID } from './driver';
import type { CategoryId, DCRoundRecord, DCSessionLine, DCStatLine, DriverCareer } from './types';

export function emptyStats(): DCStatLine {
  return { races: 0, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, points: 0, dnfs: 0, bestFinish: null, bestChampPos: null, seasons: 0 };
}

const better = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));
