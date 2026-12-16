// ===== Grid dinâmico: chegada, compra e saída de equipes =====
// O grid de cada temporada é o grid histórico menos as linhagens que deixaram o campeonato nesta
// carreira, mais as equipes criadas durante a carreira. Novas equipes entram por três caminhos:
// compra de uma equipe em crise, vaga deixada por quem saiu ou expansão do grid. Toda entrada passa
// por interesse → candidatura → avaliação da organização → preparação (motor, pilotos, funcionários)
// e só vale a partir da temporada seguinte. Marcas reais são candidatas fictícias da simulação.
import { DRIVERS } from '../data/drivers';
import { ENTRANT_KIND_LABEL, ENTRANT_PROFILES, type EntrantProfile } from '../data/entrants';
import { FIRST, LAST } from '../data/names';
import { SUPPLIER_NAME, getRegs } from '../data/regulations';
import { LAST_YEAR, SEASONS } from '../data/seasons';
import { getTrack } from '../data/tracks';
import { startFacilityUpgrade, facilityUpgradeCost } from './car';
import { historicalNext } from './aiMarket';
import { commit, news, rngOf } from './career';
import { SUPPLIERS, contractEnd, contractFor, engineContracts, engineLabelFor, engineQuote, supplierAvailable, supplierCapacity, supplierClients } from './engines';
import { TEAM_ROLES, contractTeam, driverAsk, isEligible, makeStaff, ratingsOf, staffAsk, teamDrivers } from './people';
import { activeProject, engineProjects, startOwnEngine } from './powerunit';
import { Rng, clamp, round1 } from './rng';
import type {
  Career, EntrantTeam, EntryPath, FacilityId, GridRules, GridState, SeasonTeamDef, TeamBid, TeamRecord, TeamRecordEvent, TeamState,
} from './types';

/** Limites padrão: até 13 equipes (26 carros); abaixo de 10 a organização procura novas equipes. */
export const DEFAULT_GRID_RULES: GridRules = { maxTeams: 13, minTeams: 10, capacity: 'circuito' };
/** Limites aceitos nas configurações. */
export const GRID_LIMITS = { minTeams: 8, maxTeams: 15 };
/** Nota mínima para a organização aprovar uma candidatura. */
export const APPROVAL_SCORE = 55;

/** Estado do grid dinâmico (saves antigos recebem o estado vazio sob demanda). */
export function gridState(career: Career): GridState {
  if (!career.grid) {
    career.grid = { rules: { ...DEFAULT_GRID_RULES }, bids: [], entrants: [], exits: {}, crisis: {}, forSale: {}, registry: {}, recorded: [] };
  }
  return career.grid;
}

/** Equipe criada na carreira, pelo id. */
export function entrantOf(career: Career, teamId: string): EntrantTeam | null {
  return gridState(career).entrants.find((e) => e.id === teamId) ?? null;
}

/** A equipe criada na carreira disputa a temporada? */
export function entrantActive(e: EntrantTeam, year: number): boolean {
  return e.debut <= year && (e.exit === undefined || e.exit >= year);
}

/** A linhagem histórica continua no campeonato na temporada (não saiu nem foi vendida nesta carreira)? */
export function lineageActive(career: Career, teamId: string, year: number): boolean {
  const g = gridState(career);
  const last = g.exits[teamId];
  if (last !== undefined && year > last) return false;
  return !g.entrants.some((e) => e.predecessor === teamId && e.debut <= year);
}

/** Notas de chassi do grid histórico da temporada (referência para as novas equipes). */
function fieldChassis(year: number): { min: number; median: number; budget: number } {
  const teams = SEASONS[Math.min(year, LAST_YEAR)]?.teams ?? [];
  const r = teams.map((t) => t.chassisRating).sort((a, b) => a - b);
  const b = teams.map((t) => t.budget).sort((a, b2) => a - b2);
  return { min: r[0] ?? 70, median: r[Math.floor(r.length / 2)] ?? 85, budget: b[Math.floor(b.length / 2)] ?? 150 };
}

/**
 * Nota de chassi de uma nova equipe na temporada: depende só do investimento (orçamento, instalações
 * e equipe técnica) frente ao grid daquele ano. Uma estreante rica começa no meio do pelotão; uma
 * independente com pouco dinheiro, atrás das menores equipes.
 */
export function entrantChassis(year: number, invest: number): number {
  const f = fieldChassis(year);
  return round1(clamp(f.min - 6 + clamp(invest, 0, 1) * (f.median - f.min + 4), 50, 96));
}

/** Investimento (0–1) de uma equipe criada na carreira: orçamento frente ao grid, instalações e funcionários. */
export function entrantInvestment(career: Career, e: EntrantTeam, team: TeamState | undefined, year: number): number {
  const f = fieldChassis(year);
  const money = clamp(e.budget / (f.budget * 1.6), 0, 1);
  if (!team) return clamp(money * 0.7 + 0.1, 0, 1);
  const fac = (Object.values(team.facilities).reduce((a, v) => a + v, 0) / 5 - 1) / 4;
  const staff = Object.values(career.staff).filter((s) => s.teamId === team.id);
  const st = staff.length ? clamp((staff.reduce((a, s) => a + s.rating, 0) / staff.length - 45) / 45, 0, 1) : 0.2;
  return clamp(money * 0.45 + fac * 0.3 + st * 0.25, 0, 1);
}

