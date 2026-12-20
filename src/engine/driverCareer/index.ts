// ===== Driver Career (Modo Carreira de Piloto) — versão 1.0 =====
// Fachada do modo: criação, escolha de equipe, fins de semana, fim de temporada, propostas e
// progressão. As fases futuras (treinos, mercado, paddock, F3, legado) entram como novos módulos
// que leem/escrevem o DriverCareer (campo `ext` para dados próprios) sem refazer este fluxo.
import { DRIVERS } from '../../data/drivers';
import { feederDate, feederTeam, seriesName, type FeederCalendarEntry } from '../../data/feeder';
import { SEASONS } from '../../data/seasons';
import { getTrack } from '../../data/tracks';
import { closeSeason, standings } from '../career';
import { beginWeekend } from '../flow';
import { ratingsOf, teamDrivers } from '../people';
import { Rng } from '../rng';
import type { Difficulty } from '../types';
import { cloneAttrs, overallOf } from './attributes';
import { PLAYER_ID, fullName, makePlayer, registerDriverCareer, syncPlayer, type DCDriverInput } from './driver';
import { evolveAfterRound, evolveSeasonEnd } from './evolution';
import { f1Offers, f1Renewal, feederOffers, seasonRecord } from './offers';
import { carCompetitiveness, createSeries, expectedSeriesOrder, fillSeries, nextSeries, seatInSeries } from './series';
import { addRound, closeStatsSeason, emptyStats, playerStanding, roundRecord } from './stats';
import type { DCNews, DCOffer, DriverCareer } from './types';
import {
  beginFeederWeekend, f1Sessions, feederEventResult, feederSessions, runF1Session, runFeederPractice, runFeederQuali, runFeederRace,
  type SessionInfo,
} from './weekend';
import { advanceWorld, createWorld, finishWorldSeason, renewF1, signF1, syncWorld, worldHasNext } from './world';

export const DC_VERSION = 1;

export function dcNews(dc: DriverCareer, kind: DCNews['kind'], text: string) {
  dc.news.unshift({ year: dc.year, round: dc.series?.round ?? dc.world.round, kind, text });
  if (dc.news.length > 60) dc.news.length = 60;
}

const rngOf = (dc: DriverCareer) => new Rng(dc.rng);
const commit = (dc: DriverCareer, rng: Rng) => { dc.rng = rng.state; };

// ---------- Criação ----------
export interface NewDriverCareerOpts {
  name: string;
  year: number;
  difficulty: Difficulty;
  slot: string;
  driver: DCDriverInput;
}

/** Cria o piloto, o universo da F1 e a temporada da categoria de base (com vagas abertas). */
export function prepareDriverCareer(o: NewDriverCareerOpts): DriverCareer {
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
  const rng = new Rng(seed);
  const player = makePlayer(o.driver, o.year);
  const world = createWorld(o.year, o.difficulty);
  const dc: DriverCareer = {
    version: DC_VERSION, mode: 'driver', id: rng.id('dc'), slot: o.slot, name: (o.name.trim() || `Carreira de ${fullName(player)}`).slice(0, 40),
    createdAt: Date.now(), updatedAt: Date.now(), difficulty: o.difficulty, startYear: o.year, year: o.year, category: 'F2', phase: 'setup',
    player, contract: null, series: null, nextSeries: null, world, weekend: null, rounds: [], seasons: [],
    stats: { total: emptyStats(), byCategory: {} }, evolution: [], offers: [], news: [], rng: 0,
  };
  registerDriverCareer(dc);
  dc.series = createSeries(o.year, o.difficulty, world, rng, 5);
  commit(dc, rng);
  return dc;
}

export interface TeamChoice {
  teamId: string;
  name: string;
  short: string;
  nat: string;
  color: string;
  color2: string;
  drivers: { id: string; name: string; overall: number }[];
  free: number;
  competitiveness: number;
  /** Posição esperada entre as equipes (desempenho estimado). */
  expected: number;
  /** Posição na temporada anterior (null quando não há dado). */
  lastPos: number | null;
}

