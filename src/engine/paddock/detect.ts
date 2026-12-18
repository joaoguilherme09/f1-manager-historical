// Detecção de acontecimentos: compara o estado da simulação com a última fotografia do paddock e
// lê o resultado de cada GP. Só vira notícia o que de fato aconteceu na simulação.
import { DRIVERS } from '../../data/drivers';
import { ENTRANT_KIND_LABEL } from '../../data/entrants';
import { ENGINES, getRegs } from '../../data/regulations';
import { AERO_PARTS, computeAttrs, overallScore } from '../car';
import { standings } from '../career';
import { contractEnd, engineContracts, plannedSupplier } from '../engines';
import { contractTeam, driverAge, isEligible } from '../people';
import type { Career, EngineSupplier, EventResult, PaddockSnapshot, PartId, TeamState, WeekendState } from '../types';
import type { PEvent } from './news';
import { surname } from './state';

const TRACKED: PartId[] = [...AERO_PARTS, 'suspension', 'brakes'];

/** Posição de cada equipe pela qualidade do carro (1 = melhor). */
export function carRanks(career: Career): Record<string, number> {
  const order = [...career.teamOrder].filter((t) => career.teams[t])
    .sort((a, b) => overallScore(computeAttrs(career.teams[b], career.year)) - overallScore(computeAttrs(career.teams[a], career.year)));
  return Object.fromEntries(order.map((t, i) => [t, i + 1]));
}

export function buildSnap(career: Career): PaddockSnapshot {
  const seats: Record<string, string> = {}, next: Record<string, string> = {}, ends: Record<string, number> = {};
  for (const st of Object.values(career.drivers)) {
    if (st.teamId) seats[st.id] = st.teamId;
    if (st.nextTeamId) next[st.id] = st.nextTeamId;
    if (contractTeam(st)) ends[st.id] = st.contractEnd;
  }
  const g = career.grid;
  return {
    year: career.year,
    parts: Object.fromEntries(Object.values(career.teams).map((t) => [t.id, Object.fromEntries(TRACKED.map((p) => [p, t.parts[p]]))])),
    engineContracts: engineContracts(career).map((k) => k.id),
    bids: Object.fromEntries((g?.bids ?? []).map((b) => [b.id, b.stage])),
    forSale: Object.keys(g?.forSale ?? {}),
    seats, next, contractEnd: ends,
    feed: [],
    balance: Object.fromEntries(Object.values(career.teams).map((t) => [t.id, t.balance])),
    leader: career.results.length ? standings(career).drivers[0]?.d : undefined,
  };
}

function engineRel(year: number, s: EngineSupplier): number {
  return ENGINES[Math.min(Math.max(year, 2010), 2021)]?.[s]?.[1] ?? 85;
}