/** Definição de temporada de uma equipe criada na carreira (mesmo formato do grid histórico). */
export function entrantDef(career: Career, e: EntrantTeam, year: number): SeasonTeamDef {
  // pilotos com contrato válido (inclusive os herdados numa compra) + os anunciados para a estreia
  const contracted = teamDrivers(career, e.id).filter((d) => (career.drivers[d].contractEnd ?? 0) >= year);
  const drivers = [...new Set([...(year === e.debut ? e.drivers : []), ...contracted])].slice(0, 2);
  const engine = e.engine;
  return {
    id: e.id, name: e.name, short: e.short, chassis: `${e.chassisBase}-${String(year).slice(2)}`, engine,
    engineLabel: engine === 'proprio' ? `${e.short} PU` : engineLabelFor(engine, year), works: e.works, color: e.color, color2: e.color2,
    chassisRating: e.chassisRating, aeroBias: e.aeroBias, reliability: e.reliability, budget: e.budget, prestige: e.prestige,
    drivers: drivers as unknown as [string, string],
  };
}

/** Grid da temporada: história desta carreira + equipes criadas. Nunca limitado a 10, 11 ou 12 equipes. */
export function gridFor(career: Career, year: number): SeasonTeamDef[] {
  const g = gridState(career);
  const hist = (SEASONS[year]?.teams ?? []).filter((t) => lineageActive(career, t.id, year));
  const created = g.entrants.filter((e) => entrantActive(e, year)).map((e) => entrantDef(career, e, year));
  return [...hist, ...created];
}

export const gridIds = (career: Career, year: number) => gridFor(career, year).map((t) => t.id);

/** Carros que o circuito comporta na largada; acima disso a classificação elimina os mais lentos (DNQ). */
export function trackCapacity(career: Career, trackId: string): number {
  const cap = gridState(career).rules.capacity;
  if (typeof cap === 'number') return Math.max(10, cap);
  return getTrack(trackId)?.street ? 24 : 26;
}

/** Limite efetivo de equipes da temporada (nunca abaixo do grid histórico). */
export function maxTeamsFor(career: Career, year: number): number {
  return Math.max(gridState(career).rules.maxTeams, SEASONS[Math.min(year, LAST_YEAR)]?.teams.length ?? 0);
}

// ---------- Histórico das equipes ----------
function ownerLabel(career: Career, teamId: string): string {
  return entrantOf(career, teamId)?.owners ?? 'Estrutura original';
}

/** Registro da equipe (criado na primeira vez em que ela aparece). */
export function teamRecord(career: Career, teamId: string): TeamRecord | null {
  return gridState(career).registry[teamId] ?? null;
}

/** Registra um acontecimento no histórico da equipe. */
export function recordEvent(career: Career, teamId: string, kind: TeamRecordEvent['kind'], text: string) {
  const r = teamRecord(career, teamId);
  if (!r) return;
  r.events.push({ year: career.year, round: career.round, kind, text });
  if (r.events.length > 60) r.events.splice(0, r.events.length - 60);
}

/**
 * Garante o registro de todas as equipes em atividade e acompanha mudanças de nome. Saves antigos
 * recebem o histórico reconstruído a partir dos resumos de temporada já disputados.
 */
export function ensureRegistry(career: Career) {
  const g = gridState(career);
  const fresh = !Object.keys(g.registry).length;
  for (const team of Object.values(career.teams)) {
    let r = g.registry[team.id];
    const e = entrantOf(career, team.id);
    if (!r) {
      r = g.registry[team.id] = {
        id: team.id, names: [{ year: career.year, name: team.name }], owners: [{ year: career.year, owner: ownerLabel(career, team.id) }],
        nat: e?.nat ?? '', debut: e?.debut ?? career.year, seasons: [], titles: 0, driverTitles: 0, wins: 0, podiums: 0, poles: 0, points: 0,
        predecessor: e?.predecessor ?? null, successor: null, entrant: !!e, events: [],
      };
      if (e) recordEvent(career, team.id, 'estreia', `Estreia de ${team.name} (${e.owners}).`);
    }
    const lastName = r.names[r.names.length - 1];
    if (lastName.name !== team.name) {
      r.names.push({ year: career.year, name: team.name });
      recordEvent(career, team.id, 'nome', `Passa a se chamar ${team.name}.`);
    }
    if (!r.seasons.includes(career.year)) r.seasons.push(career.year);
  }
  if (fresh && career.history.length) backfillRegistry(career);
}

/** Saves antigos: temporadas, pontos, vitórias e títulos a partir dos resumos de temporada. */
function backfillRegistry(career: Career) {
  const g = gridState(career);
  for (const h of career.history) {
    for (const [i, c] of h.constructors.entries()) {
      const r = g.registry[c.t] ?? (g.registry[c.t] = {
        id: c.t, names: [{ year: h.year, name: c.name }], owners: [{ year: h.year, owner: 'Estrutura original' }], nat: '', debut: h.year,
        seasons: [], titles: 0, driverTitles: 0, wins: 0, podiums: 0, poles: 0, points: 0, predecessor: null, successor: null, events: [],
      });
      r.debut = Math.min(r.debut, h.year);
      if (!r.seasons.includes(h.year)) r.seasons.push(h.year);
      r.points += c.pts;
      if (i === 0) r.titles++;
      if (r.names[0].year > h.year) r.names.unshift({ year: h.year, name: c.name });
    }
    for (const w of h.winners) if (g.registry[w.t]) g.registry[w.t].wins++;
    if (g.registry[h.drivers[0]?.t]) g.registry[h.drivers[0].t].driverTitles++;
    if (!g.recorded.includes(h.year)) g.recorded.push(h.year);
  }
  for (const r of Object.values(g.registry)) r.seasons.sort((a, b) => a - b);
}

