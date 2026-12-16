// ===== Mercado de pilotos da IA =====
// Na segunda metade da temporada as equipes da IA negociam pré-contratos para o ano seguinte:
// substituem pilotos fracos, disputam destaques, apostam em jovens e renovam quem fica.
// Cada equipe tem um perfil (ponta, intermediária, pequena) e só gasta o que pode pagar.
// O número de mudanças fora do roteiro histórico é limitado por temporada.
import { DRIVERS } from '../data/drivers';
import { LAST_YEAR, SEASONS } from '../data/seasons';
import { expectedOrder, news, playerTeam, standings } from './career';
import { gridFor, gridIds } from './grid';
import { driverDemands, evaluateContract, goalLabel, hash01, pitLabel, seatLabel, suggestGoal, teamTier } from './contracts';
import { contractTeam, driverAge, driverAsk, isEligible, ratingsOf, reputation, teamAttractiveness } from './people';
import { Rng, clamp, round1 } from './rng';
import { marketValue } from './transfer';
import type { Career, ContractTerms, MarketEvent, TeamState } from './types';

const MAX_MOVES = 3; // pré-contratos fora do roteiro histórico por temporada
const MAX_BIDS = 2; // propostas por pilotos do jogador por temporada
const MAX_RENEWALS = 4;
const SHARE = { top: 0.22, mid: 0.14, small: 0.09 }; // fatia do orçamento para um salário

interface Ctx { order: string[]; pts: Map<string, number>; leader: number; attr: Map<string, number>; nextTeams: Set<string> }

interface Offer { teamId: string; driverId: string; salary: number; years: number; terms: ContractTerms; fee: number; replaces: string | null }

/** Equipe em que o piloto corre na próxima temporada segundo a história. */
export function historicalNext(career: Career, id: string): string | null {
  return SEASONS[career.year + 1]?.teams.find((t) => t.drivers.includes(id))?.id ?? null;
}

function makeCtx(career: Career): Ctx {
  const st = standings(career);
  const pts = new Map(st.drivers.map((d) => [d.d, d.pts]));
  const attr = new Map(Object.values(career.teams).map((t) => [t.id, teamAttractiveness(career, t)]));
  const nextTeams = new Set(gridIds(career, career.year + 1)); // grid dinâmico: sem quem sai, com quem chega
  return { order: expectedOrder(career), pts, leader: st.drivers[0]?.pts ?? 0, attr, nextTeams };
}

const tierOf = (career: Career, ctx: Ctx, teamId: string) => teamTier(career, teamId, ctx.order);

/** Nota que a equipe dá a um piloto: desempenho, experiência e potencial, conforme o perfil. */
export function teamInterest(career: Career, ctx: Ctx, teamId: string, id: string) {
  const r = ratingsOf(career, id).overall;
  const age = driverAge(id, career.year);
  const perf = ctx.leader > 0 ? (ctx.pts.get(id) ?? 0) / ctx.leader : 0;
  const exp = Math.min(1, (career.drivers[id]?.career.starts ?? 0) / 60);
  const potential = age <= 23 ? (23 - age) * 1.2 : 0;
  const { tier } = tierOf(career, ctx, teamId);
  let s = r + perf * 8 + exp * 3;
  if (tier === 'top') s += exp * 2 + perf * 4;
  if (tier === 'mid') s += potential * 0.6;
  if (tier === 'small') s += potential + (DRIVERS[id].pay ?? 0) * 0.4;
  if (age >= 35) s -= (age - 34) * 1.5;
  return s;
}

/** Duplas previstas para o ano seguinte: história + pré-contratos já fechados. */
function nextLineup(career: Career, teamId: string) {
  // dupla prevista: história, ou pilotos com contrato no caso das equipes criadas na carreira
  const hist: string[] = gridFor(career, career.year + 1).find((t) => t.id === teamId)?.drivers ?? [];
  const keep = hist.filter((d) => career.drivers[d] && (!career.drivers[d].nextTeamId || career.drivers[d].nextTeamId === teamId));
  const signed = Object.values(career.drivers).filter((s) => s.nextTeamId === teamId).map((s) => s.id);
  return [...new Set([...keep, ...signed])];
}

