// ===== Contratos: assento, prioridade nos boxes e metas de desempenho =====
// Condições negociadas junto com salário e duração. As exigências de cada piloto dependem
// da reputação, da personalidade (fixa por piloto), da idade e da força do companheiro.
import { DRIVERS } from '../data/drivers';
import { expectedOrder, news, standings } from './career';
import { contractTeam, driverAge, evaluateDriverOffer, ratingsOf, reputation, teamAttractiveness, teamDrivers } from './people';
import { clamp, round1 } from './rng';
import type { Career, ContractGoal, ContractTerms, DriverState, GoalKind, PitTerm } from './types';

export const noTerms = (): ContractTerms => ({ seat: null, pit: 'free', goal: null });

export const GOAL_KINDS: GoalKind[] = ['top10', 'points', 'beatMate', 'champPos', 'podiums', 'wins'];

export const GOAL_SHORT: Record<GoalKind, string> = {
  top10: 'top 10 frequente', points: 'pontos', beatMate: 'bater o companheiro', champPos: 'posição no campeonato', podiums: 'pódios', wins: 'vitórias',
};

export function goalLabel(g: ContractGoal) {
  switch (g.kind) {
    case 'top10': return `Top 10 em ${g.target}% das corridas`;
    case 'points': return `Marcar ${g.target} ponto${g.target > 1 ? 's' : ''}`;
    case 'beatMate': return 'Terminar à frente do companheiro';
    case 'champPos': return `Terminar o campeonato em ${g.target}º ou melhor`;
    case 'podiums': return `${g.target} pódio${g.target > 1 ? 's' : ''}`;
    case 'wins': return `${g.target} vitória${g.target > 1 ? 's' : ''}`;
  }
}

export const seatLabel = (s: 1 | 2 | null) => (s === 1 ? 'Piloto 1' : s === 2 ? 'Piloto 2' : 'Sem definição');
export const pitLabel = (p: PitTerm) => (p === 'p1' ? 'Prioridade do piloto 1' : p === 'p2' ? 'Prioridade do piloto 2' : 'Estratégia independente');