/** Fecha a temporada no histórico das equipes: pontos, vitórias, pódios, poles e títulos. */
export function recordSeason(career: Career, constructors: { t: string; pts: number }[], driverChampionTeam: string | null) {
  const g = gridState(career);
  ensureRegistry(career);
  if (g.recorded.includes(career.year)) return;
  g.recorded.push(career.year);
  for (const ev of career.results) {
    for (const r of ev.race) {
      const rec = g.registry[r.t];
      if (!rec) continue;
      if (r.pos === 1) rec.wins++;
      if (r.pos && r.pos <= 3) rec.podiums++;
    }
    const poleTeam = ev.race.find((x) => x.d === ev.pole)?.t ?? ev.sprint?.find((x) => x.d === ev.pole)?.t;
    if (poleTeam && g.registry[poleTeam]) g.registry[poleTeam].poles++;
  }
  for (const c of constructors) if (g.registry[c.t]) g.registry[c.t].points += c.pts;
  const champ = constructors[0]?.t;
  if (champ && g.registry[champ]) {
    g.registry[champ].titles++;
    recordEvent(career, champ, 'titulo', `Campeã do Mundial de Construtores de ${career.year}.`);
  }
  if (driverChampionTeam && g.registry[driverChampionTeam]) g.registry[driverChampionTeam].driverTitles++;
}

// ---------- Finanças: crise, venda e saída ----------
/** Saúde financeira (0–100): caixa frente ao orçamento, tamanho do orçamento e resultados. */
export function financialHealth(career: Career, team: TeamState): number {
  const ratio = team.balance / Math.max(30, team.budget);
  const n = career.teamOrder.length || 10;
  const pos = team.lastConstructorPos || n;
  let h = 50 + ratio * 220 + (team.budget - 120) * 0.12 + (team.prestige - 50) * 0.2 - Math.max(0, pos - (n - 3)) * 4;
  if (team.balance < 0) h -= 20;
  return round1(clamp(h, 0, 100));
}

/**
 * Fim de temporada: equipes com a saúde financeira baixa entram em crise; na segunda temporada seguida
 * em crise podem ser colocadas à venda (ou receber um aporte); uma equipe à venda que não encontrou
 * comprador até o fim da temporada seguinte deixa o campeonato. A equipe do jogador também é avaliada.
 */
export function gridSeasonEnd(career: Career) {
  const g = gridState(career);
  const rng = rngOf(career);
  const Y = career.year;
  if (Y >= LAST_YEAR || g.rules.frozen) { commit(career, rng); return; }
  const nextHist = new Set((SEASONS[Y + 1]?.teams ?? []).map((t) => t.id));
  for (const team of Object.values(career.teams)) {
    const e = entrantOf(career, team.id);
    const continues = e ? true : nextHist.has(team.id); // linhagens que a história encerra saem de qualquer forma
    const sold = g.bids.some((b) => b.stage === 'aprovada' && b.path === 'compra' && b.targetTeamId === team.id);
    if (g.forSale[team.id] !== undefined && g.forSale[team.id] < Y && !sold && continues) {
      teamExit(career, team.id, Y, 'Sem comprador, a equipe encerra as atividades ao fim da temporada.');
      continue;
    }
    if (!continues || sold) continue;
    const health = financialHealth(career, team);
    const crisis = health < 30;
    g.crisis[team.id] = crisis ? (g.crisis[team.id] ?? 0) + 1 : Math.max(0, (g.crisis[team.id] ?? 0) - 1);
    if (!crisis) continue;
    if (g.crisis[team.id] === 1) {
      news(career, 'paddock', `${team.name} enfrenta dificuldades financeiras (saldo de US$ ${team.balance.toFixed(1)} mi).`);
      recordEvent(career, team.id, 'crise', `Dificuldades financeiras ao fim de ${Y}.`);
    } else if (g.forSale[team.id] === undefined) {
      if (rng.chance(team.id === career.playerTeamId ? 0.35 : 0.55)) {
        g.forSale[team.id] = Y;
        news(career, 'paddock', `${team.name} é colocada à venda: os proprietários procuram um novo investidor para ${Y + 1}.`);
        recordEvent(career, team.id, 'venda', `Colocada à venda ao fim de ${Y}.`);
      } else {
        const aid = round1(team.budget * rng.range(0.08, 0.16));
        team.balance = round1(team.balance + aid);
        g.crisis[team.id] = 1;
        news(career, 'paddock', `Reestruturação financeira: os sócios da ${team.name} aportam US$ ${aid.toFixed(1)} mi e evitam a venda.`);
        recordEvent(career, team.id, 'crise', `Aporte de US$ ${aid.toFixed(1)} mi dos sócios.`);
      }
    }
  }
  commit(career, rng);
}

/** A equipe deixa o campeonato depois da temporada `last` (o histórico é preservado). */
export function teamExit(career: Career, teamId: string, last: number, why: string) {
  const g = gridState(career);
  const e = entrantOf(career, teamId);
  if (e) e.exit = last; else g.exits[teamId] = last;
  delete g.forSale[teamId];
  delete g.crisis[teamId];
  const name = career.teams[teamId]?.name ?? teamRecord(career, teamId)?.names.slice(-1)[0].name ?? teamId;
  const rec = teamRecord(career, teamId);
  if (rec) rec.exit = last;
  recordEvent(career, teamId, 'saida', why);
  news(career, 'paddock', `${name} abandona a Fórmula 1 após a temporada ${last}. ${why}`);
}

// ---------- Candidaturas ----------
function pickName(rng: Rng): string {
  const keys = Object.keys(FIRST) as (keyof typeof FIRST)[];
  const k = rng.pick(keys);
  return `${rng.pick(FIRST[k])} ${rng.pick(LAST[k])}`;
}

const roll = (rng: Rng, [a, b]: [number, number]) => Math.round(rng.range(a, b));

/**
 * Equipes previstas para a próxima temporada (grid + aprovadas). Equipes à venda contam até saírem de
 * fato: se forem compradas, a compradora ocupa a mesma vaga, e o grid nunca passa do limite.
 */
export function projectedTeams(career: Career, year = career.year + 1): number {
  const g = gridState(career);
  const base = gridFor(career, year).length;
  const approved = g.bids.filter((b) => b.stage === 'aprovada' && b.path !== 'compra' && b.debutYear === year && !g.entrants.some((e) => e.bidId === b.id && entrantActive(e, year))).length;
  return base + approved;
}

