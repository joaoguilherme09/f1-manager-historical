// ===== Paddock e imprensa =====
// Orquestra os módulos do paddock nos momentos do calendário: depois de cada GP, no fim da
// temporada e na pré-temporada. Tudo parte de acontecimentos reais da simulação:
//   detect.ts (acontecimentos) → news.ts (publicações por portal) → rumors.ts (rumores)
//   interviews.ts (coletivas e declarações) → reputation.ts / rivalries.ts (consequências)
// O paddock tem gerador aleatório próprio: ligar a imprensa não altera os resultados das corridas.
import { LAST_YEAR } from '../../data/seasons';
import { standings } from '../career';
import { gridState, openSlots, setGridRules, GRID_LIMITS } from '../grid';
import type { Rng } from '../rng';
import type { Career, PaddockDecision, PressMoment, TeamState, WeekendState } from '../types';
import { buildSnap, carRanks, diffEvents, raceEvents, regulationEvent, seasonStartEvents } from './detect';
import { aiVoices, openConference } from './interviews';
import { cover, type PEvent } from './news';
import { adjustMeter, adjustRelation, adjustRep, seasonDecay } from './reputation';
import { bumpRivalry, coolRivalries, seasonCoolRivalries, type BumpResult } from './rivalries';
import { rumorTick, settleRumors, techRumor } from './rumors';
import { paddock, prng, saveRng, surname, tshort } from './state';

export { paddock } from './state';

/** Piloto criado pelo jogador que está no grid como titular (dá entrevistas como piloto). */
export function playerDriver(career: Career): string | null {
  const d = career.customDrivers?.find((x) => career.drivers[x.id]?.teamId);
  return d?.id ?? null;
}

function coverAll(career: Career, evs: PEvent[], rng: Rng, opts: { round?: number; offset?: number } = {}) {
  for (const e of evs) cover(career, e, rng, opts);
}

function rivalryNews(career: Career, bumps: (BumpResult | null)[], rng: Rng) {
  for (const b of bumps) {
    if (!b) continue;
    const mode = b.created ? 'nova' : b.reignited ? 'reacende' : b.escalated ? 'escalada' : null;
    if (mode) cover(career, { k: 'rivalidade', r: b.rivalry, mode }, rng);
  }
}

