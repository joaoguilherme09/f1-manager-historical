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

export function dcMeta(dc: DriverCareer): DCSlotMeta {
  const c = dc.category === 'F1' ? dc.world : dc.series;
  const tid = dc.contract?.teamId ?? '';
  return {
    slot: dc.slot, id: dc.id, name: dc.name, driver: fullName(dc.player), nat: dc.player.nat, number: dc.player.number, look: { ...dc.player.look },
    category: dc.category === 'F1' ? 'Fórmula 1' : seriesName(dc.year), team: dc.contract?.teamName ?? 'Sem equipe',
    teamColor: c?.teams[tid]?.color ?? feederTeam(tid)?.color ?? '#e10600', year: dc.year, round: c?.round ?? 0, totalRounds: c?.calendar.length ?? 0,
    phase: dc.phase, updatedAt: dc.updatedAt,
  };
}

/** Armazenamento chave-valor (IndexedDB no navegador, memória nos testes). */
export interface KV {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
}

const CAREER = (slot: string) => `f1m:dc:career:${slot}`;
const META = (slot: string) => `f1m:dc:meta:${slot}`;