/** Equipes da categoria com o que o jogador precisa para escolher. */
export function teamChoices(dc: DriverCareer): TeamChoice[] {
  const s = dc.series!;
  const order = expectedSeriesOrder(s);
  return s.teamOrder.map((t) => {
    const team = s.teams[t];
    const ds = teamDrivers(s, t);
    return {
      teamId: t, name: team.name, short: team.short, nat: feederTeam(t)?.nat ?? '', color: team.color, color2: team.color2,
      drivers: ds.map((d) => ({ id: d, name: d === PLAYER_ID ? fullName(dc.player) : DRIVERS[d]?.name ?? d, overall: ratingsOf(s, d).overall })),
      free: 2 - ds.length, competitiveness: carCompetitiveness(s, t), expected: order.indexOf(t) + 1, lastPos: team.lastConstructorPos || null,
    };
  });
}

/** Ocupa a vaga livre escolhida (nunca tira um piloto com contrato) e começa a temporada. */
export function chooseTeam(dc: DriverCareer, teamId: string): string | null {
  const s = dc.series;
  if (!s || dc.phase !== 'setup') return 'A escolha de equipe não está disponível agora.';
  if (!s.teams[teamId]) return 'Equipe inexistente nesta temporada.';
  if (!seatInSeries(s, PLAYER_ID, teamId, dc.year)) return 'Esta equipe não tem vaga livre.';
  s.playerTeamId = teamId;
  const rng = rngOf(dc);
  fillSeries(s, rng);
  s.teamOrder = expectedSeriesOrder(s);
  commit(dc, rng);
  dc.contract = { category: 'F2', teamId, teamName: s.teams[teamId].name, startYear: dc.year, endYear: dc.year, salary: 0, role: 'titular' };
  dc.phase = 'season';
  dcNews(dc, 'contract', `${fullName(dc.player)} assina com a ${s.teams[teamId].name} para a temporada ${dc.year} da ${seriesName(dc.year)}.`);
  return null;
}

// ---------- Temporada ----------
export interface NextEvent { round: number; total: number; gp: string; track: string; trackName: string; flag: string; date: Date; category: string }

/** Próxima etapa (null quando a temporada acabou). */
export function nextEvent(dc: DriverCareer): NextEvent | null {
  if (dc.category === 'F1') {
    const w = dc.world, ev = w.calendar[w.round];
    if (!ev || w.phase !== 'season') return null;
    const t = getTrack(ev.track);
    return { round: w.round, total: w.calendar.length, gp: ev.gp, track: ev.track, trackName: t.name, flag: t.flag, date: feederDate(w.year, w.round), category: 'Fórmula 1' };
  }
  const s = dc.series;
  const ev = s?.calendar[s.round] as FeederCalendarEntry | undefined;
  if (!s || !ev) return null;
  const t = getTrack(ev.track);
  return { round: s.round, total: s.calendar.length, gp: ev.gp, track: ev.track, trackName: t.name, flag: t.flag, date: feederDate(s.year, ev.f1Round), category: seriesName(s.year) };
}

/** Data estimada de qualquer etapa do calendário atual. */
export function eventDate(dc: DriverCareer, round: number) {
  if (dc.category === 'F1') return feederDate(dc.world.year, round);
  const ev = dc.series?.calendar[round] as FeederCalendarEntry | undefined;
  return feederDate(dc.year, ev?.f1Round ?? round);
}

export const sessions = (dc: DriverCareer): SessionInfo[] => (dc.category === 'F1' ? f1Sessions(dc) : feederSessions(dc));

function completeFeederRound(dc: DriverCareer) {
  const s = dc.series!, w = dc.weekend!;
  const ev = feederEventResult(s, w);
  s.results.push(ev);
  s.round += 1;
  s.teamOrder = standings(s).constructors.map((c) => c.t);
  const rec = roundRecord(dc, ev, w.races.map((r) => ({ label: r.label, kind: r.kind, rows: r.results })), s);
  addRound(dc, rec);
  evolveAfterRound(dc, rec);
  dc.weekend = null;
  syncWorld(dc.world, s.round / s.calendar.length); // a F1 do universo anda junto
  const best = rec.sessions.filter((x) => x.kind !== 'quali' && x.pos).sort((a, b) => a.pos! - b.pos!)[0];
  dcNews(dc, best?.pos === 1 ? 'good' : 'race', `${ev.gp}: ${best ? `melhor resultado ${best.pos}º (${best.label.toLowerCase()})` : 'sem resultado'} · ${rec.points} pts · ${rec.champPos}º no campeonato.`);
  if (s.round >= s.calendar.length) { dc.phase = 'seasonEnd'; dcNews(dc, 'info', `Fim da temporada ${dc.year}. Confira o resumo e as propostas.`); }
}

