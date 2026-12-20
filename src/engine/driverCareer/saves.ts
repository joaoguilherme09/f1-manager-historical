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

/** Prepara um save carregado: versão, campos novos e registro dos pilotos na base. */
export function prepareLoaded(dc: DriverCareer): DriverCareer {
  if (dc.mode !== 'driver') throw new Error('Este arquivo não é uma carreira de piloto.');
  if (dc.version !== DC_VERSION) dc.version = DC_VERSION;
  dc.nextSeries ??= null;
  dc.evolution ??= [];
  dc.news ??= [];
  registerDriverCareer(dc);
  return dc;
}

export function dcStore(kv: KV) {
  return {
    async list(): Promise<DCSlotMeta[]> {
      const out: DCSlotMeta[] = [];
      for (const s of DC_SLOTS) { const m = await kv.get<DCSlotMeta>(META(s)); if (m) out.push(m); }
      return out.sort((a, b) => b.updatedAt - a.updatedAt);
    },
    async freeSlot(): Promise<string | null> {
      for (const s of DC_SLOTS) if (!(await kv.get(META(s)))) return s;
      return null;
    },
    async save(dc: DriverCareer) {
      if (!DC_SLOTS.includes(dc.slot)) throw new Error('Espaço de save inválido.');
      const cur = await kv.get<DCSlotMeta>(META(dc.slot));
      if (cur && cur.id !== dc.id) throw new Error(`O espaço ${dc.slot} pertence a outra carreira ("${cur.name}").`);
      dc.updatedAt = Date.now();
      await kv.set(CAREER(dc.slot), JSON.parse(JSON.stringify(dc)));
      await kv.set(META(dc.slot), dcMeta(dc));
    },
    async load(slot: string): Promise<DriverCareer> {
      const dc = await kv.get<DriverCareer>(CAREER(slot));
      if (!dc) throw new Error('Carreira não encontrada.');
      return prepareLoaded(JSON.parse(JSON.stringify(dc)));
    },
    async remove(slot: string) { await kv.del(CAREER(slot)); await kv.del(META(slot)); },
  };
}

/** Backup em JSON (para levar a outro aparelho). */
export const exportDC = (dc: DriverCareer) => JSON.stringify(dc);

/** Importa um backup num espaço livre, com novo id (nunca substitui outra carreira). */
export function importDC(json: string, slot: string, newId: string): DriverCareer {
  const dc = JSON.parse(json) as DriverCareer;
  dc.slot = slot;
  dc.id = newId;
  dc.updatedAt = Date.now();
  return prepareLoaded(dc);
}