/** Vagas abertas para novas equipes na temporada (respeitando o limite configurado). */
export function openSlots(career: Career, year = career.year + 1): number {
  return Math.max(0, maxTeamsFor(career, year) - projectedTeams(career, year));
}

function profileFree(career: Career, p: EntrantProfile, year: number): boolean {
  const g = gridState(career);
  if (p.from && year < p.from) return false;
  if (g.entrants.some((e) => e.bidId && g.bids.find((b) => b.id === e.bidId)?.profile === p.key && (e.exit === undefined || e.exit >= career.year))) return false;
  if (g.bids.some((b) => b.profile === p.key && ['interesse', 'candidatura', 'aprovada'].includes(b.stage))) return false;
  const recent = g.bids.filter((b) => b.profile === p.key && ['rejeitada', 'adiada', 'retirada'].includes(b.stage)).map((b) => b.year);
  if (recent.some((y) => career.year - y < 2)) return false; // quem foi rejeitado espera duas temporadas
  // marcas que já têm equipe de fábrica no grid não abrem outra
  if (p.supplier && (SEASONS[Math.min(year, LAST_YEAR)]?.teams ?? []).some((t) => t.works && t.engine === p.supplier)) return false;
  return true;
}

function makeBid(career: Career, p: EntrantProfile, path: EntryPath, target: string | null, rng: Rng): TeamBid {
  const Y = career.year;
  const facilities = roll(rng, p.facilities) + (path === 'compra' ? 20 : 0);
  return {
    id: rng.id('bid'), profile: p.key, company: p.company, teamName: p.team, short: p.short, kind: p.kind, nat: p.nat, owners: p.owners,
    path, targetTeamId: target, year: Y, round: career.round, stage: 'interesse',
    finance: roll(rng, p.finance), experience: roll(rng, p.experience), facilities: clamp(facilities, 0, 100), commercial: roll(rng, p.commercial),
    funds: roll(rng, p.funds), engine: p.supplier ?? 'mercedes', debutYear: Y + 1, color: p.color, color2: p.color2,
  };
}

/** Candidatos coerentes com a oportunidade: compradores têm dinheiro; vagas de expansão atraem marcas e investidores. */
function candidatePool(career: Career, path: EntryPath, year: number): EntrantProfile[] {
  const regsChange = getRegs(Math.min(year, LAST_YEAR)).engineType !== getRegs(Math.min(career.year, LAST_YEAR)).engineType;
  return ENTRANT_PROFILES.filter((p) => profileFree(career, p, year)).filter((p) => {
    if (path === 'compra') return p.finance[1] >= 55; // comprar exige capacidade financeira
    if (regsChange) return true; // novo regulamento atrai fabricantes e todos os demais
    return true;
  }).flatMap((p) => {
    // fabricantes pesam mais em mudanças de regulamento; projetos pequenos, quando há vaga sobrando
    const w = p.kind === 'fabricante' ? (regsChange ? 4 : 2) : p.kind === 'motores' ? 2 : p.kind === 'projeto' ? 1 : 2;
    return Array.from({ length: w }, () => p);
  });
}

/**
 * Etapa 1 (≈20% da temporada): oportunidades geram interesse. Equipes à venda atraem compradores;
 * vagas (grid abaixo do limite, saídas, grid pequeno) atraem novos projetos. Sem vaga, ninguém se candidata.
 */
export function spawnInterest(career: Career, rng: Rng) {
  const g = gridState(career);
  const Y = career.year + 1;
  // compradores para equipes à venda
  for (const id of Object.keys(g.forSale)) {
    if (!career.teams[id]) continue;
    if (g.bids.some((b) => b.targetTeamId === id && b.year === career.year)) continue;
    const pool = candidatePool(career, 'compra', Y);
    const n = rng.chance(0.75) ? rng.int(1, 2) : 0;
    for (let i = 0; i < n && pool.length; i++) {
      const p = rng.pick(pool);
      if (g.bids.some((b) => b.profile === p.key && b.year === career.year)) continue;
      const b = makeBid(career, p, 'compra', id, rng);
      g.bids.push(b);
      news(career, 'paddock', `${p.company} negocia a compra da ${career.teams[id].name}, que está à venda.`);
    }
    if (n === 0) news(career, 'paddock', `Nenhum investidor demonstrou interesse pela ${career.teams[id].name} até agora.`);
  }
  // vagas: saídas e expansão
  const slots = openSlots(career, Y);
  if (slots <= 0) return;
  const projected = projectedTeams(career, Y);
  const shrink = (SEASONS[career.year]?.teams.length ?? 0) > (SEASONS[Y]?.teams.length ?? 0) || Object.values(g.exits).some((y) => y === career.year);
  const need = projected < g.rules.minTeams;
  const regsChange = getRegs(Math.min(Y, LAST_YEAR)).engineType !== getRegs(career.year).engineType;
  const chance = clamp(0.22 + (need ? 0.45 : 0) + (shrink ? 0.2 : 0) + (regsChange ? 0.2 : 0) - (projected - 10) * 0.05, 0.05, 0.95);
  if (!rng.chance(chance)) return;
  const count = Math.min(slots + 1, need ? rng.int(2, 3) : rng.int(1, 2));
  const pool = candidatePool(career, shrink ? 'vaga' : 'expansao', Y);
  for (let i = 0; i < count && pool.length; i++) {
    const p = rng.pick(pool);
    if (g.bids.some((b) => b.profile === p.key && b.year === career.year)) continue;
    const b = makeBid(career, p, shrink ? 'vaga' : 'expansao', null, rng);
    g.bids.push(b);
    const what = p.kind === 'fabricante' ? 'anuncia interesse em entrar na Fórmula 1 com equipe própria'
      : p.kind === 'motores' ? 'estuda criar a própria escuderia para expor seus motores'
      : p.kind === 'categoria' ? 'quer subir das categorias de acesso para a Fórmula 1'
      : p.kind === 'investidores' ? 'reúne investidores para fundar uma equipe independente'
      : p.kind === 'tecnologia' ? 'avalia investir numa equipe de Fórmula 1'
      : 'apresenta um projeto para uma nova equipe';
    news(career, 'paddock', `${p.company} ${what}.`);
  }
}