// ---------- Depois de cada GP ----------
export function paddockAfterRace(career: Career, w: WeekendState | null) {
  const p = paddock(career);
  const rng = prng(career);
  const res = career.results[career.results.length - 1];
  if (!res) return;
  const snap = p.snap ?? buildSnap(career);
  const evs = raceEvents(career, res, w, snap.leader);
  const bumps: (BumpResult | null)[] = [];

  // consequências esportivas: rivalidades e reputação
  const table = standings(career).drivers.map((x) => x.d);
  for (const e of evs) {
    if (e.k === 'incidente') {
      const same = career.drivers[e.a]?.teamId === career.drivers[e.b]?.teamId;
      // toque entre adversários diretos na tabela pesa mais (disputam a mesma coisa)
      const ia = table.indexOf(e.a), ib = table.indexOf(e.b);
      const direct = ia >= 0 && ib >= 0 && Math.abs(ia - ib) <= 3 && Math.min(ia, ib) < 10;
      bumps.push(bumpRivalry(career, same ? 'companheiros' : 'pilotos', e.a, e.b, (same ? 22 : 16) + (e.penalized ? 6 : 0) + (direct ? 10 : 0), `Toque no ${e.gp}`, `Toque entre ${surname(e.a)} e ${surname(e.b)} no ${e.gp}.`));
    }
    if (e.k === 'ordem') bumps.push(bumpRivalry(career, 'companheiros', e.d, e.mate, 25, `Ordem de equipe ignorada no ${e.gp}`, `${surname(e.d)} ignora a ordem de equipe no ${e.gp}.`));
  }
  // disputas apertadas: companheiros lado a lado e briga pelo título na reta final
  const race = res.race;
  for (const t of career.teamOrder) {
    const pair = race.filter((r) => r.t === t && r.pos);
    if (pair.length === 2 && Math.abs(pair[0].pos! - pair[1].pos!) === 1 && Math.min(pair[0].pos!, pair[1].pos!) <= 6) {
      bumps.push(bumpRivalry(career, 'companheiros', pair[0].d, pair[1].d, 3, 'Disputa interna por posições', `${surname(pair[0].d)} e ${surname(pair[1].d)} terminam colados no ${res.gp}.`));
    }
  }
  const st = standings(career);
  const n = career.calendar.length;
  if (career.round >= n * 0.6 && st.drivers.length >= 2 && st.drivers[0].pts - st.drivers[1].pts <= 15 && st.drivers[0].pts > 0) {
    const [a, b] = st.drivers;
    bumps.push(bumpRivalry(career, a.t === b.t ? 'companheiros' : 'pilotos', a.d, b.d, 6, 'Briga direta pelo título', `${surname(a.d)} e ${surname(b.d)} separados por ${a.pts - b.pts} pontos.`));
    if (a.t !== b.t && career.round >= n * 0.75) bumps.push(bumpRivalry(career, 'equipes', a.t, b.t, 4, 'Disputa pelo campeonato', `${tshort(career, a.t)} e ${tshort(career, b.t)} brigam pelo título.`));
  }
  const cst = st.constructors;
  if (career.round >= n * 0.5 && cst.length >= 2 && cst[0].pts - cst[1].pts <= 25) {
    const ea = career.teams[cst[0].t]?.engine, eb = career.teams[cst[1].t]?.engine;
    if (ea && eb && ea !== eb && career.teams[cst[0].t].works && career.teams[cst[1].t].works) bumps.push(bumpRivalry(career, 'fabricantes', ea, eb, 3, 'Duelo de fábricas pelo título', `${ea} e ${eb} disputam o Mundial de Construtores.`));
  }
  for (const r of race) {
    if (r.pos === 1) { adjustRep(career, `d:${r.d}`, 2); adjustRep(career, `t:${r.t}`, 1.5); }
    else if (r.pos && r.pos <= 3) { adjustRep(career, `d:${r.d}`, 1); adjustRep(career, `t:${r.t}`, 0.5); }
    else if (r.status === 'DNF' && r.reason === 'Acidente') adjustRep(career, `d:${r.d}`, -0.5);
  }
  playerMeters(career);

  // publicações da corrida (limitadas para não inundar o feed)
  const keep: PEvent[] = [];
  const count: Record<string, number> = {};
  const max: Record<string, number> = { incidente: 2, 'podio-surpresa': 1, quebra: 2, 'sequencia-ruim': 2 };
  for (const e of evs) {
    count[e.k] = (count[e.k] ?? 0) + 1;
    if (count[e.k] <= (max[e.k] ?? 1)) keep.push(e);
  }
  coverAll(career, keep, rng);

  // mercado, motores, grid, desenvolvimento e finanças desde o último GP
  const diffs = diffEvents(career, snap);
  coverAll(career, diffs, rng);
  for (const d of diffs) if (d.k === 'atualizacao' && d.gain >= 3) techRumor(career, d.t, rng);

  politics(career, rng);
  settlePromises(career, rng);
  settleRumors(career, 'gp');
  rumorTick(career, rng);
  coolRivalries(career);
  rivalryNews(career, bumps, rng);

  // equipes da IA falam com a imprensa
  aiVoices(career, rng, {
    winnerTeam: race.find((r) => r.pos === 1)?.t,
    slumps: keep.filter((e) => e.k === 'sequencia-ruim').map((e) => (e as { t: string }).t),
    incidents: keep.filter((e) => e.k === 'incidente').map((e) => [(e as { a: string }).a, (e as { b: string }).b] as [string, string]),
  });

  playerPress(career, keep, diffs, rng);
  p.snap = buildSnap(career);
  saveRng(career, rng);
}

