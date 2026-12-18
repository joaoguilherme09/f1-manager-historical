// Geração de notícias: transforma um acontecimento da simulação em publicações de vários portais.
// Cada portal tem um ângulo próprio (cobertura geral, estratégia, mercado, polêmica, fofoca,
// comunicado). O humor está só na forma de escrever: nomes, posições, números e contratos vêm
// sempre do acontecimento real.
import { PORTALS } from '../../data/portals';
import { SUPPLIER_NAME } from '../../data/regulations';
import { getTrack } from '../../data/tracks';
import { PART_NAME } from '../car';
import type { Rng } from '../rng';
import type { Article, ArticleKind, Career, EngineSupplier, PaddockCategory, PartId, PortalId, Rivalry } from '../types';
import { findRivalry } from './rivalries';
import { dn, publish, surname, tn, tshort } from './state';

// ---------- Acontecimentos ----------
export type PEvent =
  | { k: 'vitoria'; d: string; t: string; gp: string; track: string; grid: number; stops: number; second?: string; third?: string; gap: string; first: boolean; teamFirst: boolean; underdog: boolean; leader: string; leaderPts: number; contractEnd: number; rain: boolean }
  | { k: 'podio-surpresa'; d: string; t: string; gp: string; track: string; pos: number; carRank: number }
  | { k: 'quebra'; d: string; t: string; gp: string; track: string; reason: string; engine: EngineSupplier; wasLeading: boolean }
  | { k: 'rodada'; d: string; t: string; gp: string; track: string }
  | { k: 'incidente'; a: string; b: string; ta: string; tb: string; gp: string; track: string; penalized?: string }
  | { k: 'ordem'; d: string; mate: string; t: string; gp: string; track: string }
  | { k: 'sequencia-ruim'; t: string; n: number; gp: string; carRank: number; drivers: string[] }
  | { k: 'lider'; d: string; t: string; prev: string | null; pts: number; gap: number; gp: string }
  | { k: 'campeao'; d: string; t: string; pts: number; margin: number; second: string; cTeam: string; cPts: number; year: number; titles: number }
  | { k: 'transferencia'; d: string; from: string | null; to: string; season: number; now: boolean; salary: number }
  | { k: 'renovacao'; d: string; t: string; until: number }
  | { k: 'dispensa'; d: string; t: string }
  | { k: 'aposentadoria'; d: string; lastTeam: string | null; starts: number; wins: number; titles: number; age: number }
  | { k: 'estreante'; d: string; t: string; age: number }
  | { k: 'motor'; t: string; s: EngineSupplier; prev: EngineSupplier; change: boolean; start: number; end: number; rel: number }
  | { k: 'motor-vigencia'; t: string; s: EngineSupplier; prev: EngineSupplier }
  | { k: 'equipe'; stage: 'interesse' | 'candidatura' | 'aprovada' | 'rejeitada' | 'adiada' | 'retirada' | 'estreia' | 'venda' | 'saida' | 'compra'; company: string; team: string; teamId?: string; target?: string; debut: number; kindLabel: string; reason?: string }
  | { k: 'atualizacao'; t: string; part: PartId; gain: number; parts: number; carRank: number }
  | { k: 'financas'; t: string; balance: number }
  | { k: 'regulamento'; year: number; notes: string[]; forYear: number }
  | { k: 'decisao'; title: string; text: string; approved: boolean; yes: number; no: number; effectYear: number }
  | { k: 'pauta'; title: string; text: string; effectYear: number }
  | { k: 'pretemporada'; fav: string; second: string; last: string; player: string; playerRank: number; teams: number }
  | { k: 'lancamento'; t: string; chassis: string }
  | { k: 'promessa'; t: string; kept: boolean; what: string }
  | { k: 'rivalidade'; r: Rivalry; mode: 'nova' | 'escalada' | 'reacende' };

// ---------- Utilidades de texto ----------
const pick = <T,>(rng: Rng, xs: T[]) => rng.pick(xs);
const ord = (n: number) => `${n}º`;
const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

interface Piece { portal: PortalId; kind: ArticleKind; category: PaddockCategory; headline: string; sub?: string; body: string; offset?: number }

/** Contexto histórico: lembra uma rivalidade antiga entre os envolvidos (memória do paddock). */
function memory(career: Career, a: string, b?: string): string {
  if (!b) return '';
  const r = findRivalry(career, a, b);
  if (!r || r.since >= career.year || r.events.length < 2) return '';
  return ` O episódio reacende a rivalidade que começou em ${r.since} (${r.cause.toLowerCase()}).`;
}

function trackImg(track: string): Article['image'] { return getTrack(track) ? { kind: 'track', ref: track } : undefined; }