/** Etapa 2 (≈45%): quem tem dinheiro formaliza a candidatura; os demais adiam ou desistem. */
export function submitBids(career: Career, rng: Rng) {
  const g = gridState(career);
  for (const b of g.bids.filter((x) => x.year === career.year && x.stage === 'interesse')) {
    const go = clamp(0.25 + b.finance / 110, 0.2, 0.97);
    if (rng.chance(go)) {
      b.stage = 'candidatura';
      const tgt = b.targetTeamId && career.teams[b.targetTeamId];
      news(career, 'paddock', tgt
        ? `${b.company} apresenta proposta formal pela ${tgt.name}.`
        : `${b.company} apresenta candidatura oficial para disputar o campeonato a partir de ${b.debutYear}.`);
    } else {
      b.stage = b.finance < 50 ? 'adiada' : 'retirada';
      b.reason = b.stage === 'adiada' ? 'Projeto adiado por falta de investimento.' : 'A empresa desistiu antes de formalizar a proposta.';
      news(career, 'paddock', `${b.company}: ${b.reason}`);
    }
  }
}

/**
 * Nota da organização: finanças, estrutura, experiência, motor, contratação, interesse comercial e
 * necessidade do grid. Compradores herdam estrutura e pesam mais pelas finanças.
 */
export function bidScore(career: Career, b: TeamBid): number {
  const Y = b.debutYear;
  const engineOk = SUPPLIERS.some((s) => supplierAvailable(s, Y) && supplierClients(career, s, Y).length < supplierCapacity(s, Y))
    || (!!ENTRANT_PROFILES.find((p) => p.key === b.profile)?.supplier && supplierAvailable(b.engine, Y));
  const hiring = clamp(b.funds / 1.6, 0, 100);
  const need = projectedTeams(career, Y) < gridState(career).rules.minTeams ? 10 : 0;
  const crowd = Math.max(0, projectedTeams(career, Y) - 11) * 3; // grid cheio: a organização fica exigente
  const fin = b.path === 'compra' ? 0.36 : 0.28;
  const s = b.finance * fin + b.facilities * 0.14 + b.experience * 0.16 + (engineOk ? 100 : 20) * 0.1 + hiring * 0.1 + b.commercial * (0.22 - (fin - 0.28)) + need - crowd;
  return round1(clamp(s, 0, 100));
}

/**
 * Etapa 3 (≈70%): a organização decide. Compras: o melhor comprador de cada equipe à venda.
 * Novas vagas: as melhores notas até o limite de vagas; os demais perdem a disputa ou são rejeitados.
 */
export function decideBids(career: Career, rng: Rng) {
  const g = gridState(career);
  const Y = career.year + 1;
  const open = g.bids.filter((b) => b.year === career.year && b.stage === 'candidatura');
  for (const b of open) b.score = bidScore(career, b);
  const reject = (b: TeamBid, why: string) => {
    b.stage = 'rejeitada'; b.reason = why;
    news(career, 'paddock', `Candidatura da ${b.company} rejeitada: ${why}`);
  };
  // compras
  const targets = [...new Set(open.filter((b) => b.path === 'compra').map((b) => b.targetTeamId!))];
  for (const t of targets) {
    const list = open.filter((b) => b.targetTeamId === t).sort((a, b) => b.score! - a.score!);
    const [best, ...rest] = list;
    if (!career.teams[t] || best.score! < APPROVAL_SCORE - 5) { list.forEach((b) => reject(b, 'a organização não aprovou a capacidade financeira do comprador.')); continue; }
    approveBid(career, best, rng);
    rest.forEach((b) => reject(b, `a ${career.teams[t].name} foi vendida para a ${best.company}.`));
  }
  // vagas novas
  const fresh = open.filter((b) => b.path !== 'compra').sort((a, b) => b.score! - a.score!);
  let slots = openSlots(career, Y);
  for (const b of fresh) {
    if (b.score! < APPROVAL_SCORE) { reject(b, `projeto abaixo dos critérios esportivos e financeiros (nota ${b.score}).`); continue; }
    if (slots <= 0) { reject(b, fresh.some((x) => x.stage === 'aprovada') ? `perdeu a disputa pela vaga (nota ${b.score}).` : 'não há vagas no grid.'); continue; }
    approveBid(career, b, rng);
    slots--;
  }
}

/**
 * Aprova a candidatura e cria a equipe (estreia na temporada seguinte; projetos novos com estrutura
 * fraca precisam de uma temporada a mais para construir a fábrica, se a era permitir).
 */
