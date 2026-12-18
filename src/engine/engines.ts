// ===== Contratos de fornecimento de motores =====
// Os contratos são negociados durante a temporada, mas só passam a valer na temporada seguinte
// (ou depois do contrato em vigor). O motor usado nas corridas da temporada atual nunca muda:
// a troca acontece apenas na virada de temporada, em startNextSeason.
import { ENGINES, SUPPLIER_NAME, getRegs } from '../data/regulations';
import { LAST_YEAR, SEASONS } from '../data/seasons';
import { engineSpec } from './car';
import { gridIds } from './grid';
import { commit, news, rngOf } from './career';
import { Rng, clamp, round1 } from './rng';
import { activeProject as engineProjectFor, ownEnginePlanned } from './powerunit';
import type { Career, EngineContract, EngineContractOrigin, EngineSupplier, SeasonTeamDef, TeamState } from './types';
import { supplierRelationBonus } from './paddock/reputation';

/** Equipes que um fabricante consegue atender numa temporada (ou o número histórico, se maior). */
export const ENGINE_CAPACITY = 5;
/** Duração máxima de um contrato de motor (temporadas). */
export const MAX_ENGINE_YEARS = 3;
export const SUPPLIERS: EngineSupplier[] = ['mercedes', 'ferrari', 'renault', 'honda', 'cosworth'];

/** Temporada de referência para dados (regulamento/especificação) além da era histórica. */
const dataYear = (year: number) => Math.min(year, LAST_YEAR);

/** Lista de contratos da carreira (saves antigos recebem a lista vazia sob demanda). */
export function engineContracts(career: Career): EngineContract[] {
  if (!career.engineContracts) career.engineContracts = [];
  return career.engineContracts;
}

/** Última temporada atendida pelo contrato, já considerando uma rescisão negociada. */
export function contractEnd(k: EngineContract): number {
  const full = k.startYear + k.years - 1;
  return k.rescindedAfter !== undefined ? Math.min(full, k.rescindedAfter) : full;
}

/** Contrato da equipe que cobre a temporada (no máximo um: contratos nunca se sobrepõem). */
export function contractFor(career: Career, teamId: string, year: number): EngineContract | null {
  return engineContracts(career).find((k) => k.teamId === teamId && year >= k.startYear && year <= contractEnd(k)) ?? null;
}

/** O fabricante fornece motores na temporada? (Cosworth sai após 2013; Honda volta em 2015.) */
export function supplierAvailable(s: EngineSupplier, year: number): boolean {
  return !!ENGINES[dataYear(year)]?.[s];
}

/** Nome comercial do motor do fabricante na temporada (ex.: "Renault RS27"). */
export function engineLabelFor(s: EngineSupplier, year: number): string {
  const teams = SEASONS[dataYear(year)]?.teams.filter((t) => t.engine === s) ?? [];
  const pick = teams.find((t) => t.works) ?? teams[0];
  if (pick) return pick.engineLabel;
  return `${SUPPLIER_NAME[s]} ${getRegs(dataYear(year)).engineType === 'V8' ? 'V8' : 'V6 turbo híbrido'}`;
}

/** Fabricante de fábrica da equipe na temporada (ex.: Ferrari para a Scuderia Ferrari), se houver. */
export function worksSupplierOf(teamId: string, year: number): EngineSupplier | null {
  const def = SEASONS[dataYear(year)]?.teams.find((t) => t.id === teamId);
  return def?.works ? def.engine : null;
}

/**
 * Fornecedor previsto para a equipe na temporada: o contrato que a cobre; sem contrato,
 * o motor em uso (temporada atual) ou o fornecedor histórico (temporadas futuras).
 */
export function plannedSupplier(career: Career, teamId: string, year: number): EngineSupplier | null {
  const k = contractFor(career, teamId, year);
  if (k) return k.supplier;
  if (year === career.year) return career.teams[teamId]?.engine ?? null;
  if (ownEnginePlanned(career, teamId, year)) return 'proprio';
  return SEASONS[year]?.teams.find((t) => t.id === teamId)?.engine ?? null;
}