function aiTeams(career: Career, ctx: Ctx) {
  return Object.values(career.teams).filter((t) => t.id !== career.playerTeamId && ctx.nextTeams.has(t.id));
}

function feed(career: Career, o: Offer, outcome: MarketEvent['outcome'], note: string) {
  const e: MarketEvent = { year: career.year, round: career.round, teamId: o.teamId, driverId: o.driverId, salary: o.salary, years: o.years, terms: o.terms, outcome, note };
  career.marketFeed = [e, ...(career.marketFeed ?? [])].slice(0, 40);
}

export function describeOffer(o: { salary: number; years: number; terms: ContractTerms }) {
  const parts = [`US$ ${o.salary.toFixed(1)} mi/ano`, `${o.years} ano${o.years > 1 ? 's' : ''}`];
  if (o.terms.seat) parts.push(seatLabel(o.terms.seat).toLowerCase());
  if (o.terms.pit !== 'free') parts.push(pitLabel(o.terms.pit).toLowerCase());
  if (o.terms.goal) parts.push(`meta: ${goalLabel(o.terms.goal).toLowerCase()} (bônus US$ ${o.terms.goal.bonus.toFixed(1)} mi)`);
  return parts.join(', ');
}

/** O piloto pode ser alvo desta equipe? Estrelas com vaga em equipe de ponta ficam onde a história manda. */
function available(career: Career, ctx: Ctx, team: TeamState, id: string) {
  const st = career.drivers[id];
  const def = DRIVERS[id];
  if (!st || def.custom || st.nextTeamId || !isEligible(def, career.year + 1)) return false;
  if (contractTeam(st) === career.playerTeamId || driverAge(id, career.year) > 38) return false;
  // quem se aposentou na história não volta (estreantes podem ser contratados um ano antes)
  if (!def.avail.some(([a, b]) => career.year + 1 >= a - 1 && career.year + 1 <= b)) return false;
  const hn = historicalNext(career, id);
  if (hn === team.id) return false;
  if (hn && (tierOf(career, ctx, hn).rank < 3 || reputation(career, id) >= 75)) return false; // estrelas seguem a história
  if (hn && (ctx.attr.get(team.id) ?? 0) < (ctx.attr.get(hn) ?? 0) + 5) return false; // só aceita subir de nível
  return true;
}

function transferFee(career: Career, id: string, buyer: string) {
  const st = career.drivers[id];
  const owner = contractTeam(st);
  if (!owner || owner === buyer || st.contractEnd <= career.year) return 0;
  return marketValue(career, id, 'next').value;
}

function affordable(career: Career, ctx: Ctx, team: TeamState, salary: number, fee: number) {
  const { tier } = tierOf(career, ctx, team.id);
  return salary <= team.budget * SHARE[tier] && team.balance - fee > team.budget * 0.05;
}

/** Monta a proposta da equipe: salário, duração, assento, prioridade e meta conforme o perfil. */
function makeOffer(career: Career, ctx: Ctx, team: TeamState, id: string, mate: string | null, replaces: string | null, rng: Rng): Offer {
  const { tier } = tierOf(career, ctx, team.id);
  const dm = driverDemands(career, id, team.id, 'next');
  const me = teamInterest(career, ctx, team.id, id);
  const other = mate ? teamInterest(career, ctx, team.id, mate) : 0;
  let seat: 1 | 2 | null = me > other + 3 ? 1 : tier === 'top' && driverAge(id, career.year) <= 24 ? 2 : null;
  if (dm.seat1 && tier !== 'top') seat = 1; // equipes menores cedem o posto para atrair o piloto
  const terms: ContractTerms = {
    seat,
    pit: seat === 1 && dm.pit ? 'p1' : 'free',
    goal: dm.goal || rng.chance(0.45) ? suggestGoal(career, team.id, dm.goal ?? (tier === 'small' ? 'top10' : 'points')) : null,
  };
  const salary = round1(driverAsk(career, id) * rng.range(1, 1.15) * (tier === 'top' ? 1.1 : 1));
  const years = clamp(rng.int(1, 3), dm.minYears, dm.maxYears);
  return { teamId: team.id, driverId: id, salary, years, terms, fee: transferFee(career, id, team.id), replaces };
}

