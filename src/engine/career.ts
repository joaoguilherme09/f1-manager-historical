import { DRIVERS, registerCustomDrivers } from '../data/drivers';
import { getRegs } from '../data/regulations';
import { LAST_YEAR, SEASONS, historicalContractEnd } from '../data/seasons';
import { aiDevelop, aiStaffMarket } from './ai';
import { aiMarketTick, applyRivalBids } from './aiMarket';
import { computeAttrs, facilityUpkeep, initialParts, overallScore, progressFacility, progressProjects, staffRating } from './car';
import {
  TEAM_ROLES, contractTeam, driverAsk, driverRatings, ensureDriverState, evaluateDriverOffer, freeAgents, generateStaffPool, isEligible,
  makeStaff, ratingsOf, reserveAsk, reserveDriver, salaryFor, staffAsk, teamDrivers,
} from './people';
import { evaluateContract, noTerms, settleGoals } from './contracts';
import { aiEngineTick, announceEngineChanges, engineCostFor, ensureEngineContracts, withContractedEngine } from './engines';
import { applyTakeovers, ensureRegistry, entrantOf, evolveEntrants, gridFor, gridSeasonEnd, gridState, gridTick, recordSeason, setupEntrant, teamRecord } from './grid';
import { aiOwnEngineTick, applyOwnEngineTeam, ownEngineRaceCost, ownEngineSeasonTransition, ownEngineTick, withOwnEngine } from './powerunit';
import { makeCustomDriver, type CustomDriverInput } from './customDriver';
import { paddockAfterRace, paddockSeasonEnd, paddockSeasonStart } from './paddock';
import { sponsorFactor } from './paddock/reputation';
import { Rng, clamp, round1 } from './rng';
import { clearOldTalks, hasAgreedFee } from './transfer';
import type {
  Career, ContractTerms, Difficulty, EventResult, FacilityId, NewsItem, RaceEntryResult, SeasonSummary, SeasonTeamDef, SimMode, StaffRole, TeamState, WeekendState,
} from './types';

export const SAVE_VERSION = 1;

export function rngOf(career: Career) { return new Rng(career.rng); }
export function commit(career: Career, rng: Rng) { career.rng = rng.state; }

export function news(career: Career, type: NewsItem['type'], text: string) {
  career.news.unshift({ id: Math.random().toString(36).slice(2), year: career.year, round: career.round, type, text });
  if (career.news.length > 80) career.news.length = 80;
}

export const playerTeam = (c: Career) => c.teams[c.playerTeamId];

function initFacilities(prestige: number, rng: Rng): Record<FacilityId, number> {
  const base = prestige >= 90 ? 5 : prestige >= 75 ? 4 : prestige >= 58 ? 3 : prestige >= 42 ? 2 : 1;
  const f = (d = 0) => clamp(base + d + (rng.chance(0.3) ? -1 : 0), 1, 5);
  return { windTunnel: f(), cfd: f(), simulator: f(), factory: f(), marketing: f() };
}

export function buildTeam(def: SeasonTeamDef, year: number, rng: Rng, prev?: TeamState, devDelta = 0): TeamState {
  const regs = getRegs(year);
  const parts = initialParts(def, year, rng);
  if (prev) {
    (Object.keys(parts) as (keyof typeof parts)[]).forEach((k) => {
      if (k !== 'engine') parts[k] = clamp(parts[k] + (devDelta / 11) * regs.carryOver * 1.5, 30, 100);
    });
  }
  return {
    id: def.id, name: def.name, short: def.short, chassis: def.chassis, engine: def.engine, engineLabel: def.engineLabel, works: def.works,
    color: def.color, color2: def.color2, parts, aeroBias: def.aeroBias, reliabilityBase: def.reliability,
    balance: prev ? prev.balance : round1(def.budget * 0.12), budget: def.budget, prestige: prev ? round1(prev.prestige * 0.5 + def.prestige * 0.5) : def.prestige,
    facilities: prev ? prev.facilities : initFacilities(def.prestige, rng), facUpgrade: prev?.facUpgrade ?? null, projects: [], devGain: 0,
    seasonSpend: 0, engineUses: {}, enginePenaltyPending: {}, ledger: [], lastConstructorPos: prev?.lastConstructorPos ?? 5,
  };
}

function staffTeam(career: Career, team: TeamState, rng: Rng) {
  for (const role of TEAM_ROLES) {
    const s = makeStaff(rng, role, rng.normal(42 + team.prestige * 0.45, 6), team.id, career.year);
    career.staff[s.id] = s;
  }
}

export function expectedOrder(career: Career): string[] {
  return [...career.teamOrder].sort((a, b) => overallScore(computeAttrs(career.teams[b], career.year)) - overallScore(computeAttrs(career.teams[a], career.year)));
}

function setObjective(career: Career) {
  const exp = expectedOrder(career).indexOf(career.playerTeamId) + 1;
  const d = career.difficulty;
  career.board.objective = clamp(d === 'facil' ? exp + 1 : d === 'dificil' ? exp - 1 : exp, 1, career.teamOrder.length);
}

export function seatDriver(career: Career, d: string, teamId: string, endYear: number) {
  const st = ensureDriverState(career, d);
  st.reserveOf = null;
  const r = driverRatings(DRIVERS[d], career.year, st.form);
  const def = DRIVERS[d];
  st.teamId = teamId;
  st.contractEnd = endYear;
  st.salary = round1(Math.max(0.3, salaryFor(r.overall) - (def.pay ?? 0) * 0.4));
  st.terms = undefined;
}

function seatReserve(career: Career, d: string, teamId: string, endYear: number) {
  const st = ensureDriverState(career, d);
  st.teamId = null;
  st.reserveOf = teamId;
  st.contractEnd = endYear;
  st.salary = reserveAsk(career, d);
}