/** Equipes que o fabricante atenderá na temporada (contratos e, sem contrato, a história). */
export function supplierClients(career: Career, s: EngineSupplier, year: number): string[] {
  const ids = year === career.year ? career.teamOrder : gridIds(career, year); // inclui novas equipes; exclui as que saíram
  return ids.filter((id) => plannedSupplier(career, id, year) === s);
}

/** Vagas do fabricante na temporada: o padrão ou o número de clientes que ele teve na história. */
export function supplierCapacity(s: EngineSupplier, year: number): number {
  const hist = SEASONS[dataYear(year)]?.teams.filter((t) => t.engine === s).length ?? 0;
  return Math.max(ENGINE_CAPACITY, hist);
}

/** Relação (0–100) da equipe com o fabricante: parceria contínua melhora; rescisões desgastam. */
export function supplierRelation(career: Career, teamId: string, s: EngineSupplier): number {
  let r = 50;
  const together = career.history.filter((h) => h.engines?.[teamId] === s).length + (career.teams[teamId]?.engine === s ? 1 : 0);
  r += Math.min(30, together * 8);
  if (worksSupplierOf(teamId, career.year) === s) r += 20;
  for (const k of engineContracts(career)) {
    if (k.teamId === teamId && k.supplier === s && k.rescindedAfter !== undefined && k.origin !== 'historico') r -= 25;
  }
  r += supplierRelationBonus(career, teamId, s); // declarações na imprensa
  return clamp(r, 0, 100);
}

/** Custo anual padrão do motor de cliente (sem contrato negociado). */
export function baseEngineCost(year: number): number {
  return getRegs(dataYear(year)).engineType === 'V8' ? 8 : 16;
}

/** Preço anual pedido pelo fabricante (M US$): qualidade do motor, relação, duração e procura. */
export function engineAsk(career: Career, teamId: string, s: EngineSupplier, startYear: number, years: number): number {
  if (worksSupplierOf(teamId, startYear) === s) return 0;
  const [power, rel] = engineSpec(dataYear(startYear), s);
  const quality = clamp(1 + (power - 88) * 0.03 + (rel - 85) * 0.01, 0.6, 1.5);
  const relation = 1.1 - supplierRelation(career, teamId, s) / 500;
  const length = years >= 3 ? 0.92 : years === 2 ? 0.96 : 1;
  const others = supplierClients(career, s, startYear).filter((id) => id !== teamId).length;
  const demand = others >= 3 ? 1.08 : 1;
  return round1(baseEngineCost(startYear) * quality * relation * length * demand);
}

/**
 * Primeira temporada livre para um novo contrato da equipe: nunca a temporada em curso e
 * sempre depois dos contratos já assinados (vigente e futuros), para não haver sobreposição.
 */
export function nextFreeYear(career: Career, teamId: string): number {
  let y = career.year + 1;
  for (const k of engineContracts(career)) {
    if (k.teamId === teamId && contractEnd(k) >= k.startYear) y = Math.max(y, contractEnd(k) + 1);
  }
  return y;
}

export type EngineDealStatus = 'disponivel' | 'renovacao' | 'sem-vagas' | 'indisponivel' | 'recusa' | 'fim-da-era' | 'motor-proprio';

export const DEAL_LABEL: Record<EngineDealStatus, string> = {
  disponivel: 'Disponível', renovacao: 'Renovação', 'sem-vagas': 'Sem vagas', indisponivel: 'Indisponível', recusa: 'Recusa negociar', 'fim-da-era': 'Encerrada', 'motor-proprio': 'Motor próprio',
};

export interface EngineQuote {
  supplier: EngineSupplier;
  teamId: string;
  startYear: number;
  endYear: number;
  years: number;
  /** Custo anual pedido (M US$). */
  cost: number;
  /** Sinal pago na assinatura (10% do primeiro ano). */
  deposit: number;
  /** Desempenho e confiabilidade esperados na primeira temporada do contrato. */
  power: number;
  reliability: number;
  relation: number;
  works: boolean;
  clients: number;
  capacity: number;
  status: EngineDealStatus;
  ok: boolean;
  note: string;
}