/** O piloto avalia a proposta; se recusar com contraproposta, a equipe cobre se couber no orçamento. */
function negotiate(career: Career, ctx: Ctx, o: Offer): Offer | null {
  const team = career.teams[o.teamId];
  const name = DRIVERS[o.driverId].name;
  const ev = evaluateContract(career, o.driverId, { salary: o.salary, years: o.years, terms: o.terms, when: 'next', teamId: o.teamId });
  if (ev.ok) return o;
  if (ev.counter && affordable(career, ctx, team, ev.counter.salary, o.fee)) {
    const c = { ...o, ...ev.counter };
    feed(career, o, 'contraproposta', `${name} pediu ${describeOffer(ev.counter)}; a ${team.short} aceitou.`);
    return c;
  }
  feed(career, o, 'recusada', ev.msg.replace(/ Pretensão estimada.*$/, ''));
  return null;
}

/** Valor que o piloto dá a uma proposta concorrente. */
function offerValue(career: Career, ctx: Ctx, o: Offer) {
  const ask = Math.max(0.3, driverAsk(career, o.driverId));
  return (ctx.attr.get(o.teamId) ?? 0) * 0.15 + (o.salary / ask) * 10 + (o.terms.seat === 1 ? 3 : 0) + hash01(`${o.teamId}|${o.driverId}`) * 2;
}

function execute(career: Career, o: Offer, m: NonNullable<Career['market']>) {
  const st = career.drivers[o.driverId];
  const team = career.teams[o.teamId];
  const owner = contractTeam(st);
  if (o.fee > 0 && owner && career.teams[owner]) {
    team.balance = round1(team.balance - o.fee);
    career.teams[owner].balance = round1(career.teams[owner].balance + o.fee);
  }
  st.nextTeamId = o.teamId;
  st.nextSalary = o.salary;
  st.nextContractEnd = career.year + o.years;
  st.nextTerms = o.terms;
  st.nextReplaces = o.replaces;
  m.moves++;
  m.teams.push(o.teamId);
  const out = o.replaces ? ` ${DRIVERS[o.replaces].name} perde a vaga.` : '';
  const fee = o.fee > 0 ? ` Taxa de US$ ${o.fee.toFixed(1)} mi paga à ${career.teams[owner!]?.short}.` : '';
  news(career, 'market', `${team.name} fecha pré-contrato com ${DRIVERS[o.driverId].name} para ${career.year + 1} (${describeOffer(o)}).${fee}${out}`);
  feed(career, o, 'aceita', `Pré-contrato para ${career.year + 1}.${out}`);
}