export function approveBid(career: Career, b: TeamBid, rng: Rng): EntrantTeam {
  const g = gridState(career);
  const p = ENTRANT_PROFILES.find((x) => x.key === b.profile);
  const slow = b.path !== 'compra' && b.facilities < 35 && b.finance < 70 && career.year + 2 <= LAST_YEAR;
  b.debutYear = career.year + (slow ? 2 : 1);
  b.stage = 'aprovada';
  const pred = b.path === 'compra' ? b.targetTeamId ?? null : null;
  const prevTeam = pred ? career.teams[pred] : undefined;
  const works = !!p?.supplier && supplierAvailable(p.supplier, b.debutYear);
  let id = `e_${b.profile}_${b.debutYear}`;
  for (let i = 2; g.entrants.some((x) => x.id === id) || career.teams[id]; i++) id = `e_${b.profile}_${b.debutYear}_${i}`; // ids únicos
  const e: EntrantTeam = {
    id, bidId: b.id, name: b.teamName, short: b.short, chassisBase: b.short, nat: b.nat, owners: b.owners,
    kind: b.kind, path: b.path, predecessor: pred, debut: b.debutYear, color: b.color, color2: b.color2,
    budget: round1(b.funds), prestige: round1(prevTeam ? Math.max(p?.prestige ?? 30, prevTeam.prestige * 0.8) : p?.prestige ?? 30),
    chassisRating: 0, aeroBias: round1(rng.range(-0.3, 0.3)), reliability: Math.round(clamp(66 + b.experience * 0.18, 60, 86)),
    engine: works ? p!.supplier! : prevTeam?.engine && prevTeam.engine !== 'proprio' ? prevTeam.engine : 'mercedes', works, ownEngine: !!p?.ownEngine,
    director: pickName(rng), goal: '', drivers: [],
  };
  const invest = clamp(b.finance / 100 * 0.5 + b.facilities / 100 * 0.25 + b.experience / 100 * 0.25, 0, 1);
  e.chassisRating = prevTeam ? round1(Math.max(entrantChassis(e.debut, invest), avgChassis(prevTeam))) : entrantChassis(e.debut, invest);
  e.goal = invest > 0.7 ? 'Brigar por pontos já na estreia e pelo pódio em três temporadas.'
    : invest > 0.45 ? 'Pontuar com regularidade em duas temporadas.'
    : 'Completar as corridas e superar as equipes menores.';
  b.teamId = e.id;
  g.entrants.push(e);
  if (pred && prevTeam) {
    news(career, 'paddock', `Organização aprova a compra: ${b.company} assume a ${prevTeam.name}, que passará a se chamar ${e.name} em ${e.debut}.`);
    recordEvent(career, pred, 'venda', `Vendida para ${b.owners}; vira ${e.name} em ${e.debut}.`);
  } else {
    news(career, 'paddock', `Organização aprova a ${e.name} (${b.company}, ${ENTRANT_KIND_LABEL[b.kind].toLowerCase()}): estreia prevista para ${e.debut}. Chefe de equipe: ${e.director}.`);
  }
  return e;
}

function avgChassis(team: TeamState): number {
  const ks = Object.keys(team.parts).filter((k) => k !== 'engine') as (keyof TeamState['parts'])[];
  return round1(ks.reduce((a, k) => a + team.parts[k], 0) / ks.length);
}

// ---------- Preparação das equipes aprovadas ----------
/** Nota que a nova equipe dá a um fabricante: desempenho e confiabilidade contra o custo no orçamento. */
function entrantEngineScore(career: Career, e: EntrantTeam, s: (typeof SUPPLIERS)[number], cost: number, power: number, rel: number): number {
  const thrift = e.budget < 130 ? 1.6 : e.budget < 220 ? 1.1 : 0.7;
  return power + rel * 0.5 - (cost / Math.max(40, e.budget)) * 150 * thrift;
}

/** A nova equipe negocia o motor da estreia (contrato começa só na temporada de estreia). */
export function negotiateEntrantEngine(career: Career, e: EntrantTeam, rng: Rng): boolean {
  const Y = e.debut;
  if (contractFor(career, e.id, Y)) return true;
  const list = engineContracts(career);
  if (e.works && supplierAvailable(e.engine, Y)) {
    list.push({ id: rng.id('eng'), teamId: e.id, supplier: e.engine, signedYear: career.year, signedRound: career.round, startYear: Y, years: 3, cost: 0, origin: 'ia' });
    news(career, 'engine', `${e.name} confirma: correrá com motores ${SUPPLIER_NAME[e.engine]} de fábrica a partir de ${Y}.`);
    recordEvent(career, e.predecessor ?? e.id, 'motor', `${e.name}: motores ${SUPPLIER_NAME[e.engine]} de fábrica.`);
    return true;
  }
  e.works = false;
  const options = SUPPLIERS.map((s) => ({ s, q: engineQuote(career, e.id, s, 2) }))
    .filter((o) => o.q.ok && o.q.startYear === Y)
    .sort((a, b) => entrantEngineScore(career, e, b.s, b.q.cost, b.q.power, b.q.reliability) - entrantEngineScore(career, e, a.s, a.q.cost, a.q.power, a.q.reliability));
  const pick = options[0];
  if (!pick) return false;
  list.push({ id: rng.id('eng'), teamId: e.id, supplier: pick.s, signedYear: career.year, signedRound: career.round, startYear: Y, years: pick.q.years, cost: pick.q.cost, origin: 'ia' });
  e.engine = pick.s;
  news(career, 'engine', `${e.name} fecha parceria de motores com a ${SUPPLIER_NAME[pick.s]} para ${Y}${pick.q.years > 1 ? `–${Y + pick.q.years - 1}` : ''} (US$ ${pick.q.cost.toFixed(1)} mi/ano).`);
  return true;
}