/** Condições que o fabricante oferece à equipe para um contrato de `years` temporadas. */
export function engineQuote(career: Career, teamId: string, s: EngineSupplier, years: number): EngineQuote {
  const startYear = nextFreeYear(career, teamId);
  const n = clamp(Math.round(years), 1, MAX_ENGINE_YEARS);
  const endYear = startYear + n - 1;
  const [power, reliability] = engineSpec(dataYear(startYear), s);
  const relation = supplierRelation(career, teamId, s);
  const cost = engineAsk(career, teamId, s, startYear, n);
  const clients = supplierClients(career, s, startYear).filter((id) => id !== teamId).length;
  const capacity = supplierCapacity(s, startYear);
  const q: EngineQuote = {
    supplier: s, teamId, startYear, endYear, years: n, cost, deposit: round1(cost * 0.1), power, reliability, relation,
    works: worksSupplierOf(teamId, startYear) === s, clients, capacity, status: 'disponivel', ok: true, note: '',
  };
  const fail = (status: EngineDealStatus, note: string) => ({ ...q, status, ok: false, note });
  if (startYear > LAST_YEAR) return fail('fim-da-era', 'Não há temporada seguinte na era histórica.');
  for (let y = startYear; y <= Math.min(endYear, LAST_YEAR); y++) {
    if (!supplierAvailable(s, y)) return fail('indisponivel', `${SUPPLIER_NAME[s]} não fornece motores em ${y}.`);
    const others = supplierClients(career, s, y).filter((id) => id !== teamId).length;
    if (others >= supplierCapacity(s, y)) return fail('sem-vagas', `${SUPPLIER_NAME[s]} já atende ${others} equipes em ${y}.`);
  }
  const own = engineProjectFor(career, teamId);
  if (own && own.stage < 4 && endYear >= own.plannedDebut) {
    return fail('motor-proprio', startYear >= own.plannedDebut
      ? `O motor próprio estreia em ${own.plannedDebut}: não há temporada a contratar antes disso.`
      : `O motor próprio estreia em ${own.plannedDebut}: o contrato externo pode ir no máximo até ${own.plannedDebut - 1}.`);
  }
  if (relation < 25) return fail('recusa', `A relação com a ${SUPPLIER_NAME[s]} está desgastada: o fabricante não quer negociar.`);
  const renewal = plannedSupplier(career, teamId, startYear - 1) === s;
  return { ...q, status: renewal ? 'renovacao' : 'disponivel', note: renewal ? 'Renovação com o fornecedor atual.' : 'Fabricante aberto a negociar.' };
}

/**
 * Assina um contrato de motor. A vigência começa em nextFreeYear (no mínimo a próxima temporada):
 * o motor usado na temporada atual não é alterado. Paga 10% do primeiro ano como sinal.
 */
export function signEngineContract(career: Career, teamId: string, s: EngineSupplier, years: number, origin: Exclude<EngineContractOrigin, 'historico'>, rng?: Rng): { ok: boolean; msg: string; contract?: EngineContract } {
  const team = career.teams[teamId];
  if (!team) return { ok: false, msg: 'Equipe inexistente.' };
  const q = engineQuote(career, teamId, s, years);
  if (!q.ok) return { ok: false, msg: q.note };
  const clash = engineContracts(career).some((k) => k.teamId === teamId && k.startYear <= q.endYear && contractEnd(k) >= q.startYear);
  if (clash) return { ok: false, msg: 'Já existe contrato de motor para essas temporadas.' };
  if (origin === 'jogador' && team.balance < q.deposit) return { ok: false, msg: `Saldo insuficiente para o sinal (US$ ${q.deposit.toFixed(1)} mi).` };
  const r = rng ?? rngOf(career);
  const k: EngineContract = {
    id: r.id('eng'), teamId, supplier: s, signedYear: career.year, signedRound: career.round,
    startYear: q.startYear, years: q.years, cost: q.cost, origin,
  };
  engineContracts(career).push(k);
  if (!rng) commit(career, r);
  team.balance = round1(team.balance - q.deposit);
  const period = q.endYear > q.startYear ? `${q.startYear}–${q.endYear}` : `${q.startYear}`;
  const change = plannedSupplier(career, teamId, q.startYear - 1) !== s;
  news(career, 'engine', change
    ? `${team.name} fecha com a ${SUPPLIER_NAME[s]} para ${period}: troca de fornecedor a partir de ${q.startYear} (segue com ${SUPPLIER_NAME[team.engine]} até o fim de ${career.year}).`
    : `${team.name} renova com a ${SUPPLIER_NAME[s]} para ${period}.`);
  return { ok: true, msg: `Contrato com a ${SUPPLIER_NAME[s]} confirmado para ${q.startYear}.`, contract: k };
}