function bestFreeAgent(career: Career, budget: number, exclude: Set<string>): string | null {
  const fa = freeAgents(career).filter((d) => !exclude.has(d));
  if (!fa.length) {
    const any = Object.values(DRIVERS).filter((d) => {
      const age = career.year - d.born;
      return age >= 18 && age <= 40 && !career.drivers[d.id]?.teamId && !career.drivers[d.id]?.reserveOf && !exclude.has(d.id);
    }).map((d) => d.id);
    return any.sort((a, b) => ratingsOf(career, b).overall - ratingsOf(career, a).overall)[0] ?? null;
  }
  const poor = budget < 120;
  return fa.sort((a, b) => {
    const sa = ratingsOf(career, a).overall + (poor ? (DRIVERS[a].pay ?? 0) * 0.3 : 0);
    const sb = ratingsOf(career, b).overall + (poor ? (DRIVERS[b].pay ?? 0) * 0.3 : 0);
    return sb - sa;
  })[0];
}

// ---------- Criação ----------
export interface NewCareerOpts { name: string; year: number; teamId: string; difficulty: Difficulty; simMode: SimMode; slot: string; customDriver?: CustomDriverInput | null; alt?: boolean }

export function createCareer(o: NewCareerOpts): Career {
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
  const rng = new Rng(seed);
  const def = SEASONS[o.year];
  const career: Career = {
    version: SAVE_VERSION, save: { kind: o.alt ? 'alt' : 'main' }, id: rng.id('c'), slot: o.slot, name: o.name || 'Minha carreira', createdAt: Date.now(), updatedAt: Date.now(),
    difficulty: o.difficulty, simMode: o.simMode, autoPause: true, playerTeamId: o.teamId, startYear: o.year, year: o.year, rng: 0,
    teams: {}, teamOrder: def.teams.map((t) => t.id), drivers: {}, staff: {}, calendar: def.calendar, round: 0, results: [], weekend: null,
    history: [], news: [], phase: 'season', board: { objective: 5, satisfaction: 60, warnings: 0 },
    stats: { races: 0, wins: 0, podiums: 0, poles: 0, titles: 0, cTitles: 0 },
  };
  if (o.customDriver) career.customDrivers = [makeCustomDriver(o.customDriver, o.year)];
  registerCustomDrivers(career.customDrivers);
  Object.keys(DRIVERS).forEach((d) => ensureDriverState(career, d));
  for (const t of def.teams) {
    const team = buildTeam(t, o.year, rng);
    career.teams[t.id] = team;
    staffTeam(career, team, rng);
    t.drivers.forEach((d) => seatDriver(career, d, t.id, historicalContractEnd(d, t.id, o.year)));
  }
  const createdTeam = o.customDriver?.teamId;
  for (const d of career.customDrivers ?? []) if (createdTeam && career.teams[createdTeam]) seatReserve(career, d.id, createdTeam, o.year + 1);
  // posição "anterior" estimada por prestígio (para prêmios e restrições)
  [...def.teams].sort((a, b) => b.prestige - a.prestige).forEach((t, i) => (career.teams[t.id].lastConstructorPos = i + 1));
  generateStaffPool(career, rng);
  career.teamOrder = expectedOrder(career);
  setObjective(career);
  ensureEngineContracts(career);
  ensureRegistry(career); // histórico das equipes começa com o grid inicial
  const regs = getRegs(o.year);
  news(career, 'info', `Bem-vindo à ${career.teams[o.teamId].name}! Temporada ${o.year}: ${regs.notes[0]}.`);
  news(career, 'board', `Objetivo da diretoria: terminar em ${career.board.objective}º no Mundial de Construtores.`);
  commit(career, rng);
  return career;
}

// ---------- Classificações ----------
export interface DriverStanding { d: string; t: string; pts: number; wins: number; podiums: number; best: number[] }
export interface TeamStanding { t: string; pts: number; wins: number; podiums: number }

export function standings(career: Career, results: EventResult[] = career.results) {
  const dm = new Map<string, DriverStanding>();
  const tm = new Map<string, TeamStanding>();
  const addRows = (rows: RaceEntryResult[], race: boolean) => {
    for (const r of rows) {
      const ds = dm.get(r.d) ?? { d: r.d, t: r.t, pts: 0, wins: 0, podiums: 0, best: [] };
      ds.t = r.t; ds.pts += r.pts;
      if (race && r.pos) { ds.best.push(r.pos); if (r.pos === 1) ds.wins++; if (r.pos <= 3) ds.podiums++; }
      dm.set(r.d, ds);
      const ts = tm.get(r.t) ?? { t: r.t, pts: 0, wins: 0, podiums: 0 };
      ts.pts += r.pts;
      if (race && r.pos === 1) ts.wins++;
      if (race && r.pos && r.pos <= 3) ts.podiums++;
      tm.set(r.t, ts);
    }
  };
  for (const ev of results) { addRows(ev.race, true); if (ev.sprint) addRows(ev.sprint, false); }
  // garante todos os pilotos/equipes ativos
  for (const t of career.teamOrder) {
    if (!tm.has(t)) tm.set(t, { t, pts: 0, wins: 0, podiums: 0 });
    for (const d of teamDrivers(career, t).slice(0, 2)) if (!dm.has(d)) dm.set(d, { d, t, pts: 0, wins: 0, podiums: 0, best: [] });
  }
  const cb = (a: number[], b: number[]) => {
    const sa = [...a].sort((x, y) => x - y), sb = [...b].sort((x, y) => x - y);
    for (let i = 0; i < Math.max(sa.length, sb.length); i++) { const x = sa[i] ?? 99, y = sb[i] ?? 99; if (x !== y) return x - y; }
    return 0;
  };
  const drivers = [...dm.values()].sort((a, b) => b.pts - a.pts || b.wins - a.wins || cb(a.best, b.best));
  const constructors = [...tm.values()].filter((t) => career.teams[t.t]).sort((a, b) => b.pts - a.pts || b.wins - a.wins || b.podiums - a.podiums);
  return { drivers, constructors };
}