/** Valor determinístico entre 0 e 1 a partir de um texto. */
export function hash01(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

/** Personalidade fixa de cada piloto: ambição, ego e lealdade (0 a 1). */
export function personality(id: string) {
  return { ambition: hash01(`${id}|ambicao`), ego: hash01(`${id}|ego`), loyalty: hash01(`${id}|lealdade`) };
}

/** Nível competitivo da equipe pela qualidade do carro (rank 0 = melhor carro). */
export function teamTier(career: Career, teamId: string, order = expectedOrder(career)) {
  const n = order.length;
  const rank = Math.max(0, order.indexOf(teamId));
  const tier: 'top' | 'mid' | 'small' = rank < 3 ? 'top' : rank < Math.ceil(n * 0.6) ? 'mid' : 'small';
  return { rank, n, tier, f: 1 - rank / Math.max(1, n - 1) };
}

const KIND_WEIGHT: Record<GoalKind, number> = { top10: 1, points: 1, beatMate: 0.8, champPos: 1.2, podiums: 1.3, wins: 1.6 };

/** Meta compatível com a competitividade da equipe, com bônus proporcional. */
export function suggestGoal(career: Career, teamId: string, kind: GoalKind): ContractGoal {
  const { rank, n, f } = teamTier(career, teamId);
  const races = Math.max(1, career.calendar.length);
  let target = 1;
  if (kind === 'top10') target = clamp(Math.round((20 + f * 70) / 10) * 10, 20, 90);
  else if (kind === 'points') target = Math.max(1, Math.round(((230 * Math.pow(f, 1.8) + 2) * races) / 19 / 5) * 5);
  else if (kind === 'champPos') target = clamp(Math.round(2 + rank * 1.8), 1, n * 2); // vale para qualquer tamanho de grid
  else if (kind === 'podiums') target = rank < 4 ? Math.max(1, Math.round(races * 0.35 * f)) : 1;
  else if (kind === 'wins') target = rank < 3 ? Math.max(1, Math.round(races * 0.15 * f)) : 1;
  const bonus = round1(clamp(1 + f * 4, 0.5, 6) * KIND_WEIGHT[kind]);
  return { kind, target, bonus };
}

/** Chance estimada (0-1) de o piloto cumprir a meta nesta equipe. */
export function goalChance(career: Career, id: string, teamId: string, goal: ContractGoal) {
  const { n, f } = teamTier(career, teamId);
  const races = Math.max(1, career.calendar.length);
  const me = ratingsOf(career, id).overall;
  const level = clamp(f * 0.8 + (me - 85) / 50 + 0.1, 0, 1);
  let need = 0.5;
  if (goal.kind === 'top10') need = (goal.target - 20) / 70;
  else if (goal.kind === 'points') need = Math.pow(goal.target / ((230 * races) / 19), 1 / 1.8);
  else if (goal.kind === 'champPos') need = 1 - (goal.target - 2) / (1.8 * Math.max(1, n - 1));
  else if (goal.kind === 'podiums') need = goal.target / (races * 0.35);
  else if (goal.kind === 'wins') need = goal.target / (races * 0.15);
  else {
    const mates = teamDrivers(career, teamId).filter((d) => d !== id);
    const mate = Math.max(0, ...mates.map((d) => ratingsOf(career, d).overall));
    return clamp(0.5 + (me - mate) * 0.05, 0.05, 0.95);
  }
  return clamp(0.5 + (level - need) * 2.5, 0.03, 0.97);
}

/** Progresso da meta na temporada atual. */
export function goalProgress(career: Career, id: string, goal: ContractGoal) {
  const st = standings(career);
  const idx = st.drivers.findIndex((d) => d.d === id);
  const row = idx >= 0 ? st.drivers[idx] : null;
  const runs = career.results.map((r) => r.race.find((x) => x.d === id)).filter((x) => !!x);
  let value = 0;
  let met = false;
  if (goal.kind === 'top10') {
    value = runs.length ? Math.round((runs.filter((x) => !!x.pos && x.pos <= 10).length / runs.length) * 100) : 0;
    met = runs.length > 0 && value >= goal.target;
  } else if (goal.kind === 'points') { value = row?.pts ?? 0; met = value >= goal.target; }
  else if (goal.kind === 'champPos') { value = row ? idx + 1 : 0; met = !!row && idx + 1 <= goal.target; }
  else if (goal.kind === 'podiums') { value = row?.podiums ?? 0; met = value >= goal.target; }
  else if (goal.kind === 'wins') { value = row?.wins ?? 0; met = value >= goal.target; }
  else {
    const mate = row ? st.drivers.find((d) => d.t === row.t && d.d !== id) : undefined;
    value = row && mate ? row.pts - mate.pts : 0;
    met = !!row && (!mate || st.drivers.indexOf(mate) > idx);
  }
  return { value, met };
}

/** Pilotos que estarão na equipe na temporada indicada. */
export function rosterFor(career: Career, teamId: string, when: 'now' | 'next') {
  return Object.values(career.drivers).filter((s) => when === 'now'
    ? s.teamId === teamId
    : s.nextTeamId === teamId || (s.teamId === teamId && s.contractEnd > career.year && !s.nextTeamId)).map((s) => s.id);
}

const termsFor = (st: DriverState, when: 'now' | 'next') => (when === 'next' && st.nextTerms ? st.nextTerms : st.terms);

/** Piloto que já tem o assento indicado garantido em contrato. */
export function seatHolder(career: Career, teamId: string, seat: 1 | 2, when: 'now' | 'next', exclude?: string) {
  return rosterFor(career, teamId, when).find((d) => d !== exclude && termsFor(career.drivers[d], when)?.seat === seat) ?? null;
}

export const seatOf = (career: Career, d: string) => career.drivers[d]?.terms?.seat ?? null;

/** Piloto que tem prioridade nos boxes por contrato (ou null). */
export function contractPitPriority(career: Career, teamId: string): string | null {
  const ds = teamDrivers(career, teamId);
  if (ds.length < 2) return null;
  for (const d of ds) {
    const t = career.drivers[d].terms;
    if (!t || t.pit === 'free') continue;
    const want = t.pit === 'p1' ? 1 : 2;
    const bySeat = ds.find((x) => career.drivers[x].terms?.seat === want);
    if (bySeat) return bySeat;
    const sorted = [...ds].sort((a, b) => ratingsOf(career, b).overall - ratingsOf(career, a).overall);
    return want === 1 ? sorted[0] : sorted[1];
  }
  return null;
}

export interface Demands { seat1: boolean; pit: boolean; goal: GoalKind | null; minYears: number; maxYears: number }

/** O que o piloto exige para assinar com a equipe (varia por personalidade e reputação). */
export function driverDemands(career: Career, id: string, teamId: string, when: 'now' | 'next', asReserve = false): Demands {
  if (asReserve) return { seat1: false, pit: false, goal: null, minYears: 1, maxYears: 3 };
  const p = personality(id);
  const rep = reputation(career, id);
  const age = driverAge(id, career.year);
  const me = ratingsOf(career, id).overall;
  const mates = rosterFor(career, teamId, when).filter((d) => d !== id);
  const mateBest = Math.max(0, ...mates.map((d) => ratingsOf(career, d).overall));
  const mateBetter = mates.length > 0 && mateBest > me + 3;
  const seat1 = rep / 100 + p.ego * 0.4 - (mateBetter ? 0.3 : 0) > 1.0;
  const pit = seat1 ? p.ego > 0.6 : rep >= 55 && p.ambition > 0.85;
  const goal: GoalKind | null = p.ambition > 0.55 ? (age <= 25 ? 'points' : rep >= 75 && teamTier(career, teamId).rank < 3 ? 'wins' : 'top10') : null;
  const minYears = age >= 31 && p.loyalty > 0.5 ? 2 : 1;
  const maxYears = age <= 24 && p.ambition > 0.5 ? 2 : 3;
  return { seat1, pit, goal, minYears, maxYears };
}

/** Proposta ativa de uma equipe da IA por este piloto. */
export const rivalBidFor = (career: Career, id: string) => career.rivalBids?.find((b) => b.driverId === id && b.year === career.year) ?? null;

export interface ContractOffer { salary: number; years: number; terms: ContractTerms; when: 'now' | 'next'; asReserve?: boolean; teamId?: string }

export interface ContractEval {
  ok: boolean;
  /** Pretensão estimada (o limite real varia ±6% e fica escondido). */
  needed: number;
  threshold: number;
  /** Probabilidade de aceitação da proposta como está (0-1). */
  chance: number;
  demands: Demands;
  pending: string[];
  hard: number;
  notes: string[];
  blocked: string | null;
  msg: string;
  counter: { salary: number; years: number; terms: ContractTerms } | null;
}

const SPREAD = 0.06;

/** Avalia o pacote completo: salário, duração, assento, prioridade nos boxes e meta. */
export function evaluateContract(career: Career, id: string, o: ContractOffer, depth = 0): ContractEval {
  const teamId = o.teamId ?? career.playerTeamId;
  const st = career.drivers[id];
  const name = DRIVERS[id].name;
  const asReserve = o.asReserve ?? st.reserveOf === teamId;
  const base = evaluateDriverOffer(career, id, 0, o.years, asReserve, teamId).needed ?? 0;
  const dm = driverDemands(career, id, teamId, o.when, asReserve);
  const p = personality(id);
  const rep = reputation(career, id);
  const t = o.terms;
  const hard: string[] = [];
  const soft: string[] = [];
  const notes: string[] = [];
  let mult = 1;
  let minus = 0;
  let floor = 0;
  let blocked: string | null = null;
  if (!asReserve && t.seat) {
    const holder = seatHolder(career, teamId, t.seat, o.when, id);
    if (holder) blocked = `${DRIVERS[holder].name} já tem contrato de piloto ${t.seat}`;
  }
  if (!asReserve && t.seat === 1) { mult *= 0.96 - p.ego * 0.04; notes.push('Valoriza o assento 1'); }
  if (!asReserve && t.seat === 2 && rep >= 60) { mult *= 1.06 + p.ego * 0.08; notes.push('Resiste a ser segundo piloto'); }
  if (dm.seat1 && t.seat !== 1) hard.push('Exige ser o primeiro piloto (assento 1)');
  const myPit = !asReserve && t.seat !== null && t.pit === `p${t.seat}`;
  if (myPit) mult *= 0.97;
  if (!asReserve && t.seat !== null && t.pit !== 'free' && !myPit && p.ego > 0.5) { mult *= 1.04; notes.push('A prioridade nos boxes favorece o companheiro'); }
  if (dm.pit && !myPit) { mult *= 1.08; soft.push('Quer prioridade nos boxes (+8% na pretensão)'); }
  if (t.goal) {
    const ch = goalChance(career, id, teamId, t.goal);
    minus += t.goal.bonus * ch * 0.8;
    notes.push(`Chance estimada de cumprir a meta: ${Math.round(ch * 100)}%`);
    if (ch < 0.15) { mult *= 1.04; notes.push('Considera a meta irreal'); }
  } else if (dm.goal) { mult *= 1.06; soft.push(`Quer uma meta com bônus (${GOAL_SHORT[dm.goal]}) (+6% na pretensão)`); }
  if (o.years < dm.minYears) { mult *= 1.06; soft.push(`Prefere contrato de pelo menos ${dm.minYears} anos (+6%)`); }
  if (o.years > dm.maxYears) { mult *= 1.07; soft.push(`Prefere no máximo ${dm.maxYears} anos para voltar logo ao mercado (+7%)`); }
  const lg = st.lastGoal;
  if (lg && lg.year >= career.year - 1) {
    mult *= lg.met ? 1.04 : 0.96;
    notes.push(lg.met ? 'Cumpriu a meta anterior: negocia em alta' : 'Não cumpriu a meta anterior: perdeu força na negociação');
  }
  const bid = rivalBidFor(career, id);
  if (bid && bid.teamId !== teamId && career.teams[bid.teamId]) {
    const diff = teamAttractiveness(career, career.teams[bid.teamId]) - teamAttractiveness(career, career.teams[teamId]);
    floor = round1(bid.salary * clamp(1 + diff * 0.008, 0.85, 1.3));
    if (bid.terms.seat === 1 && t.seat !== 1) mult *= 1.08;
    notes.push(`Tem proposta da ${career.teams[bid.teamId].name}: US$ ${bid.salary.toFixed(1)} mi/ano`);
  }
  const needed = round1(Math.max(0.3, base * mult - minus, floor));
  const threshold = round1(needed * (1 + (hash01(`${id}|${teamId}|${career.year}`) - 0.5) * 2 * SPREAD));
  const chance = blocked || hard.length ? 0 : clamp((o.salary - needed * (1 - SPREAD)) / (needed * 2 * SPREAD), 0, 1);
  const ok = !blocked && !hard.length && o.salary + 0.05 >= threshold;

  let counter: ContractEval['counter'] = null;
  if (!ok && !blocked && depth === 0) {
    const seat = dm.seat1 ? 1 : t.seat;
    const ct: ContractTerms = {
      seat,
      pit: dm.pit && seat ? (`p${seat}` as PitTerm) : t.pit,
      goal: t.goal ?? (dm.goal ? suggestGoal(career, teamId, dm.goal) : null),
    };
    const years = clamp(o.years, dm.minYears, dm.maxYears);
    if (!(seat && seatHolder(career, teamId, seat, o.when, id))) {
      const e2 = evaluateContract(career, id, { ...o, years, terms: ct }, 1);
      counter = { salary: Math.ceil(Math.max(e2.threshold, o.salary) * 10) / 10, years, terms: ct };
    }
  }

  const owner = contractTeam(st);
  const attr = teamAttractiveness(career, career.teams[teamId]) - (owner && owner !== teamId ? teamAttractiveness(career, career.teams[owner]) : 25);
  const counterTxt = counter
    ? ` Contraproposta: US$ ${counter.salary.toFixed(1)} mi/ano por ${counter.years} ano${counter.years > 1 ? 's' : ''}${counter.terms.seat ? `, ${seatLabel(counter.terms.seat).toLowerCase()}` : ''}${counter.terms.pit !== 'free' ? `, ${pitLabel(counter.terms.pit).toLowerCase()}` : ''}${counter.terms.goal ? `, meta: ${goalLabel(counter.terms.goal).toLowerCase()}` : ''}.`
    : '';
  const why = hard.length ? hard[0].toLowerCase()
    : attr < -10 ? 'considera sua equipe pouco competitiva'
    : o.salary < needed * 0.8 ? 'a oferta ficou muito abaixo do esperado'
    : soft.length ? `as condições não o convencem (${soft[0].replace(/ \(.*\)$/, '').toLowerCase()})`
    : 'espera um salário maior';
  const msg = blocked ? `${name} não pode assinar nessas condições: ${blocked}.`
    : ok ? `${name} aceitou a proposta.`
    : `${name} recusou: ${why}. Pretensão estimada: US$ ${needed.toFixed(1)} mi/ano.${counterTxt}`;
  return { ok, needed, threshold, chance, demands: dm, pending: [...hard, ...soft], hard: hard.length, notes, blocked, msg, counter };
}

/** Fim de temporada: avalia as metas contratuais, paga bônus e ajusta a moral. */
export function settleGoals(career: Career) {
  for (const st of Object.values(career.drivers)) {
    const g = st.terms?.goal;
    if (!g || !st.teamId || !career.teams[st.teamId]) continue;
    if (!career.results.some((r) => r.race.some((x) => x.d === st.id))) continue;
    const { met } = goalProgress(career, st.id, g);
    const team = career.teams[st.teamId];
    st.lastGoal = { year: career.year, kind: g.kind, met };
    st.morale = clamp(Math.round(st.morale + (met ? 8 : -6)), 20, 95);
    if (met) team.balance = round1(team.balance - g.bonus);
    if (st.teamId !== career.playerTeamId) continue;
    news(career, met ? 'good' : 'bad', met
      ? `${DRIVERS[st.id].name} cumpriu a meta "${goalLabel(g)}" e recebe bônus de US$ ${g.bonus.toFixed(1)} mi.`
      : `${DRIVERS[st.id].name} não cumpriu a meta "${goalLabel(g)}". A moral do piloto caiu.`);
  }
}