/** Multa de rescisão: 50% do que faltava pagar nas temporadas futuras do contrato. */
export function rescissionFee(career: Career, k: EngineContract): number {
  const from = Math.max(career.year + 1, k.startYear);
  const remaining = contractEnd(k) - from + 1;
  return remaining > 0 ? round1(k.cost * remaining * 0.5) : 0;
}

/**
 * Rescisão negociada: o contrato deixa de valer a partir da próxima temporada (a atual nunca muda).
 * Um contrato que ainda não começou é cancelado. Desgasta a relação com o fabricante.
 */
export function rescindEngineContract(career: Career, contractId: string): { ok: boolean; msg: string } {
  const k = engineContracts(career).find((x) => x.id === contractId);
  if (!k) return { ok: false, msg: 'Contrato não encontrado.' };
  if (k.rescindedAfter !== undefined) return { ok: false, msg: 'Contrato já rescindido.' };
  if (contractEnd(k) <= career.year) return { ok: false, msg: 'O contrato não tem temporadas futuras a rescindir.' };
  const team = career.teams[k.teamId];
  const fee = rescissionFee(career, k);
  if (k.teamId === career.playerTeamId && team && team.balance < fee) return { ok: false, msg: `Saldo insuficiente para a multa (US$ ${fee.toFixed(1)} mi).` };
  k.rescindedAfter = Math.max(career.year, k.startYear - 1);
  if (team) team.balance = round1(team.balance - fee);
  const what = k.startYear > career.year ? 'cancela o contrato' : `encerra o contrato ao fim de ${career.year}`;
  news(career, 'engine', `${team?.name ?? k.teamId} ${what} com a ${SUPPLIER_NAME[k.supplier]} (multa de US$ ${fee.toFixed(1)} mi).`);
  return { ok: true, msg: `Rescisão concluída (multa de US$ ${fee.toFixed(1)} mi).` };
}

/**
 * Garante que cada equipe tenha o contrato da temporada em curso. Sem contrato negociado,
 * registra o fornecimento histórico (1 temporada). Também migra saves antigos.
 */
export function ensureEngineContracts(career: Career) {
  const list = engineContracts(career);
  for (const team of Object.values(career.teams)) {
    if (contractFor(career, team.id, career.year)) continue;
    list.push({
      id: `hist-${career.year}-${team.id}`, teamId: team.id, supplier: team.engine, signedYear: career.year - 1, signedRound: 0,
      startYear: career.year, years: 1, cost: team.works ? 0 : baseEngineCost(career.year), origin: team.engine === 'proprio' ? 'proprio' : 'historico',
    });
  }
}

/** Definição da equipe para a temporada com o motor contratado (sem contrato, vale a história). */
export function withContractedEngine(career: Career, def: SeasonTeamDef, year: number): SeasonTeamDef {
  const k = contractFor(career, def.id, year);
  if (!k || k.supplier === def.engine || k.supplier === 'proprio') return def; // motor próprio: withOwnEngine
  return { ...def, engine: k.supplier, engineLabel: engineLabelFor(k.supplier, year), works: false, engineOverride: undefined };
}

/** Notícias da virada de temporada: equipes que passam a usar outro fornecedor. */
export function announceEngineChanges(career: Career, oldTeams: Record<string, TeamState>, year: number) {
  for (const team of Object.values(career.teams)) {
    const prev = oldTeams[team.id];
    if (!prev || prev.engine === team.engine) continue;
    const k = contractFor(career, team.id, year);
    const signed = k && k.origin !== 'historico' ? ` (contrato assinado em ${k.signedYear})` : '';
    news(career, 'engine', `Início da vigência: ${team.name} troca ${SUPPLIER_NAME[prev.engine]} por ${SUPPLIER_NAME[team.engine]} em ${year}${signed}.`);
  }
}