/** Indicadores do jogador reagem ao resultado (efeito gradual). */
function playerMeters(career: Career) {
  const res = career.results[career.results.length - 1];
  const pt = career.playerTeamId;
  const mine = res.race.filter((r) => r.t === pt);
  const best = mine.filter((r) => r.pos).sort((a, b) => a.pos! - b.pos!)[0]?.pos ?? 99;
  const pts = mine.reduce((a, r) => a + r.pts, 0);
  const expected = (carRanks(career)[pt] ?? 10) <= 6;
  if (best === 1) { adjustMeter(career, 'pressure', -4); adjustMeter(career, 'fans', 3); adjustMeter(career, 'sponsors', 2); adjustRep(career, 'chefe', 1.5); }
  else if (best <= 3) { adjustMeter(career, 'pressure', -2); adjustMeter(career, 'fans', 1.5); adjustMeter(career, 'sponsors', 1); adjustRep(career, 'chefe', 0.5); }
  else if (pts > 0) adjustMeter(career, 'pressure', -1);
  else { adjustMeter(career, 'pressure', expected ? 2.5 : 1); adjustMeter(career, 'fans', -1); adjustMeter(career, 'sponsors', -0.5); }
  const p = paddock(career);
  // sem novidades, os indicadores voltam devagar ao normal
  const base = { pressure: 35, fans: 50, staff: 60, sponsors: 50 } as const;
  for (const k of Object.keys(base) as (keyof typeof base)[]) p.meters[k] = Math.round((p.meters[k] + (base[k] - p.meters[k]) * 0.05) * 10) / 10;
  adjustMeter(career, 'owners', (career.board.satisfaction - p.meters.owners) * 0.1);
  // imprensa e proprietários influenciam a diretoria só um pouco
  const b = career.board;
  b.satisfaction = Math.round(Math.max(0, Math.min(100, b.satisfaction + (p.meters.pressure > 75 ? -0.5 : 0) + (p.meters.owners - 60) / 200)) * 10) / 10;
}

/** Coletivas do jogador depois do GP (como chefe ou como o piloto criado). */
function playerPress(career: Career, evs: PEvent[], diffs: PEvent[], rng: Rng) {
  const pt = career.playerTeamId;
  const res = career.results[career.results.length - 1];
  const mine = res.race.filter((r) => r.t === pt);
  const best = mine.filter((r) => r.pos).sort((a, b) => a.pos! - b.pos!)[0]?.pos ?? 99;
  const signed = diffs.some((d) => d.k === 'transferencia' && d.to === pt);
  const leaked = paddock(career).rumors.some((r) => r.key.startsWith('pb:') && r.status === 'ativo' && r.round >= career.round - 1);
  const slump = evs.some((e) => e.k === 'sequencia-ruim' && e.t === pt);
  let moment: PressMoment | null = null;
  if (best === 1) moment = 'vitoria';
  else if (signed) moment = 'contratacao';
  else if (leaked) moment = 'negociacao';
  else if (slump || (career.board.satisfaction < 35 && career.round % 3 === 0)) moment = slump ? 'resultado-ruim' : 'crise';
  else if (best <= 3 && rng.chance(0.6)) moment = 'podio';
  else if (best > 10 && rng.chance(0.5)) moment = 'resultado-ruim';
  else if (career.round % 4 === 0) moment = 'pos-corrida';
  else if (career.round % 5 === 2) moment = 'pre-corrida';
  const me = playerDriver(career);
  const meRes = me ? res.race.find((r) => r.d === me) : undefined;
  const driverTurn = !!me && !!meRes && (meRes.pos === 1 || (meRes.pos !== null && meRes.pos <= 3) || meRes.status === 'DNF' || career.round % 3 === 1);
  if (driverTurn && (!moment || career.round % 2 === 1)) {
    const dm: PressMoment = meRes!.pos === 1 ? 'vitoria' : meRes!.pos && meRes!.pos <= 3 ? 'podio' : meRes!.status === 'DNF' ? 'resultado-ruim' : 'pos-corrida';
    openConference(career, dm, 'piloto', me!);
  } else if (moment) openConference(career, moment, 'chefe', 'chefe');
}

/** Promessas feitas em entrevistas são cobradas alguns GPs depois. */
function settlePromises(career: Career, rng: Rng) {
  const p = paddock(career);
  const st = standings(career);
  for (const pr of p.promises) {
    if (pr.settled) continue;
    if (pr.year === career.year && career.round < pr.dueRound) continue;
    pr.settled = true;
    if (pr.year !== career.year) continue; // virou a temporada: a cobrança perde o sentido
    const pos = st.constructors.findIndex((c) => c.t === pr.teamId) + 1;
    const pts = st.constructors.find((c) => c.t === pr.teamId)?.pts ?? 0;
    const kept = pr.kind === 'melhorar' ? pos < pr.baseline || pos <= career.board.objective : pts > pr.baseline;
    const what = pr.kind === 'melhorar' ? 'subir na tabela de construtores' : 'voltar a pontuar';
    if (kept) { adjustRep(career, 'chefe', 3); adjustMeter(career, 'pressure', -4); adjustMeter(career, 'owners', 2); }
    else { adjustRep(career, 'chefe', -3); adjustMeter(career, 'pressure', 5); adjustMeter(career, 'fans', -3); adjustMeter(career, 'owners', -2); }
    cover(career, { k: 'promessa', t: pr.teamId, kept, what }, rng);
  }
  p.promises = p.promises.filter((x) => !x.settled || x.year === career.year).slice(-20);
}