export function constructorPos(career: Career, teamId: string) {
  return standings(career).constructors.findIndex((c) => c.t === teamId) + 1;
}

// ---------- Finanças ----------
export function raceFinance(career: Career, team: TeamState) {
  const races = career.calendar.length;
  const regs = getRegs(career.year);
  const byPrestige = Object.values(career.teams).sort((a, b) => b.prestige - a.prestige).map((t) => t.id);
  const expPos = byPrestige.indexOf(team.id) + 1;
  const sponsorMult = (0.94 + 0.03 * team.facilities.marketing) * (0.9 + staffRating(career, team.id, 'commercial') / 500) * sponsorFactor(career, team.id);
  const prizeMult = clamp(1 + (expPos - team.lastConstructorPos) * 0.04, 0.8, 1.25);
  const drivers = teamDrivers(career, team.id);
  const pay = drivers.reduce((a, d) => a + (DRIVERS[d].pay ?? 0), 0);
  const sponsors = (team.budget / races) * 0.55 * sponsorMult + pay / races;
  const prize = (team.budget / races) * 0.3 * prizeMult;
  const owner = (team.budget / races) * 0.15;
  let opsAnnual = team.budget * 0.55;
  if (regs.budgetCap) opsAnnual = Math.min(opsAnnual, regs.budgetCap * 0.5);
  const ops = opsAnnual / races;
  const staff = Object.values(career.staff).filter((s) => s.teamId === team.id).reduce((a, s) => a + s.salary, 0) / races;
  const reserve = reserveDriver(career, team.id);
  const drv = [...drivers, ...(reserve ? [reserve] : [])].reduce((a, d) => a + career.drivers[d].salary, 0) / races;
  const engine = engineCostFor(career, team) / races;
  const upkeep = facilityUpkeep(team);
  const ownEngine = ownEngineRaceCost(career, team); // P&D e manutenção do motor próprio
  const income = sponsors + prize + owner;
  const expense = ops + staff + drv + engine + upkeep + ownEngine;
  return {
    income: round1(income), expense: round1(expense),
    items: { sponsors: round1(sponsors), prize: round1(prize), owner: round1(owner), ops: round1(ops), staff: round1(staff), drivers: round1(drv), engine: round1(engine), upkeep: round1(upkeep), ownEngine: round1(ownEngine) },
    capCounted: ops + staff + upkeep,
  };
}

// ---------- Fim de semana ----------
export function finishEvent(career: Career, w: WeekendState, race: RaceEntryResult[], extra: { fastest?: { d: string; time: number }; weather: string; sc: number; vsc: number }) {
  const rng = rngOf(career);
  const ev = career.calendar[career.round];
  const pole = ev.sprint && w.sprintResult ? w.sprintResult[0].d : w.quali.grid[0];
  const result: EventResult = {
    round: career.round, track: ev.track, gp: ev.gp, pole, quali: w.quali.grid, race, sprint: w.sprintResult,
    fastestLap: extra.fastest, weather: extra.weather, sc: extra.sc, vsc: extra.vsc,
  };
  career.results.push(result);

  // estatísticas de carreira
  for (const r of race) {
    const st = career.drivers[r.d];
    if (r.status === 'DNQ') continue; // não largou: grid acima da capacidade do circuito
    st.career.starts++;
    st.career.points += r.pts + (w.sprintResult?.find((s) => s.d === r.d)?.pts ?? 0);
    if (r.pos === 1) st.career.wins++;
    if (r.pos && r.pos <= 3) st.career.podiums++;
    if (r.d === pole) st.career.poles++;
  }
  // moral dos pilotos
  for (const r of race) {
    const st = career.drivers[r.d];
    const mate = race.find((x) => x.t === r.t && x.d !== r.d);
    let dm = r.pts > 0 ? 3 : -1;
    if (r.status !== 'FIN') dm -= 2;
    if (mate && r.pos && mate.pos && mate.pos < r.pos) dm -= 1;
    st.morale = clamp(Math.round(st.morale + dm), 20, 95);
  }
  const pt = career.playerTeamId;
  const mine = race.filter((r) => r.t === pt);
  career.stats.races++;
  career.stats.wins += mine.filter((r) => r.pos === 1).length;
  career.stats.podiums += mine.filter((r) => r.pos && r.pos <= 3).length;
  if (career.drivers[pole]?.teamId === pt) career.stats.poles++;

  // finanças e desenvolvimento de todas as equipes
  const regs = getRegs(career.year);
  for (const team of Object.values(career.teams)) {
    const f = raceFinance(career, team);
    team.balance = round1(team.balance + f.income - f.expense);
    if (regs.budgetCap) team.seasonSpend = round1(team.seasonSpend + f.capCounted);
    if (team.id === pt) team.ledger.push({ round: career.round, income: f.income, expense: f.expense, balance: team.balance });
    const msgs = progressProjects(career, team, rng);
    const fac = progressFacility(team);
    if (team.id === pt && !career.universe) {
      msgs.forEach((m) => news(career, m.includes('sem ganho') ? 'bad' : 'good', m));
      if (fac) news(career, 'good', fac);
    } else {
      aiDevelop(career, team, rng);
    }
  }

  // ordem das equipes e diretoria
  const st = standings(career);
  career.teamOrder = st.constructors.map((c) => c.t);
  const pos = career.teamOrder.indexOf(pt) + 1;
  const target = 50 + (career.board.objective - pos) * 12 + (playerTeam(career).balance < 0 ? -20 : 0);
  career.board.satisfaction = round1(clamp(career.board.satisfaction * 0.8 + target * 0.2, 0, 100));

  const win = race[0];
  const best = mine.filter((r) => r.pos).sort((a, b) => a.pos! - b.pos!)[0];
  news(career, 'race', `${ev.gp}: vitória de ${DRIVERS[win.d].name} (${career.teams[win.t].short}). ${best ? `Seu melhor resultado: ${best.pos}º com ${DRIVERS[best.d].name}.` : 'Seus carros não completaram a prova.'}`);
  if (playerTeam(career).balance < 0) news(career, 'board', 'A diretoria está preocupada com o saldo negativo da equipe.');

  career.weekend = null;
  career.round += 1;
  if (career.round >= career.calendar.length) career.phase = 'seasonEnd';
  aiMarketTick(career);
  commit(career, rng);
  aiEngineTick(career);
  ownEngineTick(career);
  aiOwnEngineTick(career);
  gridTick(career); // candidaturas, aprovações e preparação de novas equipes
  paddockAfterRace(career, w); // imprensa: notícias, rumores, rivalidades e coletivas
}

