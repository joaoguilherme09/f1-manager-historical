import { Rng } from './rng';
import type { Career } from './types';

// Saves paralelos: uma carreira alternativa é uma cópia profunda e independente.
// Nada é compartilhado por referência com o save de origem, então alterar a cópia
// (resultados, contratos, escalações, histórico) nunca afeta o original.

export const saveKind = (c: Career) => c.save?.kind ?? 'main';

export function cloneCareer(src: Career, slot: string, name?: string): Career {
  const copy = JSON.parse(JSON.stringify(src)) as Career;
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
  copy.id = new Rng(seed).id('c');
  copy.slot = slot;
  copy.name = (name?.trim() || `${src.name} (alternativa)`).slice(0, 40);
  copy.createdAt = Date.now();
  copy.updatedAt = Date.now();
  copy.save = { kind: 'alt', parentId: src.id, parentName: src.name, keepLineups: src.save?.keepLineups ?? false, edits: 0 };
  return copy;
}

export function renameCareer(c: Career, name: string): string | null {
  const n = name.trim();
  if (!n) return 'O nome não pode ficar vazio.';
  c.name = n.slice(0, 40);
  c.updatedAt = Date.now();
  return null;
}