// ---------- GP ----------
export function raceEvents(career: Career, res: EventResult, w: WeekendState | null, prevLeader?: string): PEvent[] {
  const out: PEvent[] = [];
  const race = res.race;
  const ranks = carRanks(career);
  const gp = res.gp, track = res.track;
  const win = race.find((r) => r.pos === 1);
  const st = standings(career);
  const leader = st.drivers[0];
  if (win) {
    const second = race.find((r) => r.pos === 2), third = race.find((r) => r.pos === 3);
    const winsTeam = career.results.reduce((a, r) => a + (r.race.find((x) => x.pos === 1)?.t === win.t ? 1 : 0), 0)
      + career.history.reduce((a, h) => a + h.winners.filter((x) => x.t === win.t).length, 0);
    const entrant = !!career.grid?.entrants.some((e) => e.id === win.t);
    out.push({
      k: 'vitoria', d: win.d, t: win.t, gp, track, grid: win.grid || 1, stops: win.stops, second: second?.d, third: third?.d,
      gap: second?.gap && second.gap !== '' ? second.gap.replace(/^\+/, '') : 'margem confortável',
      first: career.drivers[win.d]?.career.wins === 1, teamFirst: entrant && winsTeam === 1, underdog: (ranks[win.t] ?? 1) >= 5,
      leader: leader?.d ?? win.d, leaderPts: leader?.pts ?? 0, contractEnd: career.drivers[win.d]?.contractEnd ?? career.year, rain: res.weather !== 'Seco',
    });
  }
  for (const r of race) {
    if (r.pos && r.pos >= 2 && r.pos <= 3 && (ranks[r.t] ?? 1) >= 7) out.push({ k: 'podio-surpresa', d: r.d, t: r.t, gp, track, pos: r.pos, carRank: ranks[r.t] });
  }
  // abandonos: quebras relevantes (líder, equipe da frente ou do jogador) e rodadas solitárias
  const cars = new Map((w?.race?.cars ?? []).map((c) => [c.d, c]));
  let breaks = 0, spins = 0;
  for (const r of race) {
    if (r.status !== 'DNF' || !r.reason) continue;
    const solo = r.reason === 'Acidente';
    if (r.reason === 'Colisão') continue;
    const relevant = r.t === career.playerTeamId || (ranks[r.t] ?? 99) <= 4;
    const hist = cars.get(r.d)?.posHistory ?? [];
    const wasLeading = hist.length > 0 && hist[hist.length - 1] === 1;
    if (solo) { if (relevant && spins++ < 1) out.push({ k: 'rodada', d: r.d, t: r.t, gp, track }); continue; }
    if ((relevant || wasLeading) && breaks++ < 2) out.push({ k: 'quebra', d: r.d, t: r.t, gp, track, reason: r.reason, engine: career.teams[r.t]?.engine ?? 'mercedes', wasLeading });
  }
  // toques entre pilotos (o texto da corrida usa o sobrenome)
  const bySurname = new Map(race.map((r) => [surname(r.d), r]));
  const evs = w?.race?.events ?? [];
  const seen = new Set<string>();
  for (const ev of evs) {
    if (ev.type !== 'crash') continue;
    const m = /^Toque entre (.+?) e (.+?)(?: —|;)/.exec(ev.text);
    if (!m) continue;
    const a = bySurname.get(m[1]), b = bySurname.get(m[2]);
    if (!a || !b) continue;
    const key = [a.d, b.d].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const pen = evs.find((x) => x.type === 'penalty' && x.lap === ev.lap && x.text.startsWith(m[1]));
    out.push({ k: 'incidente', a: a.d, b: b.d, ta: a.t, tb: b.t, gp, track, penalized: pen ? a.d : undefined });
  }
  // ordem de equipe ignorada (corridas do jogador)
  const rebel = w?.race?.orders?.rebel;
  if (rebel) {
    const mate = race.find((r) => r.t === career.playerTeamId && r.d !== rebel);
    if (mate) out.push({ k: 'ordem', d: rebel, mate: mate.d, t: career.playerTeamId, gp, track });
  }
  // sequência sem pontos (equipes que deveriam pontuar e a do jogador)
  for (const t of career.teamOrder) {
    let n = 0;
    for (let i = career.results.length - 1; i >= 0; i--) {
      const pts = career.results[i].race.filter((r) => r.t === t).reduce((a, r) => a + r.pts, 0) + (career.results[i].sprint ?? []).filter((r) => r.t === t).reduce((a, r) => a + r.pts, 0);
      if (pts > 0) break;
      n++;
    }
    const mine = t === career.playerTeamId;
    if ((mine && (n === 3 || n === 6)) || ((ranks[t] ?? 99) <= 6 && (n === 3 || n === 6))) {
      out.push({ k: 'sequencia-ruim', t, n, gp, carRank: ranks[t] ?? 0, drivers: race.filter((r) => r.t === t).map((r) => r.d) });
    }
  }
  if (leader && prevLeader && leader.d !== prevLeader && career.results.length >= 2) {
    const gap = leader.pts - (st.drivers[1]?.pts ?? 0);
    out.push({ k: 'lider', d: leader.d, t: leader.t, prev: prevLeader, pts: leader.pts, gap, gp });
  }
  return out;
}