export function weatherLabel(w: number) {
  return w >= 0.7 ? 'Chuva forte' : w >= 0.3 ? 'Chuva' : w >= 0.12 ? 'Garoa / pista úmida' : 'Seco';
}

// ---------- Fim de temporada ----------
export function seasonSummary(career: Career): SeasonSummary {
  const st = standings(career);
  const pt = career.playerTeamId;
  const champ = st.drivers[0];
  const cc = st.constructors[0];
  return {
    year: career.year, teamId: pt, teamName: playerTeam(career).name,
    playerPos: st.constructors.findIndex((c) => c.t === pt) + 1,
    playerPoints: st.constructors.find((c) => c.t === pt)?.pts ?? 0,
    champion: { d: champ.d, pts: champ.pts, team: career.teams[champ.t]?.name ?? '' },
    constructorChampion: { t: cc.t, name: career.teams[cc.t].name, pts: cc.pts },
    drivers: st.drivers.map((d) => ({ d: d.d, t: d.t, pts: d.pts, wins: d.wins })),
    constructors: st.constructors.map((c) => ({ t: c.t, name: career.teams[c.t].name, pts: c.pts })),
    winners: career.results.map((r) => ({ gp: r.gp, d: r.race[0].d, t: r.race[0].t })),
    playerWins: career.results.reduce((a, r) => a + r.race.filter((x) => x.t === pt && x.pos === 1).length, 0),
    playerPodiums: career.results.reduce((a, r) => a + r.race.filter((x) => x.t === pt && x.pos && x.pos <= 3).length, 0),
    objective: career.board.objective,
    engines: Object.fromEntries(Object.values(career.teams).map((t) => [t.id, t.engine])),
  };
}

// Encerra a temporada: registra histórico e decide o próximo passo
export function closeSeason(career: Career) {
  const sum = seasonSummary(career);
  career.history.push(sum);
  settleGoals(career);
  career.drivers[sum.champion.d].career.titles++;
  if (career.drivers[sum.champion.d].teamId === career.playerTeamId) career.stats.titles++;
  if (sum.constructorChampion.t === career.playerTeamId) career.stats.cTitles++;
  const st = standings(career);
  st.constructors.forEach((c, i) => { if (career.teams[c.t]) career.teams[c.t].lastConstructorPos = i + 1; });
  recordSeason(career, st.constructors, st.drivers[0]?.t ?? null); // histórico das equipes

  // forma dos pilotos: compara com o companheiro de equipe
  for (const t of career.teamOrder) {
    const ds = st.drivers.filter((d) => d.t === t);
    if (ds.length >= 2) {
      const [a, b] = ds;
      career.drivers[a.d].form = clamp(career.drivers[a.d].form * 0.5 + 0.6, -3, 3);
      career.drivers[b.d].form = clamp(career.drivers[b.d].form * 0.5 - 0.3, -3, 3);
    }
  }

  // prestígio
  const byPrestige = Object.values(career.teams).sort((a, b) => b.prestige - a.prestige).map((t) => t.id);
  for (const team of Object.values(career.teams)) {
    const exp = byPrestige.indexOf(team.id) + 1;
    team.prestige = round1(clamp(team.prestige + (exp - team.lastConstructorPos) * 1.5, 15, 100));
  }

  if (career.year >= LAST_YEAR) {
    career.phase = 'finished';
    news(career, 'info', 'Fim da Era Histórica 2010–2021! Confira o resumo da sua carreira.');
    paddockSeasonEnd(career);
    return;
  }
  gridSeasonEnd(career); // crises financeiras, vendas e saídas de equipes
  const next = { teams: gridFor(career, career.year + 1) };
  const pos = sum.playerPos;
  // universo do Driver Career: ninguém é demitido (a equipe observada segue a IA)
  const fired = !career.universe && career.difficulty !== 'facil' && pos > career.board.objective + 1 && career.board.satisfaction < (career.difficulty === 'dificil' ? 40 : 28);
  const sold = gridState(career).entrants.some((e) => e.predecessor === career.playerTeamId && e.debut === career.year + 1); // nova dona mantém o chefe
  const folds = !sold && !next.teams.some((t) => t.id === career.playerTeamId);
  if (fired || folds) {
    career.phase = 'jobMarket';
    const myPrestige = playerTeam(career).prestige;
    const limit = fired ? myPrestige - 3 : myPrestige + 8;
    let offers = next.teams.filter((t) => t.prestige <= limit && t.id !== (fired ? career.playerTeamId : '')).map((t) => t.id);
    if (offers.length < 3) offers = [...next.teams].sort((a, b) => a.prestige - b.prestige).slice(0, 3).map((t) => t.id).filter((id) => id !== (fired ? career.playerTeamId : ''));
    career.jobOffers = offers;
    career.pendingMessage = fired
      ? `A diretoria da ${playerTeam(career).name} decidiu substituí-lo (objetivo ${career.board.objective}º, resultado ${pos}º). Escolha uma das propostas.`
      : `A ${playerTeam(career).name} não disputará a temporada ${career.year + 1}. Escolha uma nova equipe.`;
    news(career, 'board', career.pendingMessage);
  } else {
    career.phase = 'seasonEnd';
  }
  paddockSeasonEnd(career); // campeões, rumores resolvidos e coletiva de encerramento
}