/** Uma equipe tenta trocar o piloto mais fraco da dupla prevista; outra pode entrar na disputa. */
function signOne(career: Career, ctx: Ctx, rng: Rng, m: NonNullable<Career['market']>) {
  const teams = aiTeams(career, ctx).sort(() => rng.next() - 0.5);
  for (const team of teams) {
    if (m.teams.includes(team.id)) continue;
    const lineup = nextLineup(career, team.id);
    if (lineup.some((d) => career.drivers[d].nextTeamId === team.id)) continue;
    const hist = lineup.map((d) => ({ d, s: teamInterest(career, ctx, team.id, d) })).sort((a, b) => a.s - b.s);
    if (!hist.length) continue;
    const weak = hist[0];
    const targets = Object.keys(career.drivers)
      .filter((d) => !lineup.includes(d) && available(career, ctx, team, d))
      .map((d) => ({ d, s: teamInterest(career, ctx, team.id, d) }))
      .filter((c) => c.s > weak.s + 6)
      .sort((a, b) => b.s - a.s)
      .slice(0, 3);
    const pick = targets.find((c) => affordable(career, ctx, team, driverAsk(career, c.d), transferFee(career, c.d, team.id)));
    if (!pick) continue;
    // disputa: outra equipe que também precisa de reforço entra na briga
    const rival = teams.find((o) => o.id !== team.id && !m.teams.includes(o.id) && available(career, ctx, o, pick.d)
      && rng.chance(0.5) && nextLineup(career, o.id).some((d) => teamInterest(career, ctx, o.id, d) + 6 < teamInterest(career, ctx, o.id, pick.d))
      && affordable(career, ctx, o, driverAsk(career, pick.d), transferFee(career, pick.d, o.id)));
    const bidders = rival ? [team, rival] : [team];
    const offers: Offer[] = [];
    for (const b of bidders) {
      const lu = nextLineup(career, b.id).map((d) => ({ d, s: teamInterest(career, ctx, b.id, d) })).sort((a, z) => a.s - z.s);
      const o = makeOffer(career, ctx, b, pick.d, lu[1]?.d ?? null, lu[0]?.d ?? null, rng);
      feed(career, o, 'proposta', `${b.name} oferece ${describeOffer(o)}.`);
      const res = negotiate(career, ctx, o);
      if (res) offers.push(res);
    }
    if (!offers.length) { m.teams.push(team.id); return; }
    const best = offers.sort((a, b) => offerValue(career, ctx, b) - offerValue(career, ctx, a))[0];
    if (offers.length > 1) {
      const loser = offers.find((o) => o !== best)!;
      news(career, 'market', `Disputa no mercado: ${career.teams[best.teamId].short} e ${career.teams[loser.teamId].short} queriam ${DRIVERS[pick.d].name}, que escolheu a ${career.teams[best.teamId].name}.`);
      m.teams.push(loser.teamId);
    }
    execute(career, best, m);
    return;
  }
}

/** Renova com quem segue na equipe no ano seguinte (coerente com a história). */
function renewOne(career: Career, ctx: Ctx, rng: Rng, m: NonNullable<Career['market']>) {
  const cands = Object.values(career.drivers).filter((s) => s.teamId && s.teamId !== career.playerTeamId && !s.nextTeamId
    && s.contractEnd <= career.year && historicalNext(career, s.id) === s.teamId && ctx.nextTeams.has(s.teamId));
  if (!cands.length) return;
  const st = rng.pick(cands);
  const team = career.teams[st.teamId!];
  const perf = ctx.leader > 0 ? (ctx.pts.get(st.id) ?? 0) / ctx.leader : 0;
  const years = rng.int(1, 2);
  const o: Offer = {
    teamId: team.id, driverId: st.id, salary: round1(Math.max(st.salary, driverAsk(career, st.id)) * (1 + perf * 0.15)), years,
    terms: st.terms ?? { seat: null, pit: 'free', goal: null }, fee: 0, replaces: null,
  };
  st.nextTeamId = team.id;
  st.nextSalary = o.salary;
  st.nextContractEnd = career.year + years;
  st.nextTerms = o.terms;
  st.nextReplaces = null;
  m.renewals++;
  news(career, 'market', `${DRIVERS[st.id].name} renova com a ${team.name} até ${career.year + years} (${describeOffer(o)}).`);
  feed(career, o, 'renovação', `Renovação até ${career.year + years}.`);
}

