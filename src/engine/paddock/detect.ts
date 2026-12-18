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