export function startNextSeason(career: Career, newTeamId?: string) {
  const rng = rngOf(career);
  const Y = career.year + 1;
  // compras aprovadas: a nova dona assume a vaga (pilotos, funcionários, motores; o chefe, se for o jogador)
  const takeovers = applyTakeovers(career, Y, rng);
  const bought = new Set(takeovers.values());
  const oldTeams = career.teams;
  const avgDev = Object.values(oldTeams).reduce((a, t) => a + t.devGain, 0) / Math.max(1, Object.values(oldTeams).length);
  const playerOld = career.playerTeamId;
  if (newTeamId) career.playerTeamId = newTeamId;
  const pt = career.playerTeamId;

  ownEngineSeasonTransition(career, Y); // etapas concluídas avançam; incompletas atrasam a estreia
  evolveEntrants(career, Y); // equipes criadas na carreira: chassi conforme o investimento
  // grid dinâmico: história desta carreira + novas equipes (sem número fixo de participantes)
  const def = { teams: gridFor(career, Y), calendar: SEASONS[Y].calendar };
  career.year = Y;
  const teams: Record<string, TeamState> = {};
  for (const t of def.teams) {
    const pred = takeovers.get(t.id);
    const prev = oldTeams[t.id] ?? (pred ? oldTeams[pred] : undefined); // compra: herda carro e instalações
    // contratos de motor que começam em Y trocam o fornecedor; sem contrato vale a história
    const team = buildTeam(withOwnEngine(career, withContractedEngine(career, t, Y), Y), Y, rng, prev, prev ? prev.devGain - avgDev : 0);
    if (t.id === pt && prev) {
      // orçamento do jogador reage aos resultados
      const perf = clamp((prev.lastConstructorPos <= career.board.objective ? 1 : -1) * 0.05 + (career.board.objective - prev.lastConstructorPos) * 0.02, -0.12, 0.15);
      team.budget = round1(t.budget * (1 + perf));
    }
    if (entrantOf(career, t.id) && !oldTeams[t.id]) {
      // estreante: estrutura própria (ou herdada na compra), funcionários disputados no mercado
      teams[t.id] = team;
      setupEntrant(career, team, rng, pred ? oldTeams[pred] : undefined);
      team.lastConstructorPos = def.teams.length;
    } else if (!prev) {
      team.lastConstructorPos = def.teams.length;
      teams[t.id] = team;
      staffTeam(career, team, rng);
    } else teams[t.id] = team;
  }
  // linhagens extintas (a história preserva o registro; equipes compradas seguem como sucessoras)
  for (const id of Object.keys(oldTeams)) {
    if (!teams[id]) {
      Object.values(career.staff).forEach((s) => { if (s.teamId === id) s.teamId = null; });
      Object.values(career.drivers).forEach((d) => { if (d.teamId === id) d.teamId = null; if (d.reserveOf === id) d.reserveOf = null; });
      const rec = teamRecord(career, id);
      if (rec && rec.exit === undefined) rec.exit = Y - 1;
      if (!bought.has(id) && !gridState(career).exits[id] && !entrantOf(career, id)?.exit) news(career, 'market', `${oldTeams[id].name} encerrou as atividades na Fórmula 1.`);
    }
  }
  career.teams = teams;
  career.teamOrder = def.teams.map((t) => t.id);
  ensureRegistry(career); // estreias, mudanças de nome e temporadas disputadas
  ensureEngineContracts(career);
  announceEngineChanges(career, oldTeams, Y);

  // ---- pilotos ----
  const keepLineups = career.save?.kind === 'alt' && !!career.save.keepLineups;
  const reserved = new Set<string>();
  const createdAt = new Map<string, string>(); // pilotos criados ligados a equipes da IA
  const aiSigned = new Set<string>(); // pré-contratos fechados pela IA durante a temporada
  const replaced = new Set<string>(); // "equipe|piloto" que perdeu a vaga para um pré-contrato
  applyRivalBids(career, playerOld, Y, teams);
  for (const st of Object.values(career.drivers)) {
    if (st.nextTeamId) {
      if (teams[st.nextTeamId]) {
        st.teamId = st.nextTeamId; st.reserveOf = null; st.salary = st.nextSalary ?? st.salary; st.contractEnd = st.nextContractEnd ?? Y;
        st.terms = st.nextTerms;
        if (st.nextTeamId !== pt) aiSigned.add(st.id);
        if (st.nextReplaces) replaced.add(`${st.nextTeamId}|${st.nextReplaces}`);
      }
      st.nextTeamId = undefined; st.nextSalary = undefined; st.nextContractEnd = undefined;
    } else if (st.nextTerms) st.terms = st.nextTerms; // renovação com novas condições
    st.nextTerms = undefined; st.nextReplaces = undefined;
    const owner = contractTeam(st);
    if (DRIVERS[st.id].custom && owner && owner !== pt) createdAt.set(st.id, owner);
    if (st.reserveOf) {
      const stays = st.reserveOf === pt && st.contractEnd >= Y && isEligible(DRIVERS[st.id], Y);
      if (stays) reserved.add(st.id);
      else {
        if (st.reserveOf === pt) news(career, 'market', `${DRIVERS[st.id].name} deixou o posto de reserva ao fim do contrato.`);
        st.reserveOf = null;
      }
    } else if (st.teamId === pt && st.contractEnd >= Y && teams[pt]) reserved.add(st.id);
    else if (aiSigned.has(st.id) && isEligible(DRIVERS[st.id], Y)) { /* pré-contrato da IA: já tem vaga */ }
    else if (keepLineups && st.teamId && st.teamId !== pt && teams[st.teamId] && isEligible(DRIVERS[st.id], Y)) {
      st.contractEnd = Math.max(st.contractEnd, Y); // carreira alternativa: a dupla personalizada continua
    }
    else if (st.teamId === pt && st.contractEnd < Y) {
      news(career, 'market', `${DRIVERS[st.id].name} deixou a equipe ao fim do contrato.`);
      st.teamId = null;
    } else if (st.teamId && st.teamId !== pt) st.teamId = null; // IA será reatribuída pela história
    else if (st.teamId === pt && !teams[pt]) st.teamId = null;
    st.form = round1(st.form * 0.5);
  }
  // se o jogador mudou de equipe, os pilotos antigos ficam livres
  if (newTeamId && newTeamId !== playerOld) {
    for (const st of Object.values(career.drivers)) if (reserved.has(st.id) && contractTeam(st) !== pt) reserved.delete(st.id);
  }
  // equipes da IA recebem as duplas históricas
  const aiTeams = def.teams.filter((t) => t.id !== pt).sort((a, b) => b.prestige - a.prestige);
  for (const t of aiTeams) {
    for (const h of t.drivers) {
      if (teamDrivers(career, t.id).length >= 2) break; // dupla mantida (carreira alternativa)
      const st = ensureDriverState(career, h);
      if (reserved.has(h) || st.teamId || replaced.has(`${t.id}|${h}`)) continue;
      seatDriver(career, h, t.id, historicalContractEnd(h, t.id, Y));
    }
  }
  // piloto criado em equipe da IA: vira titular se superar o pior da dupla; senão, segue como reserva
  for (const [d, t] of createdAt) {
    if (!isEligible(DRIVERS[d], Y) || career.drivers[d].teamId === t) continue; // já mantido como titular
    const seats = teamDrivers(career, t).sort((a, b) => ratingsOf(career, a).overall - ratingsOf(career, b).overall);
    if (seats.length < 2 || ratingsOf(career, d).overall > ratingsOf(career, seats[0]).overall) {
      if (seats.length >= 2) career.drivers[seats[0]].teamId = null;
      seatDriver(career, d, t, Y + 1);
      news(career, 'market', `${DRIVERS[d].name} será titular da ${teams[t].name} em ${Y}.`);
    } else seatReserve(career, d, t, Y + 1);
  }
  // piloto criado livre: a equipe de maior prestígio em que ele seja claramente melhor o contrata
  for (const { id } of career.customDrivers ?? []) {
    if (contractTeam(career.drivers[id]) || createdAt.has(id) || !isEligible(DRIVERS[id], Y)) continue;
    for (const t of aiTeams) {
      const seats = teamDrivers(career, t.id).sort((a, b) => ratingsOf(career, a).overall - ratingsOf(career, b).overall);
      if (seats.length >= 2 && ratingsOf(career, id).overall < ratingsOf(career, seats[0]).overall + 2) continue;
      if (seats.length >= 2) career.drivers[seats[0]].teamId = null;
      seatDriver(career, id, t.id, Y + 1);
      news(career, 'market', `${DRIVERS[id].name} assina com a ${t.name} para ${Y}.`);
      break;
    }
  }
  for (const t of aiTeams) {
    while (teamDrivers(career, t.id).length < 2) {
      const fa = bestFreeAgent(career, t.budget, reserved);
      if (!fa) break;
      seatDriver(career, fa, t.id, Y + rng.int(0, 1));
      news(career, 'market', `${DRIVERS[fa].name} assina com a ${t.name} (vaga aberta por mudanças no mercado).`);
    }
  }
  // vagas do jogador
  const pDef = def.teams.find((t) => t.id === pt)!;
  for (const h of pDef.drivers) {
    if (teamDrivers(career, pt).length >= 2) break;
    if (!career.drivers[h].teamId) {
      seatDriver(career, h, pt, historicalContractEnd(h, pt, Y));
      news(career, 'market', `${DRIVERS[h].name} foi contratado para preencher a vaga (dupla histórica de ${Y}).`);
    }
  }
  while (teamDrivers(career, pt).length < 2) {
    const fa = bestFreeAgent(career, teams[pt].budget, new Set());
    if (!fa) break;
    seatDriver(career, fa, pt, Y);
    news(career, 'market', `${DRIVERS[fa].name} foi contratado automaticamente para preencher a vaga.`);
  }
  // garante no máximo 2 por equipe
  for (const t of career.teamOrder) {
    const ds = teamDrivers(career, t);
    ds.slice(2).forEach((d) => { career.drivers[d].teamId = null; });
  }
  // quem ficou sem contrato perde as condições contratuais
  for (const st of Object.values(career.drivers)) if (!contractTeam(st)) st.terms = undefined;

  // ---- funcionários ----
  for (const s of Object.values(career.staff)) {
    if (s.teamId === pt && s.contractEnd < Y) {
      s.contractEnd = Y + 1; s.salary = round1(s.salary * 1.05);
      news(career, 'info', `Contrato de ${s.name} renovado automaticamente (+5%).`);
    }
    s.age += 1;
    if (s.age > 58) s.rating = round1(Math.max(30, s.rating - rng.range(0, 2)));
    else if (s.age < 40) s.rating = round1(Math.min(97, s.rating + rng.range(0, 2)));
  }
  aiStaffMarket(career, rng);
  // confiabilidade do motor próprio depois das mudanças na equipe técnica
  for (const team of Object.values(career.teams)) applyOwnEngineTeam(career, team, Y);

  career.calendar = def.calendar;
  career.round = 0;
  career.results = [];
  career.weekend = null;
  career.phase = 'season';
  career.jobOffers = undefined;
  clearOldTalks(career);
  career.pendingMessage = null;
  career.teamOrder = expectedOrder(career);
  setObjective(career);
  career.board.satisfaction = newTeamId && newTeamId !== playerOld ? 60 : round1(career.board.satisfaction * 0.5 + 30);
  const regs = getRegs(Y);
  news(career, 'info', `Temporada ${Y} começou! ${regs.notes.slice(0, 2).join('; ')}.`);
  news(career, 'board', `Objetivo da diretoria: ${career.board.objective}º no Mundial de Construtores.`);
  commit(career, rng);
  paddockSeasonStart(career, oldTeams); // lançamentos, testes, aposentadorias, estreias e coletiva
}