function completeF1Round(dc: DriverCareer) {
  const w = dc.world;
  const ev = w.results[w.results.length - 1];
  const rec = roundRecord(dc, ev, [...(ev.sprint ? [{ label: 'Sprint', kind: 'sprint' as const, rows: ev.sprint }] : []), { label: 'Grande Prêmio', kind: 'race', rows: ev.race }], w);
  addRound(dc, rec);
  evolveAfterRound(dc, rec);
  dcNews(dc, rec.sessions.some((x) => x.pos === 1 && x.kind !== 'quali') ? 'good' : 'race', `${ev.gp}: ${rec.sessions.filter((x) => x.kind !== 'quali').map((x) => `${x.label} ${x.pos ? `${x.pos}º` : x.status}`).join(' · ')} · ${rec.champPos}º no Mundial.`);
  if (w.round >= w.calendar.length) { dc.phase = 'seasonEnd'; dcNews(dc, 'info', `Fim da temporada ${dc.year} da Fórmula 1.`); }
}

/** Abre o fim de semana sem disputar sessão (para escolher o programa do treino). */
export function openWeekend(dc: DriverCareer): string | null {
  if (dc.phase !== 'season') return 'A temporada não está em andamento.';
  return dc.category === 'F1' ? beginWeekend(dc.world) : beginFeederWeekend(dc);
}

/** Executa a próxima sessão da etapa. `done` = etapa encerrada. */
export function runNextSession(dc: DriverCareer): { done: boolean; error?: string } {
  if (dc.phase !== 'season') return { done: false, error: 'A temporada não está em andamento.' };
  if (dc.category === 'F1') {
    const r = runF1Session(dc);
    if (r.done) completeF1Round(dc);
    return r;
  }
  const err = beginFeederWeekend(dc);
  if (err) return { done: false, error: err };
  const w = dc.weekend!;
  if (!w.base.practice.done) { runFeederPractice(dc); return { done: false }; }
  if (!w.qualiDone) { runFeederQuali(dc); return { done: false }; }
  if (runFeederRace(dc)) { completeFeederRound(dc); return { done: true }; }
  return { done: false };
}

/** Simula a etapa inteira (todas as sessões restantes). */
export function simulateRound(dc: DriverCareer): string | null {
  let guard = 0;
  while (guard++ < 10) {
    const r = runNextSession(dc);
    if (r.error) return r.error;
    if (r.done) return null;
  }
  return 'A etapa não terminou.';
}

// ---------- Fim de temporada ----------
/** Encerra a temporada: resumo, evolução final, estatísticas e oportunidades. */
export function endSeason(dc: DriverCareer): string | null {
  if (dc.phase !== 'seasonEnd') return 'A temporada ainda não terminou.';
  if (dc.seasons.some((s) => s.year === dc.year && s.category === dc.category)) return null;
  const rng = rngOf(dc);
  const c = dc.category === 'F1' ? dc.world : dc.series!;
  if (dc.category === 'F1') { if (!dc.world.history.some((h) => h.year === dc.year)) closeSeason(dc.world); }
  else {
    finishWorldSeason(dc.world);
    standings(c).constructors.forEach((x, i) => { if (c.teams[x.t]) c.teams[x.t].lastConstructorPos = i + 1; });
  }
  const pre = seasonRecord(dc, c);
  const beat = !!pre.teammate && pre.points > pre.teammate.points;
  evolveSeasonEnd(dc, pre.champPos, pre.field, beat);
  const rec = seasonRecord(dc, c); // com a evolução final
  dc.seasons.push(rec);
  closeStatsSeason(dc, dc.category, rec.champPos);
  dcNews(dc, rec.champPos === 1 ? 'good' : 'info', `${rec.series} ${dc.year}: ${rec.champPos}º lugar com ${rec.points} pontos.${rec.champPos === 1 ? ' CAMPEÃO!' : ''}`);

  dc.offers = [];
  if (!worldHasNext(dc.world)) {
    dc.phase = 'finished';
    dcNews(dc, 'info', 'Fim da Era Histórica 2010–2021: a carreira chega ao último ano disponível no jogo.');
    commit(dc, rng);
    return null;
  }
  const offers: DCOffer[] = [];
  if (dc.category === 'F1') {
    const renew = f1Renewal(dc, rec, rng);
    if (renew) offers.push(renew);
    offers.push(...f1Offers(dc, rec, rng));
    if (!offers.length) {
      dc.nextSeries = nextSeries(null, dc.year + 1, dc.difficulty, dc.world, rng);
      offers.push(...feederOffers(dc, rec, dc.nextSeries, rng).map((o) => ({ ...o, note: 'Sem vaga na F1: volta à categoria de base para se reerguer.' })));
    }
  } else {
    dc.nextSeries = nextSeries(dc.series, dc.year + 1, dc.difficulty, dc.world, rng, dc.contract?.teamId ?? null);
    offers.push(...f1Offers(dc, rec, rng));
    offers.push(...feederOffers(dc, rec, dc.nextSeries, rng));
  }
  dc.offers = offers;
  for (const o of offers) if (o.kind !== 'renovacao') dcNews(dc, 'contract', `Proposta: ${o.teamName} (${o.category}) — ${o.seat}.`);
  commit(dc, rng);
  return null;
}