// ---------- Mercado, motores, grid, desenvolvimento e finanças (entre um GP e outro) ----------
export function diffEvents(career: Career, snap: PaddockSnapshot): PEvent[] {
  const out: PEvent[] = [];
  const Y = career.year;
  for (const st of Object.values(career.drivers)) {
    const was = snap.seats[st.id];
    if (st.teamId && was !== st.teamId) out.push({ k: 'transferencia', d: st.id, from: was ?? null, to: st.teamId, season: Y, now: true, salary: st.salary });
    else if (!st.teamId && was && !st.reserveOf && career.teams[was]) out.push({ k: 'dispensa', d: st.id, t: was });
    if (st.nextTeamId && snap.next[st.id] !== st.nextTeamId && st.nextTeamId !== st.teamId) {
      out.push({ k: 'transferencia', d: st.id, from: contractTeam(st), to: st.nextTeamId, season: Y + 1, now: false, salary: st.nextSalary ?? st.salary });
    }
    const owner = contractTeam(st);
    const prevEnd = snap.contractEnd[st.id];
    if (owner && was === owner && prevEnd !== undefined && st.contractEnd > prevEnd && !st.nextTeamId) out.push({ k: 'renovacao', d: st.id, t: owner, until: st.contractEnd });
  }
  const known = new Set(snap.engineContracts);
  for (const k of engineContracts(career)) {
    if (known.has(k.id) || k.origin === 'historico' || !career.teams[k.teamId]) continue;
    const prev = plannedSupplier(career, k.teamId, k.startYear - 1) ?? career.teams[k.teamId].engine;
    out.push({ k: 'motor', t: k.teamId, s: k.supplier, prev, change: prev !== k.supplier, start: k.startYear, end: contractEnd(k), rel: engineRel(k.startYear, k.supplier) });
  }
  for (const b of career.grid?.bids ?? []) {
    const before = snap.bids[b.id];
    if (before === b.stage) continue;
    const stage = b.stage === 'estreou' ? null : b.stage;
    if (!stage) continue;
    out.push({ k: 'equipe', stage, company: b.company, team: b.teamName, teamId: b.teamId, target: b.targetTeamId ?? undefined, debut: b.debutYear, kindLabel: ENTRANT_KIND_LABEL[b.kind], reason: b.reason });
  }
  for (const id of Object.keys(career.grid?.forSale ?? {})) {
    if (!snap.forSale.includes(id) && career.teams[id]) out.push({ k: 'equipe', stage: 'venda', company: career.teams[id].name, team: career.teams[id].name, teamId: id, debut: Y + 1, kindLabel: '' });
  }
  // atualizações técnicas relevantes (os clientes recebem o motor do fornecedor, então só chassi e aero)
  const ranks = carRanks(career);
  const ups: PEvent[] = [];
  for (const t of Object.values(career.teams)) {
    const prev = snap.parts[t.id];
    if (!prev) continue;
    let total = 0, best: PartId | null = null, bestGain = 0, n = 0;
    for (const p of TRACKED) {
      const g = t.parts[p] - (prev[p] ?? t.parts[p]);
      if (g > 0.3) { total += g; n++; if (g > bestGain) { bestGain = g; best = p; } }
    }
    if (best && total >= 1.5) ups.push({ k: 'atualizacao', t: t.id, part: best, gain: Math.round(bestGain * 10) / 10, parts: n, carRank: ranks[t.id] ?? 0 });
  }
  ups.sort((a, b) => (b as { gain: number }).gain - (a as { gain: number }).gain);
  out.push(...ups.slice(0, 2));
  for (const t of Object.values(career.teams)) {
    const before = snap.balance[t.id];
    if (before !== undefined && before >= -15 && t.balance < -15) out.push({ k: 'financas', t: t.id, balance: t.balance });
  }
  return out;
}

// ---------- Virada de temporada ----------
export function seasonStartEvents(career: Career, prevSnap: PaddockSnapshot | null, oldTeams: Record<string, TeamState>): PEvent[] {
  const out: PEvent[] = [];
  const Y = career.year;
  if (prevSnap) {
    for (const [d, t] of Object.entries(prevSnap.seats)) {
      const st = career.drivers[d];
      if (!st || st.teamId || st.reserveOf) continue;
      const age = driverAge(d, Y);
      if (!isEligible(DRIVERS[d], Y) || age >= 36) out.push({ k: 'aposentadoria', d, lastTeam: t, starts: st.career.starts, wins: st.career.wins, titles: st.career.titles, age });
    }
  }
  for (const st of Object.values(career.drivers)) {
    if (st.teamId && st.career.starts === 0) out.push({ k: 'estreante', d: st.id, t: st.teamId, age: driverAge(st.id, Y) });
  }
  for (const t of Object.values(career.teams)) {
    const old = oldTeams[t.id];
    if (old && old.engine !== t.engine) out.push({ k: 'motor-vigencia', t: t.id, s: t.engine, prev: old.engine });
  }
  for (const e of career.grid?.entrants ?? []) {
    if (e.debut !== Y) continue;
    out.push(e.predecessor
      ? { k: 'equipe', stage: 'compra', company: e.owners, team: e.name, teamId: e.id, target: e.predecessor, debut: Y, kindLabel: ENTRANT_KIND_LABEL[e.kind] }
      : { k: 'equipe', stage: 'estreia', company: e.owners, team: e.name, teamId: e.id, debut: Y, kindLabel: ENTRANT_KIND_LABEL[e.kind] });
  }
  const bought = new Set((career.grid?.entrants ?? []).filter((e) => e.debut === Y && e.predecessor).map((e) => e.predecessor));
  for (const id of Object.keys(oldTeams)) {
    if (!career.teams[id] && !bought.has(id)) out.push({ k: 'equipe', stage: 'saida', company: oldTeams[id].name, team: oldTeams[id].name, teamId: id, debut: Y, kindLabel: '' });
  }
  // lançamentos e testes de pré-temporada (ordem pela qualidade dos carros)
  const ranks = carRanks(career);
  const order = Object.entries(ranks).sort((a, b) => a[1] - b[1]).map(([t]) => t);
  for (const t of order) out.push({ k: 'lancamento', t, chassis: career.teams[t].chassis });
  if (order.length >= 3) out.push({ k: 'pretemporada', fav: order[0], second: order[1], last: order[order.length - 1], player: career.playerTeamId, playerRank: ranks[career.playerTeamId] ?? 0, teams: order.length });
  return out;
}

/** Comunicado histórico do regulamento da temporada seguinte (registro da época, não altera nada). */
export function regulationEvent(career: Career): PEvent | null {
  const next = getRegs(career.year + 1);
  if (!next || !next.notes.length) return null;
  return { k: 'regulamento', year: career.year, notes: next.notes, forYear: career.year + 1 };
}