// ---------- Mercado: pilotos ----------
export function playerSeatsNext(career: Career) {
  const pt = career.playerTeamId;
  const staying = Object.values(career.drivers).filter((d) => d.teamId === pt && d.contractEnd > career.year).length;
  const pre = Object.values(career.drivers).filter((d) => d.nextTeamId === pt).length;
  return staying + pre;
}

export function releaseDriver(career: Career, d: string): string | null {
  const st = career.drivers[d];
  if (contractTeam(st) !== career.playerTeamId) return 'Piloto não pertence à sua equipe.';
  const comp = round1(st.salary * 0.5 * (st.contractEnd - career.year + 1));
  const team = playerTeam(career);
  team.balance = round1(team.balance - comp);
  st.teamId = null;
  st.reserveOf = null;
  news(career, 'market', `${DRIVERS[d].name} foi dispensado (indenização de US$ ${comp.toFixed(1)} mi).`);
  return null;
}

export function signDriver(career: Career, d: string, salary: number, years: number, when: 'now' | 'next', terms: ContractTerms = noTerms()): { ok: boolean; msg: string } {
  const pt = career.playerTeamId;
  const team = playerTeam(career);
  const st = career.drivers[d];
  if (!isEligible(DRIVERS[d], career.year) && !(when === 'next' && isEligible(DRIVERS[d], career.year + 1))) return { ok: false, msg: 'Piloto indisponível nesta época.' };
  const owner = contractTeam(st);
  if (owner === pt && when === 'now') return { ok: false, msg: 'Piloto já está na sua equipe.' };
  if (when === 'now' && teamDrivers(career, pt).length >= 2) return { ok: false, msg: 'Você já tem dois pilotos. Dispense um antes de contratar para agora.' };
  if (when === 'next') {
    if (career.year >= LAST_YEAR) return { ok: false, msg: 'Não há temporada seguinte na era histórica.' };
    if (playerSeatsNext(career) >= 2 && owner !== pt) return { ok: false, msg: 'Suas duas vagas para a próxima temporada já estão ocupadas.' };
    if (st.nextTeamId && st.nextTeamId !== pt && career.teams[st.nextTeamId]) return { ok: false, msg: `${DRIVERS[d].name} já assinou pré-contrato com a ${career.teams[st.nextTeamId].name} para ${career.year + 1}.` };
  }
  const ev = evaluateContract(career, d, { salary, years, terms, when });
  if (!ev.ok) return { ok: false, msg: ev.msg };
  const seller = owner && owner !== pt ? owner : null;
  const needsFee = !!seller && (when === 'now' || st.contractEnd > career.year);
  const fee = needsFee ? hasAgreedFee(career, d, when) : 0;
  if (fee === null) return { ok: false, msg: `Acerte primeiro a taxa de transferência com a ${career.teams[seller!].name}.` };
  if (fee > 0 && team.balance < fee) return { ok: false, msg: `Saldo insuficiente para a taxa de transferência (US$ ${fee.toFixed(1)} mi).` };
  team.balance = round1(team.balance - fee);
  if (fee && seller && career.teams[seller]) career.teams[seller].balance = round1(career.teams[seller].balance + fee);
  if (career.talks) delete career.talks[d];
  const buy = fee;
  const rng = rngOf(career);
  if (when === 'now') {
    const oldTeam = st.teamId;
    st.teamId = pt; st.reserveOf = null; st.salary = salary; st.contractEnd = career.year + years - 1; st.terms = terms;
    if (oldTeam && oldTeam !== pt && career.teams[oldTeam]) {
      const fa = reserveDriver(career, oldTeam) ?? bestFreeAgent(career, career.teams[oldTeam].budget, new Set([d]));
      if (fa) { seatDriver(career, fa, oldTeam, career.year); news(career, 'market', `${career.teams[oldTeam].name} contrata ${DRIVERS[fa].name} como substituto.`); }
    }
    news(career, 'market', `${DRIVERS[d].name} assina com a ${team.name} até ${st.contractEnd}${buy ? ` (transferência: US$ ${buy.toFixed(1)} mi pagos à ${career.teams[seller!]?.name ?? 'equipe anterior'})` : ''}.`);
  } else {
    if (owner === pt) { st.contractEnd = career.year + years; st.salary = salary; st.nextTerms = terms; }
    else { st.nextTeamId = pt; st.nextSalary = salary; st.nextContractEnd = career.year + years; st.nextTerms = terms; }
    if (career.rivalBids) career.rivalBids = career.rivalBids.filter((b) => b.driverId !== d); // o piloto fica: proposta rival recusada
    news(career, 'market', `${DRIVERS[d].name} acertou com a ${team.name} para ${career.year + 1}${years > 1 ? `–${career.year + years}` : ''}${buy ? ` (transferência: US$ ${buy.toFixed(1)} mi)` : ''}.`);
  }
  commit(career, rng);
  return { ok: true, msg: ev.msg };
}

