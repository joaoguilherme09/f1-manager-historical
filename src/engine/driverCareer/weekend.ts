// Fins de semana do Driver Career. Categoria de base: treino livre → classificação (sessão única) →
// corridas do formato histórico da temporada. F1: o fluxo do Team Management, no universo compartilhado.
// Em ambos os casos a simulação é a mesma do jogo (singleLap, initRace, runToEnd, classify).
import { feederFormat, type FeederFormat, type FeederRaceDef } from '../../data/feeder';
import { getTrack } from '../../data/tracks';
import { commit, rngOf, weatherLabel } from '../career';
import { beginWeekend, completeRaceSession, doPractice, doQualiSession, startRaceSession } from '../flow';
import { classify, initRace, runToEnd } from '../race';
import { clamp } from '../rng';
import { eventRegs } from '../tyres';
import type { Career, Compound, EventResult, PracticeState, RaceEntryResult } from '../types';
import { activeDrivers, createWeekend, qualiWetness, runPractice, singleLap } from '../weekend';
import { PLAYER_ID } from './driver';
import type { DCFeederWeekend, DCRaceRun, DriverCareer } from './types';

export type PracticeProgram = PracticeState['programs'][string];

export interface SessionInfo {
  key: string;
  label: string;
  done: boolean;
}