// ---------- Política: decisões da categoria ----------
/**
 * Decisões históricas (o regulamento do ano seguinte, como foi na vida real) são só registradas.
 * Decisões dinâmicas (expansão do grid) são votadas pelas equipes, incluindo o jogador, e mudam
 * o campeonato a partir da temporada seguinte.
 */
function politics(career: Career, rng: Rng) {
  const p = paddock(career);
  const n = career.calendar.length;
  const r = career.round;
  const Y = career.year;
  if (Y >= LAST_YEAR) return;
  if (r === Math.ceil(n * 0.6) && !p.decisions.some((d) => d.historical && d.year === Y)) {
    const e = regulationEvent(career);
    if (e && e.k === 'regulamento') {
      p.decisions.unshift({ id: `dec-reg-${Y}`, year: Y, round: r - 1, kind: 'regulamento', title: `Regulamento de ${Y + 1}`, text: e.notes.join('; '), status: 'aprovada', effectYear: Y + 1, historical: true });
      cover(career, e, rng);
    }
  }
  const g = gridState(career);
  const pendingBids = g.bids.filter((b) => b.year === Y && (b.stage === 'interesse' || b.stage === 'candidatura')).length;
  if (r === Math.ceil(n * 0.5) && !g.rules.frozen && g.rules.maxTeams < GRID_LIMITS.maxTeams && pendingBids > openSlots(career) && !p.decisions.some((d) => d.year === Y && d.kind === 'grid')) {
    p.decisions.unshift({
      id: `dec-grid-${Y}`, year: Y, round: r - 1, kind: 'grid', title: `Expansão do grid para ${Y + 1}`,
      text: `Com ${pendingBids} interessados e ${openSlots(career)} vaga(s), as equipes votam a abertura de uma vaga extra (máximo de ${g.rules.maxTeams} → ${g.rules.maxTeams + 1} equipes).`,
      status: 'discussao', effectYear: Y + 1, historical: false, playerVote: null, voteRound: Math.ceil(n * 0.6),
    });
    const d0 = p.decisions[0];
    cover(career, { k: 'pauta', title: d0.title, text: d0.text, effectYear: Y + 1 }, rng);
  }
  for (const d of p.decisions) {
    if (d.status !== 'discussao' || d.year !== Y || (d.voteRound ?? 0) > r) continue;
    let yes = 0, no = 0;
    const votes: Record<string, boolean> = {};
    for (const t of career.teamOrder) {
      if (t === career.playerTeamId) {
        if (d.playerVote) { votes[t] = d.playerVote === 'sim'; if (votes[t]) yes++; else no++; }
        continue;
      }
      const team = career.teams[t];
      const pYes = 0.3 + Math.min(0.3, pendingBids * 0.06) - team.prestige / 500 + (team.balance < 0 ? 0.15 : 0);
      votes[t] = rng.chance(Math.max(0.05, Math.min(0.9, pYes)));
      if (votes[t]) yes++; else no++;
    }
    const approved = yes > no;
    d.status = approved ? 'aprovada' : 'rejeitada';
    d.votes = { yes, no };
    if (approved && d.kind === 'grid') setGridRules(career, { maxTeams: Math.min(GRID_LIMITS.maxTeams, g.rules.maxTeams + 1) });
    if (d.playerVote) for (const [t, v] of Object.entries(votes)) if (t !== career.playerTeamId) adjustRelation(career, `t:${t}`, v === (d.playerVote === 'sim') ? 1 : -2);
    cover(career, { k: 'decisao', title: d.title, text: d.text, approved, yes, no, effectYear: d.effectYear ?? Y + 1 }, rng);
  }
}