// ---------- Piloto reserva ----------
export function signReserve(career: Career, d: string, salary: number, years: number): { ok: boolean; msg: string } {
  const pt = career.playerTeamId;
  const st = career.drivers[d];
  if (!isEligible(DRIVERS[d], career.year)) return { ok: false, msg: 'Piloto indisponível nesta época.' };
  if (contractTeam(st)) return { ok: false, msg: 'Somente pilotos livres podem ser contratados como reserva.' };
  if (reserveDriver(career, pt)) return { ok: false, msg: 'Você já tem um piloto reserva.' };
  const ev = evaluateDriverOffer(career, d, salary, years, true);
  if (!ev.ok) return ev;
  st.reserveOf = pt; st.salary = salary; st.contractEnd = career.year + years - 1;
  news(career, 'market', `${DRIVERS[d].name} assina como piloto reserva da ${playerTeam(career).name} até ${st.contractEnd}.`);
  return { ok: true, msg: ev.msg };
}

/** Salário do reserva ao virar titular (nunca menor que o atual). */
export function promotionSalary(career: Career, d: string) {
  return Math.max(career.drivers[d].salary, driverAsk(career, d));
}

/** Promove o reserva do jogador; o titular escolhido vira o novo reserva. Com vaga aberta, starterId é null. */
export function promoteReserve(career: Career, starterId: string | null): { ok: boolean; msg: string } {
  const pt = career.playerTeamId;
  const id = reserveDriver(career, pt);
  if (!id) return { ok: false, msg: 'Sua equipe não tem piloto reserva.' };
  if (career.weekend) return { ok: false, msg: 'Termine o fim de semana de GP antes de trocar os titulares.' };
  if (!isEligible(DRIVERS[id], career.year)) return { ok: false, msg: 'Piloto indisponível nesta época.' };
  const starters = teamDrivers(career, pt);
  if (starterId ? !starters.includes(starterId) : starters.length >= 2) return { ok: false, msg: 'Escolha um dos titulares para virar reserva.' };
  const up = career.drivers[id];
  up.salary = promotionSalary(career, id);
  up.teamId = pt; up.reserveOf = null;
  up.morale = clamp(up.morale + 10, 20, 95);
  if (starterId) {
    const down = career.drivers[starterId];
    down.teamId = null; down.reserveOf = pt;
    down.morale = clamp(down.morale - 10, 20, 95);
    // os motores pertencem ao carro: quem assume herda o uso e as punições
    const team = playerTeam(career);
    team.engineUses[id] = team.engineUses[starterId] ?? 1;
    team.enginePenaltyPending[id] = team.enginePenaltyPending[starterId] ?? 0;
  }
  const msg = `${DRIVERS[id].name} foi promovido a titular${starterId ? `; ${DRIVERS[starterId].name} passa a ser o reserva` : ''}.`;
  news(career, 'market', msg);
  return { ok: true, msg };
}