/** A nova equipe contrata pilotos disponíveis (livres ou em fim de contrato com equipes da IA) para a estreia. */
export function signEntrantDrivers(career: Career, e: EntrantTeam, rng: Rng) {
  const Y = e.debut;
  // compra: pilotos com contrato e pré-contratos fechados pela equipe antiga passam para a nova dona
  const kept = e.predecessor
    ? Object.values(career.drivers).filter((st) => st.nextTeamId === e.predecessor || (st.teamId === e.predecessor && st.contractEnd >= Y && !st.nextTeamId)).map((st) => st.id)
    : [];
  const share = e.budget < 130 ? 0.09 : e.budget < 220 ? 0.14 : 0.2;
  const nextGrid = new Set(gridIds(career, Y));
  const ceiling = 76 + e.prestige * 0.2; // projeto novo não atrai qualquer estrela
  while (e.drivers.length + kept.length < 2) {
    const pool = Object.values(career.drivers).filter((st) => {
      const def = DRIVERS[st.id];
      if (!def || def.custom || !isEligible(def, Y) || st.nextTeamId || e.drivers.includes(st.id) || kept.includes(st.id)) return false;
      const owner = contractTeam(st);
      if (owner === career.playerTeamId) return false; // pilotos do jogador só saem pelo mercado normal
      if (owner && st.contractEnd > career.year) return false; // só livres ou em fim de contrato
      const seat = historicalNext(career, st.id);
      if (seat && seat !== e.predecessor && nextGrid.has(seat)) return false; // já tem vaga garantida em outra equipe
      if (ratingsOf(career, st.id).overall > ceiling) return false;
      return driverAsk(career, st.id) <= Math.max(1.5, e.budget * share);
    }).map((st) => st.id);
    if (!pool.length) break;
    const score = (d: string) => ratingsOf(career, d).overall + (e.budget < 130 ? (DRIVERS[d].pay ?? 0) * 0.3 : 0) + rng.range(0, 1.5);
    const best = pool.sort((a, b) => score(b) - score(a))[0];
    const st = career.drivers[best];
    st.nextTeamId = e.id;
    st.nextSalary = round1(Math.max(0.4, driverAsk(career, best) * 1.05));
    st.nextContractEnd = career.year + rng.int(1, 2);
    st.nextTerms = { seat: e.drivers.length + kept.length === 0 ? 1 : null, pit: 'free', goal: null };
    e.drivers.push(best);
    news(career, 'market', `${e.name} anuncia ${DRIVERS[best].name} como ${e.drivers.length + kept.length === 1 ? 'seu primeiro piloto' : 'segundo piloto'} para ${Y}.`);
  }
}

/** Apresentação da identidade visual e do carro de estreia. */
function revealEntrant(career: Career, e: EntrantTeam) {
  if (e.revealed) return;
  e.revealed = true;
  news(career, 'paddock', `${e.name} apresenta sua identidade visual e o ${e.chassisBase}-${String(e.debut).slice(2)}, carro de estreia. Objetivo: ${e.goal.toLowerCase()}`);
}

/**
 * Etapa 4 (a partir de 75% da temporada anterior à estreia): motor, pilotos e apresentação.
 * Funcionários e instalações são montados na virada de temporada.
 */
export function prepareEntrants(career: Career, rng: Rng) {
  const g = gridState(career);
  for (const e of g.entrants.filter((x) => x.debut === career.year + 1)) {
    negotiateEntrantEngine(career, e, rng);
    if (career.round >= Math.ceil(career.calendar.length * 0.85)) signEntrantDrivers(career, e, rng);
    if (career.round >= career.calendar.length - 1) revealEntrant(career, e);
  }
}

/**
 * Equipes criadas na carreira durante a temporada: motor próprio para marcas que pretendem produzi-lo
 * e expansão das instalações quando há caixa (passam pelos mesmos custos e requisitos das demais).
 */
export function entrantGrowth(career: Career, rng: Rng) {
  const g = gridState(career);
  for (const e of g.entrants.filter((x) => entrantActive(x, career.year) && x.id !== career.playerTeamId)) {
    const team = career.teams[e.id];
    if (!team) continue;
    if (e.ownEngine && !team.works && !activeProject(career, e.id) && !engineProjects(career).some((p) => p.teamId === e.id && p.abandoned === undefined) && career.round === Math.ceil(career.calendar.length / 2)) {
      const r = startOwnEngine(career, e.id, { focus: 'equilibrio', funding: team.budget >= 250 ? 'intenso' : 'padrao' }, rng);
      if (r.ok) recordEvent(career, e.id, 'motor', `Inicia o desenvolvimento de motor próprio.`);
    }
    if (!team.facUpgrade && career.year - e.debut <= 3 && team.balance > team.budget * 0.12 && rng.chance(0.15) && getRegs(career.year).budgetCap === null) {
      const facs = (Object.keys(team.facilities) as FacilityId[]).filter((f) => team.facilities[f] < 5).sort((a, b) => team.facilities[a] - team.facilities[b]);
      if (facs.length && team.balance > facilityUpgradeCost(team.facilities[facs[0]]) * 2 && !startFacilityUpgrade(career, team, facs[0])) {
        news(career, 'paddock', `${team.name} anuncia a expansão de suas instalações.`);
        recordEvent(career, e.id, 'instalacoes', 'Expansão das instalações.');
      }
    }
  }
}

/** Chamado ao fim de cada GP: o processo de entrada avança conforme o andamento da temporada. */
export function gridTick(career: Career) {
  const g = gridState(career);
  const rng = rngOf(career);
  const n = career.calendar.length;
  const r = career.round; // etapas já disputadas
  if (career.year < LAST_YEAR) {
    // entradas suspensas: nenhum processo novo, mas quem já foi aprovado segue se preparando
    if (!g.rules.frozen) {
      if (r === Math.ceil(n * 0.2)) spawnInterest(career, rng);
      if (r === Math.ceil(n * 0.45)) submitBids(career, rng);
      if (r === Math.ceil(n * 0.7)) decideBids(career, rng);
    }
    if (r >= Math.ceil(n * 0.75)) prepareEntrants(career, rng);
  }
  entrantGrowth(career, rng);
  commit(career, rng);
}

// ---------- Virada de temporada ----------
/**
 * Compras que passam a valer em `year`: a nova proprietária assume a vaga, parte dos funcionários,
 * os pilotos com contrato, os contratos de motor e o projeto de motor próprio. A equipe antiga sai
 * (o histórico dela é preservado e liga-se à sucessora). Devolve novo id → id da equipe comprada.
 */
