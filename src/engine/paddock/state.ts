// Estado do paddock: criação sob demanda (saves antigos), gerador próprio, publicação e histórico.
import { DRIVERS } from '../../data/drivers';
import { PORTALS } from '../../data/portals';
import { Rng } from '../rng';
import type { Article, Career, PaddockState, PortalId } from '../types';

/** Limite do feed recente; as publicações importantes ficam no arquivo permanente. */
export const FEED_LIMIT = 220;
export const ARCHIVE_LIMIT = 450;
export const INTERVIEW_LIMIT = 160;
export const RUMOR_LIMIT = 220;

export function paddock(career: Career): PaddockState {
  if (!career.paddock) {
    career.paddock = {
      version: 1, rng: (career.rng ^ 0x5eed1e) >>> 0 || 7, seq: 0, articles: [], archive: [], rumors: [], conference: null, interviews: [],
      reputation: {}, relations: {}, meters: { pressure: 35, fans: 50, owners: 60, staff: 60, sponsors: 50 }, promises: [], rivalries: [],
      decisions: [], snap: null, followed: null,
    };
  }
  return career.paddock;
}

/** Gerador do paddock: separado do da carreira para não mudar os resultados da simulação. */
export function prng(career: Career): Rng { return new Rng(paddock(career).rng); }
export function saveRng(career: Career, rng: Rng) { paddock(career).rng = rng.state; }

export const dn = (id: string) => DRIVERS[id]?.name ?? id;
/** Sobrenome para manchetes, com partículas ("Giedo van der Garde" → "van der Garde"). */
export function surname(id: string): string {
  const w = dn(id).split(' ');
  let i = w.length - 1;
  while (i > 1 && /^(van|der|de|da|di|do|von|le|la)$/.test(w[i - 1])) i--;
  return w.slice(i).join(' ');
}

export function tn(career: Career, id: string): string {
  return career.teams[id]?.name ?? career.grid?.registry[id]?.names.slice(-1)[0]?.name ?? career.grid?.entrants.find((e) => e.id === id)?.name ?? id;
}
/** Nome curto para manchetes: sem patrocinador, motor ou sufixo ("Scuderia Ferrari" → "Ferrari"). */
export function tshort(career: Career, id: string): string {
  const full = tn(career, id);
  let n = full.replace(/^Scuderia /, '').replace(/ (F1 Team|Sport F1|DP World F1|Petronas|GP)$/, '');
  if (n !== 'Racing Point') n = n.replace(/ (Martini )?Racing$/, '');
  n = n.replace(/^Mercedes[- ]AMG$/, 'Mercedes').replace(/^McLaren (Mercedes|Honda)$/, 'McLaren');
  return n || full;
}

/** Dia do ano (1–365) da etapa: temporada começa em março e tem GPs a cada ~2 semanas. */
export function roundDay(round: number, total: number) {
  const span = Math.min(14, Math.floor(250 / Math.max(1, total)));
  return 70 + round * span;
}

export function articleDate(career: Career, round: number, offsetDays: number, seq: number) {
  const day = Math.max(5, Math.min(360, roundDay(round, career.calendar.length || 20) + offsetDays));
  const d = new Date(Date.UTC(career.year, 0, day));
  const minutes = 8 * 60 + ((seq * 47) % (14 * 60));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${career.year}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(Math.floor(minutes / 60))}:${p(minutes % 60)}`;
}

export interface PublishInput extends Omit<Article, 'id' | 'year' | 'date' | 'round'> {
  round?: number;
  /** Dias em relação ao GP (negativo = antes da corrida). */
  offset?: number;
}

/** Publica no feed (e no arquivo, se importante). */
export function publish(career: Career, a: PublishInput): Article {
  const p = paddock(career);
  p.seq += 1;
  const round = a.round ?? Math.max(0, career.round - 1);
  const art: Article = {
    id: `a${career.year}-${p.seq}`, portal: a.portal, kind: a.kind, category: a.category, headline: a.headline, sub: a.sub, body: a.body,
    year: career.year, round, date: articleDate(career, round, a.offset ?? 0, p.seq), drivers: [...new Set(a.drivers)], teams: [...new Set(a.teams)],
    importance: a.importance, event: a.event, rumor: a.rumor, image: a.image,
  };
  p.articles.unshift(art);
  if (p.articles.length > FEED_LIMIT) p.articles.length = FEED_LIMIT;
  if (art.importance >= 4) {
    p.archive.unshift(art);
    if (p.archive.length > ARCHIVE_LIMIT) p.archive.length = ARCHIVE_LIMIT;
  }
  return art;
}

/** Todas as publicações conhecidas (feed + arquivo), sem repetição, mais novas primeiro. */
export function allArticles(career: Career): Article[] {
  const p = paddock(career);
  const seen = new Set<string>();
  const out: Article[] = [];
  for (const a of [...p.articles, ...p.archive]) if (!seen.has(a.id)) { seen.add(a.id); out.push(a); }
  return out.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));
}

export function articlesAbout(career: Career, opts: { driver?: string; team?: string; portal?: PortalId }): Article[] {
  return allArticles(career).filter((a) =>
    (!opts.driver || a.drivers.includes(opts.driver)) && (!opts.team || a.teams.includes(opts.team)) && (!opts.portal || a.portal === opts.portal));
}

export function journalist(rng: Rng, portal: PortalId) { return rng.pick(PORTALS[portal].journalists); }