/** Uma equipe da IA tenta tirar do jogador um piloto em fim de contrato. */
function bidForPlayerDriver(career: Career, ctx: Ctx, rng: Rng, m: NonNullable<Career['market']>) {
  const pt = career.playerTeamId;
  const mine = Object.values(career.drivers).filter((s) => s.teamId === pt && s.contractEnd <= career.year && !s.nextTeamId
    && isEligible(DRIVERS[s.id], career.year + 1) && !career.rivalBids?.some((b) => b.driverId === s.id && b.year === career.year));
  if (!mine.length) return;
  const st = rng.pick(mine);
  for (const team of aiTeams(career, ctx).sort(() => rng.next() - 0.5)) {
    if (m.teams.includes(team.id)) continue;
    const lu = nextLineup(career, team.id).map((d) => ({ d, s: teamInterest(career, ctx, team.id, d) })).sort((a, b) => a.s - b.s);
    if (!lu.length || teamInterest(career, ctx, team.id, st.id) < lu[0].s + 4) continue;
    if ((ctx.attr.get(team.id) ?? 0) < (ctx.attr.get(pt) ?? 0) - 15) continue;
    const o = makeOffer(career, ctx, team, st.id, lu[1]?.d ?? null, lu[0].d, rng);
    if (!affordable(career, ctx, team, o.salary, 0)) continue;
    career.rivalBids = [...(career.rivalBids ?? []), { driverId: st.id, teamId: team.id, year: career.year, salary: o.salary, years: o.years, terms: o.terms, replaces: o.replaces }];
    m.bids++;
    m.teams.push(team.id);
    news(career, 'market', `A ${team.name} fez uma proposta a ${DRIVERS[st.id].name} para ${career.year + 1}: ${describeOffer(o)}. Renove cobrindo a oferta ou ele sairá ao fim do contrato.`);
    feed(career, o, 'proposta', `Proposta pelo piloto da ${playerTeam(career).short}.`);
    return;
  }
}

/** Chamado ao fim de cada GP: a partir de 40% da temporada as equipes da IA vão ao mercado. */
export function aiMarketTick(career: Career) {
  if (career.year >= LAST_YEAR || !SEASONS[career.year + 1]) return;
  if (career.save?.kind === 'alt' && career.save.keepLineups) return;
  const total = career.calendar.length;
  if (career.round < Math.ceil(total * 0.4)) return;
  if (!career.market || career.market.year !== career.year) career.market = { year: career.year, moves: 0, bids: 0, renewals: 0, teams: [] };
  const m = career.market;
  const rng = new Rng(Math.floor(hash01(`${career.id}|${career.year}|${career.round}|mercado`) * 4294967295));
  const ctx = makeCtx(career);
  if (m.renewals < MAX_RENEWALS && rng.chance(0.5)) renewOne(career, ctx, rng, m);
  if (m.moves < MAX_MOVES && rng.chance(0.3 + 0.2 * (career.round / total))) signOne(career, ctx, rng, m);
  if (m.bids < MAX_BIDS && rng.chance(0.2)) bidForPlayerDriver(career, ctx, rng, m);
}

/** Aplica as propostas aceitas por pilotos do jogador que não renovaram (virada de temporada). */
export function applyRivalBids(career: Career, playerTeamId: string, nextYear: number, teams: Record<string, TeamState>) {
  for (const b of career.rivalBids ?? []) {
    const st = career.drivers[b.driverId];
    if (!st || b.year !== nextYear - 1 || !teams[b.teamId]) continue;
    if (st.teamId !== playerTeamId || st.nextTeamId) continue;
    if (st.contractEnd >= nextYear) {
      news(career, 'market', `${DRIVERS[b.driverId].name} recusou a proposta da ${teams[b.teamId].name} e segue na equipe.`);
      continue;
    }
    st.nextTeamId = b.teamId;
    st.nextSalary = b.salary;
    st.nextContractEnd = b.year + b.years;
    st.nextTerms = b.terms;
    st.nextReplaces = b.replaces;
    news(career, 'market', `${DRIVERS[b.driverId].name} aceitou a proposta da ${teams[b.teamId].name} e deixa a sua equipe.`);
  }
  career.rivalBids = undefined;
}

