// Saves do Driver Career: espaços próprios (dc1…dc5), separados dos saves do Team Management.
// Um espaço só aceita a carreira que o ocupa: gravar outra carreira por cima é recusado.
import { feederTeam, seriesName } from '../../data/feeder';
import { DC_VERSION } from './index';
import { fullName, registerDriverCareer } from './driver';
import type { DCLook, DriverCareer } from './types';

export const DC_SLOTS = Array.from({ length: 5 }, (_, i) => `dc${i + 1}`);

export interface DCSlotMeta {
  slot: string;
  id: string;
  name: string;
  driver: string;
  nat: string;
  number: number;
  look: DCLook;
  category: string;
  team: string;
  teamColor: string;
  year: number;
  round: number;
  totalRounds: number;
  phase: string;
  updatedAt: number;
}