export function applyTakeovers(career: Career, year: number, rng: Rng): Map<string, string> {
  const g = gridState(career);
  const out = new Map<string, string>();
  for (const e of g.entrants.filter((x) => x.debut === year && x.predecessor)) {
    const old = e.predecessor!;
    if (!career.teams[old]) continue;
    out.set(e.id, old);
    const oldName = career.teams[old].name;
    const staff = Object.values(career.staff).filter((s) => s.teamId === old);
    for (const s of staff) s.teamId = rng.chance(0.6) ? e.id : null; // parte da equipe técnica fica
    for (const st of Object.values(career.drivers)) {
      if (st.teamId === old) { if (st.contractEnd >= year && !st.nextTeamId) st.teamId = e.id; }
      if (st.reserveOf === old) st.reserveOf = st.contractEnd >= year ? e.id : null;
      if (st.nextTeamId === old) st.nextTeamId = e.id;
    }
    for (const k of engineContracts(career)) {
      if (k.teamId !== old || contractEnd(k) < year) continue;
      if (k.startYear >= year) { k.teamId = e.id; continue; }
      const end = contractEnd(k);
      k.rescindedAfter = year - 1;
      engineContracts(career).push({ ...k, id: rng.id('eng'), teamId: e.id, startYear: year, years: end - year + 1, rescindedAfter: undefined, origin: 'ia' });
    }
    for (const p of engineProjects(career)) if (p.teamId === old && p.abandoned === undefined) p.teamId = e.id;
    if (career.playerTeamId === old) {
      career.playerTeamId = e.id;
      news(career, 'board', `Nova proprietária: ${e.owners} assume a equipe, agora ${e.name}. Você segue no comando.`);
    }
    if (g.exits[old] === undefined && !entrantOf(career, old)) g.exits[old] = year - 1;
    const prevEntrant = entrantOf(career, old);
    if (prevEntrant) prevEntrant.exit = year - 1;
    delete g.forSale[old];
    delete g.crisis[old];
    const rec = teamRecord(career, old);
    if (rec) { rec.exit = year - 1; rec.successor = e.id; }
    news(career, 'paddock', `${oldName} muda de dono e de nome: a partir de ${year} é ${e.name} (${e.owners}).`);
  }
  return out;
}

/** Atualiza a nota de chassi das equipes criadas na carreira conforme o investimento (antes de montar o grid). */
export function evolveEntrants(career: Career, year: number) {
  for (const e of gridState(career).entrants) {
    if (!entrantActive(e, year) || e.debut === year) continue;
    const team = career.teams[e.id];
    if (team) { e.budget = team.budget; e.prestige = team.prestige; }
    e.chassisRating = entrantChassis(year, entrantInvestment(career, e, team, year));
  }
}

/**
 * Monta a estrutura de uma equipe estreante: funcionários livres disputados no mercado (os melhores
 * que o orçamento permite) e, para as vagas que sobrarem, profissionais contratados fora da F1.
 * Instalações refletem a estrutura apresentada na candidatura (compradores herdam as da equipe antiga).
 */
export function setupEntrant(career: Career, team: TeamState, rng: Rng, inherited?: TeamState) {
  const e = entrantOf(career, team.id);
  if (!e) return;
  const bid = gridState(career).bids.find((b) => b.id === e.bidId);
  if (inherited) {
    team.facilities = { ...inherited.facilities };
    (Object.keys(team.facilities) as FacilityId[]).forEach((f) => { if (rng.chance(0.3)) team.facilities[f] = Math.max(1, team.facilities[f] - 1); });
  } else if (bid) {
    const lvl = clamp(Math.round(1 + bid.facilities / 25), 1, 4);
    team.facilities = { windTunnel: lvl, cfd: lvl, simulator: clamp(lvl - 1, 1, 5), factory: lvl, marketing: clamp(Math.round(1 + bid.commercial / 30), 1, 4) };
  }
  team.balance = round1(e.budget * 0.15);
  team.lastConstructorPos = career.teamOrder.length || 10;
  const have = Object.values(career.staff).filter((s) => s.teamId === team.id).map((s) => s.role);
  const need = [...TEAM_ROLES];
  for (const r of have) { const i = need.indexOf(r); if (i >= 0) need.splice(i, 1); }
  for (const role of need) {
    const free = Object.values(career.staff).filter((s) => !s.teamId && s.role === role && staffAsk(s) <= Math.max(0.8, team.budget * 0.025))
      .sort((a, b) => b.rating - a.rating)[0];
    if (free && rng.chance(0.7)) {
      free.teamId = team.id; free.salary = staffAsk(free); free.contractEnd = career.year + rng.int(1, 2);
    } else {
      const s = makeStaff(rng, role, rng.normal(40 + team.prestige * 0.35 + (bid?.experience ?? 30) * 0.1, 6), team.id, career.year);
      career.staff[s.id] = s;
    }
  }
  if (bid) bid.stage = 'estreou';
}

/** Ajusta os limites do campeonato (configurações da carreira). Nunca remove equipes já no grid. */
export function setGridRules(career: Career, patch: Partial<GridRules>): string | null {
  const g = gridState(career);
  const next = { ...g.rules, ...patch };
  const { minTeams, maxTeams } = GRID_LIMITS;
  if (!Number.isInteger(next.maxTeams) || next.maxTeams < minTeams || next.maxTeams > maxTeams) return `O máximo de equipes deve ficar entre ${minTeams} e ${maxTeams}.`;
  if (!Number.isInteger(next.minTeams) || next.minTeams < minTeams || next.minTeams > next.maxTeams) return `O mínimo de equipes deve ficar entre ${minTeams} e o máximo (${next.maxTeams}).`;
  if (typeof next.capacity === 'number' && (!Number.isInteger(next.capacity) || next.capacity < 20 || next.capacity > 34)) return 'A capacidade de largada deve ficar entre 20 e 34 carros.';
  g.rules = next;
  return null;
}