/** Voto da equipe do jogador numa decisão em discussão. */
export function voteDecision(career: Career, id: string, vote: 'sim' | 'nao'): string | null {
  const d = paddock(career).decisions.find((x) => x.id === id);
  if (!d || d.status !== 'discussao') return 'Essa decisão não está mais em votação.';
  d.playerVote = vote;
  return null;
}

export function openDecisions(career: Career): PaddockDecision[] {
  return paddock(career).decisions.filter((d) => d.status === 'discussao');
}

// ---------- Fim de temporada ----------
export function paddockSeasonEnd(career: Career) {
  const p = paddock(career);
  const rng = prng(career);
  const sum = career.history[career.history.length - 1];
  if (sum) {
    const second = sum.drivers[1];
    cover(career, {
      k: 'campeao', d: sum.champion.d, t: sum.drivers[0]?.t ?? '', pts: sum.champion.pts, margin: sum.champion.pts - (second?.pts ?? 0), second: second?.d ?? sum.champion.d,
      cTeam: sum.constructorChampion.t, cPts: sum.constructorChampion.pts, year: sum.year, titles: career.drivers[sum.champion.d]?.career.titles ?? 1,
    }, rng, { round: career.calendar.length - 1, offset: 1 });
    adjustRep(career, `d:${sum.champion.d}`, 4);
    adjustRep(career, `t:${sum.constructorChampion.t}`, 3);
    if (sum.playerPos <= sum.objective) { adjustRep(career, 'chefe', 3); adjustMeter(career, 'owners', 4); }
    else { adjustRep(career, 'chefe', -2); adjustMeter(career, 'pressure', 4); }
  }
  coverAll(career, diffEvents(career, p.snap ?? buildSnap(career)), rng);
  settleRumors(career, 'fim');
  saveRng(career, rng);
  if (career.phase !== 'finished') openConference(career, 'fim-temporada', 'chefe', 'chefe');
  p.snap = buildSnap(career);
}

// ---------- Pré-temporada ----------
export function paddockSeasonStart(career: Career, oldTeams: Record<string, TeamState>) {
  const p = paddock(career);
  const rng = prng(career);
  const prev = p.snap;
  seasonDecay(career);
  seasonCoolRivalries(career);
  const evs = seasonStartEvents(career, prev, oldTeams);
  const ranks = carRanks(career);
  const entrants = new Set((career.grid?.entrants ?? []).filter((e) => e.debut === career.year).map((e) => e.id));
  // lançamentos: só a equipe do jogador, as três favoritas e as estreantes (para não lotar o feed)
  const filtered = evs.filter((e) => e.k !== 'lancamento' || e.t === career.playerTeamId || (ranks[e.t] ?? 99) <= 3 || entrants.has(e.t));
  coverAll(career, filtered.filter((e) => e.k === 'lancamento'), rng, { round: 0, offset: -25 });
  coverAll(career, filtered.filter((e) => e.k === 'pretemporada'), rng, { round: 0, offset: -10 });
  coverAll(career, filtered.filter((e) => e.k !== 'lancamento' && e.k !== 'pretemporada'), rng, { round: 0, offset: -30 });
  settleRumors(career, 'inicio');
  // rumores antigos sem desfecho são encerrados
  for (const r of p.rumors) if ((r.status === 'ativo' || r.status === 'segredo') && r.deadline < career.year - 1) { r.status = 'abandonado'; r.outcome = 'sem desfecho'; r.resolvedYear = career.year; }
  p.decisions = p.decisions.slice(0, 60);
  saveRng(career, rng);
  openConference(career, 'pretemporada', 'chefe', 'chefe');
  p.snap = buildSnap(career);
}

/** Atualiza as notícias de mercado entre um GP e outro (ex.: contratações feitas pelo jogador). */
export function paddockSync(career: Career) {
  const p = paddock(career);
  if (!p.snap) { p.snap = buildSnap(career); return; }
  const rng = prng(career);
  const diffs = diffEvents(career, p.snap).filter((e) => e.k !== 'atualizacao' && e.k !== 'financas');
  if (!diffs.length) return;
  coverAll(career, diffs, rng, { round: career.round, offset: -4 });
  const ns = buildSnap(career);
  ns.parts = p.snap.parts; ns.balance = p.snap.balance; ns.leader = p.snap.leader;
  p.snap = ns;
  saveRng(career, rng);
}