// ---------- Mercado: funcionários ----------
export function hireStaff(career: Career, staffId: string, salary: number): { ok: boolean; msg: string } {
  const s = career.staff[staffId];
  const pt = career.playerTeamId;
  const team = playerTeam(career);
  if (s.teamId) return { ok: false, msg: 'Profissional já empregado.' };
  const ask = staffAsk(s);
  if (salary + 0.01 < ask) return { ok: false, msg: `${s.name} pede pelo menos US$ ${ask.toFixed(1)} mi/ano.` };
  const max = TEAM_ROLES.filter((r) => r === s.role).length;
  const current = Object.values(career.staff).filter((x) => x.teamId === pt && x.role === s.role).sort((a, b) => a.rating - b.rating);
  const signOn = round1(salary * 0.25);
  let comp = 0;
  if (current.length >= max) {
    const out = current[0];
    comp = round1(out.salary * 0.5 * Math.max(1, out.contractEnd - career.year + 1));
    out.teamId = null;
    news(career, 'market', `${out.name} deixa a equipe (indenização US$ ${comp.toFixed(1)} mi).`);
  }
  if (team.balance < signOn + comp) return { ok: false, msg: 'Saldo insuficiente.' };
  team.balance = round1(team.balance - signOn - comp);
  s.teamId = pt; s.salary = salary; s.contractEnd = career.year + 1;
  news(career, 'market', `${s.name} contratado(a) por US$ ${salary.toFixed(1)} mi/ano.`);
  return { ok: true, msg: `${s.name} contratado(a)!` };
}

export function fireStaff(career: Career, staffId: string): string | null {
  const s = career.staff[staffId];
  if (s.teamId !== career.playerTeamId) return 'Não pertence à sua equipe.';
  const comp = round1(s.salary * 0.5 * Math.max(1, s.contractEnd - career.year + 1));
  playerTeam(career).balance = round1(playerTeam(career).balance - comp);
  s.teamId = null;
  news(career, 'market', `${s.name} foi demitido(a) (indenização US$ ${comp.toFixed(1)} mi).`);
  return null;
}

export function renewStaff(career: Career, staffId: string): string | null {
  const s = career.staff[staffId];
  if (s.teamId !== career.playerTeamId) return 'Não pertence à sua equipe.';
  s.salary = round1(Math.max(s.salary, staffAsk(s)));
  s.contractEnd = Math.max(s.contractEnd, career.year) + 2;
  news(career, 'market', `Contrato de ${s.name} renovado até ${s.contractEnd}.`);
  return null;
}

export const ROLE_LIMIT: Record<StaffRole, number> = { td: 1, aero: 1, design: 1, power: 1, engineer: 2, pit: 1, commercial: 1 };
