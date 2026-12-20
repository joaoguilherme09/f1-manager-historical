import { del, get, set } from 'idb-keyval';
import type { Career } from '../engine/types';

export interface SlotMeta {
  slot: string;
  name: string;
  team: string;
  teamColor: string;
  year: number;
  round: number;
  totalRounds: number;
  difficulty: string;
  updatedAt: number;
  phase: string;
  /** 'main' = carreira principal; 'alt' = carreira alternativa (ausente em saves antigos). */
  kind?: 'main' | 'alt';
  parentName?: string;
}

export const SLOTS = Array.from({ length: 10 }, (_, i) => `slot${i + 1}`);

export function metaOf(c: Career): SlotMeta {
  const t = c.teams[c.playerTeamId];
  return {
    slot: c.slot, name: c.name, team: t?.name ?? '', teamColor: t?.color ?? '#e10600', year: c.year, round: c.round,
    totalRounds: c.calendar.length, difficulty: c.difficulty, updatedAt: c.updatedAt, phase: c.phase,
    kind: c.save?.kind ?? 'main', parentName: c.save?.parentName,
  };
}

// --- armazenamento local (IndexedDB, com fallback para localStorage) ---
export async function kvSet(key: string, value: unknown) {
  try { await set(key, value); } catch { localStorage.setItem(key, JSON.stringify(value)); }
}
export async function kvGet<T>(key: string): Promise<T | undefined> {
  try { const v = await get<T>(key); if (v !== undefined) return v; } catch { /* ignore */ }
  const raw = localStorage.getItem(key);
  return raw ? (JSON.parse(raw) as T) : undefined;
}
export async function kvDel(key: string) {
  try { await del(key); } catch { /* ignore */ }
  localStorage.removeItem(key);
}

export async function saveLocal(c: Career) {
  await kvSet(`f1m:career:${c.slot}`, c);
  await kvSet(`f1m:meta:${c.slot}`, metaOf(c));
}
export async function loadLocal(slot: string) { return kvGet<Career>(`f1m:career:${slot}`); }
export async function deleteLocal(slot: string) { await kvDel(`f1m:career:${slot}`); await kvDel(`f1m:meta:${slot}`); }
export async function listLocal(): Promise<SlotMeta[]> {
  const out: SlotMeta[] = [];
  for (const s of SLOTS) { const m = await kvGet<SlotMeta>(`f1m:meta:${s}`); if (m) out.push(m); }
  return out;
}

// --- Código da Nuvem ---
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function generateCode() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => ALPHA[b % ALPHA.length]).join('');
  return chars.match(/.{4}/g)!.join('-');
}
export function getCloudCode() {
  let c = localStorage.getItem('f1m.cloudCode');
  if (!c) { c = generateCode(); localStorage.setItem('f1m.cloudCode', c); }
  return c;
}
export function setCloudCode(code: string) { localStorage.setItem('f1m.cloudCode', code.toUpperCase().trim()); }
export const validCode = (code: string) => /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/.test(code.toUpperCase().trim());

// --- Nuvem (função serverless /api/saves) ---
async function api(method: string, params: Record<string, string>, body?: unknown) {
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`/api/saves${method === 'PUT' ? '' : `?${qs}`}`, {
    method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined,
  });
  const ct = r.headers.get('content-type') ?? '';
  if (!ct.includes('application/json')) throw new Error('Nuvem indisponível neste ambiente.');
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? `Erro ${r.status}`);
  return j;
}

export async function cloudList(code: string): Promise<SlotMeta[]> { return (await api('GET', { code })).slots; }
export async function cloudLoad(code: string, slot: string): Promise<Career> { return (await api('GET', { code, slot })).data; }
export async function cloudSave(code: string, c: Career) { return api('PUT', {}, { code, slot: c.slot, meta: metaOf(c), data: c }); }
export async function cloudDelete(code: string, slot: string) { return api('DELETE', { code, slot }); }

// --- Saves paralelos ---
/** Espaços ocupados neste aparelho ou na nuvem. */
export async function usedSlots(code: string): Promise<string[]> {
  const l = (await listLocal()).map((m) => m.slot);
  let c: string[] = [];
  try { c = (await cloudList(code)).map((m) => m.slot); } catch { /* offline */ }
  return [...new Set([...l, ...c])];
}

/** Grava a carreira no aparelho e tenta enviar para a nuvem. */
export async function storeCareer(code: string, c: Career) {
  await saveLocal(c);
  try { await cloudSave(code, c); } catch { /* fica só no aparelho */ }
}