/** Temporadas seguidas, a partir de `from`, em que a história mantém a equipe com o fabricante. */
function historicalRun(teamId: string, s: EngineSupplier, from: number): number {
  let n = 0;
  while (n < MAX_ENGINE_YEARS && from + n <= LAST_YEAR && SEASONS[from + n]?.teams.find((t) => t.id === teamId)?.engine === s) n++;
  return n;
}

/**
 * Nota que a IA dá a um fabricante: desempenho e confiabilidade esperados, custo em relação ao
 * orçamento (pesa mais para equipes pequenas), relação, competitividade e continuidade histórica.
 */
export function aiEngineScore(career: Career, teamId: string, s: EngineSupplier, year: number): number {
  const team = career.teams[teamId];
  const [power, rel] = engineSpec(dataYear(year), s);
  const cost = engineAsk(career, teamId, s, year, 1);
  const pos = career.teamOrder.indexOf(teamId) + 1 || career.teamOrder.length;
  const ambition = clamp(1.3 - pos * 0.05, 0.7, 1.25); // equipes da frente priorizam desempenho
  const thrift = team.budget < 150 ? 1.6 : team.budget < 250 ? 1.1 : 0.7;
  let score = power * ambition + rel * 0.5 - (cost / Math.max(40, team.budget)) * 150 * thrift + supplierRelation(career, teamId, s) * 0.1;
  if (SEASONS[year]?.teams.find((t) => t.id === teamId)?.engine === s) score += 12; // roteiro histórico
  if (worksSupplierOf(teamId, year) === s) score += 40; // equipe de fábrica fica com o próprio motor
  return score;
}

/**
 * IA: a partir de 40% da temporada, cada equipe sem motor garantido para o ano seguinte negocia
 * (até a última etapa todas fecham). A vigência começa sempre na próxima temporada.
 */
export function aiEngineTick(career: Career) {
  if (career.year >= LAST_YEAR) return;
  const Y = career.year + 1;
  const total = career.calendar.length;
  if (career.round < Math.ceil(total * 0.4)) return;
  const last = career.round >= total;
  const rng = rngOf(career);
  for (const teamId of career.teamOrder) {
    if (teamId === career.playerTeamId || !career.teams[teamId]) continue;
    if (!gridIds(career, Y).includes(teamId)) continue; // equipe deixa o campeonato ou foi vendida
    if (contractFor(career, teamId, Y) || nextFreeYear(career, teamId) > Y) continue;
    if (ownEnginePlanned(career, teamId, Y)) continue; // estreia do motor próprio
    if (!last && !rng.chance(0.3)) continue;
    const options = SUPPLIERS.filter((s) => engineQuote(career, teamId, s, 1).ok)
      .sort((a, b) => aiEngineScore(career, teamId, b, Y) - aiEngineScore(career, teamId, a, Y));
    for (const s of options) {
      const run = historicalRun(teamId, s, Y);
      let years = run > 0 ? run : rng.int(1, 2);
      while (years > 1 && !engineQuote(career, teamId, s, years).ok) years--;
      if (signEngineContract(career, teamId, s, years, 'ia', rng).ok) break;
    }
  }
  commit(career, rng);
}

export type EngineContractStatus = 'confirmado' | 'vigente' | 'encerrado' | 'cancelado';

/** Situação do contrato na temporada em curso. */
export function contractStatus(career: Career, k: EngineContract): EngineContractStatus {
  if (contractEnd(k) < k.startYear) return 'cancelado';
  if (k.startYear > career.year) return 'confirmado';
  return contractEnd(k) >= career.year ? 'vigente' : 'encerrado';
}

/** Custo anual do motor da equipe na temporada (contrato vigente ou o valor padrão). */
export function engineCostFor(career: Career, team: TeamState, year = career.year): number {
  const k = contractFor(career, team.id, year);
  if (k) return k.cost;
  return team.works ? 0 : baseEngineCost(year);
}