/** Aceita uma proposta e vira para a próxima temporada. */
export function acceptOffer(dc: DriverCareer, offerId: string): string | null {
  if (dc.phase !== 'seasonEnd') return 'Nenhuma proposta pendente.';
  if (!dc.seasons.some((s) => s.year === dc.year)) return 'Encerre a temporada antes.';
  const o = dc.offers.find((x) => x.id === offerId);
  if (!o) return 'Proposta não encontrada.';
  const Y = dc.year + 1;
  const rng = rngOf(dc);
  if (o.category === 'F1') {
    if (o.kind === 'renovacao') { if (dc.contract!.endYear < Y) renewF1(dc.world, o.years, o.salary); }
    else signF1(dc.world, o.teamId, o.years, o.salary, o.replaces ?? null);
    advanceWorld(dc.world, o.teamId);
    const endYear = o.kind === 'renovacao' && dc.contract!.endYear >= Y ? dc.contract!.endYear : dc.year + o.years;
    dc.world.drivers[PLAYER_ID].contractEnd = endYear;
    dc.contract = { category: 'F1', teamId: o.teamId, teamName: dc.world.teams[o.teamId]?.name ?? o.teamName, startYear: o.kind === 'renovacao' ? dc.contract!.startYear : Y, endYear, salary: o.salary, role: 'titular' };
    if (dc.category !== 'F1') dcNews(dc, 'good', `${fullName(dc.player)} chega à Fórmula 1 pela ${o.teamName}!`);
    dc.category = 'F1';
    dc.series = null;
    dc.nextSeries = null;
  } else {
    advanceWorld(dc.world, null);
    const s = dc.nextSeries ?? nextSeries(dc.series, Y, dc.difficulty, dc.world, rng);
    // quem subiu para a F1 na virada do universo deixa a categoria
    for (const st of Object.values(s.drivers)) if (st.id !== PLAYER_ID && dc.world.drivers[st.id]?.teamId) st.teamId = null;
    if (!seatInSeries(s, PLAYER_ID, o.teamId, Y)) { commit(dc, rng); return 'A vaga desta equipe não está mais disponível.'; }
    s.playerTeamId = o.teamId;
    fillSeries(s, rng);
    s.teamOrder = expectedSeriesOrder(s);
    s.customDrivers = (s.customDrivers ?? []).filter((d) => s.drivers[d.id]?.teamId);
    dc.contract = { category: 'F2', teamId: o.teamId, teamName: s.teams[o.teamId].name, startYear: o.kind === 'renovacao' && dc.category === 'F2' ? dc.contract!.startYear : Y, endYear: Y, salary: 0, role: 'titular' };
    dc.category = 'F2';
    dc.series = s;
    dc.nextSeries = null;
    registerDriverCareer(dc);
  }
  dc.year = Y;
  dc.phase = 'season';
  dc.rounds = [];
  dc.offers = [];
  dc.weekend = null;
  dc.player.seasonStart = cloneAttrs(dc.player.attrs);
  syncPlayer(dc);
  dcNews(dc, 'contract', `Temporada ${Y}: ${dc.contract.teamName} (${dc.category === 'F1' ? 'Fórmula 1' : seriesName(Y)}).`);
  commit(dc, rng);
  return null;
}

// ---------- Leitura ----------
export function championshipPosition(dc: DriverCareer) {
  return playerStanding(dc.category === 'F1' ? dc.world : dc.series!);
}

export const playerOverall = (dc: DriverCareer) => overallOf(dc.player.attrs);

export const yearsAvailable = () => Object.keys(SEASONS).map(Number).filter((y) => y < 2021).sort((a, b) => a - b);

export type { DriverCareer } from './types';
