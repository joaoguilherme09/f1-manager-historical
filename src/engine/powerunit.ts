// ===== Motor próprio: a equipe vira fabricante independente de unidades de potência =====
// O projeto passa por três etapas, uma por temporada completa (pesquisa e concepção, construção e
// engenharia, testes e homologação). A estreia é no mínimo três temporadas depois do início e o prazo
// nunca é encurtado por dinheiro. Nas duas primeiras temporadas de uso a confiabilidade é reduzida e o
// motor quebra com frequência (em treinos e corridas); investimento e experiência atenuam, sem eliminar.
import { ENGINES, SUPPLIER_NAME, getRegs } from '../data/regulations';
import { LAST_YEAR, SEASONS } from '../data/seasons';
import { getTrack } from '../data/tracks';
import { staffRating } from './car';
import { commit, news, rngOf } from './career';
import { contractEnd, contractFor, engineContracts } from './engines';
import { gridIds } from './grid';
import { Rng, clamp, round1 } from './rng';
import type {
  Career, OwnEngineArea, OwnEngineCost, OwnEngineFocus, OwnEngineFunding, OwnEngineLog, OwnEngineProject, SeasonTeamDef, TeamState, WeekendState,
} from './types';

/** Temporadas completas mínimas de desenvolvimento (uma por etapa). */
export const MIN_DEV_SEASONS = 3;
/** Nível mínimo da Fábrica para iniciar o projeto. */
export const MIN_FACTORY = 3;
/** Nota recomendada do chefe de motores (abaixo disso o projeto rende menos e atrasa mais). */
export const MIN_POWER_STAFF = 60;

export const STAGE_NAME: Record<1 | 2 | 3 | 4, string> = {
  1: 'Pesquisa e concepção', 2: 'Construção e engenharia', 3: 'Testes e homologação', 4: 'Concluído',
};
export const STAGE_TASKS: Record<1 | 2 | 3, string[]> = {
  1: ['Definição da arquitetura do motor', 'Primeiros componentes', 'Contratação de especialistas', 'Pesquisa de desempenho e eficiência'],
  2: ['Componentes internos', 'Integração dos sistemas', 'Testes de bancada', 'Identificação de falhas', 'Ganhos de potência e eficiência'],
  3: ['Testes de resistência', 'Avaliação de temperatura', 'Testes de desempenho', 'Correção de problemas', 'Preparação para a estreia'],
};
export const FOCUS_LABEL: Record<OwnEngineFocus, string> = {
  potencia: 'Potência máxima', equilibrio: 'Equilibrado', confiabilidade: 'Confiabilidade', eficiencia: 'Eficiência',
};
export const FUNDING_LABEL: Record<OwnEngineFunding, string> = { minimo: 'Mínimo', padrao: 'Padrão', intenso: 'Intenso' };
export const AREA_LABEL: Record<OwnEngineArea, string> = {
  potencia: 'Aumentar potência', confiabilidade: 'Melhorar confiabilidade', eficiencia: 'Melhorar eficiência',
  consumo: 'Reduzir consumo', termica: 'Resistência térmica', desgaste: 'Reduzir desgaste',
};
export const COST_LABEL: Record<OwnEngineCost, string> = {
  pesquisa: 'Pesquisa', desenvolvimento: 'Desenvolvimento', fabricacao: 'Fabricação', testes: 'Testes', engenheiros: 'Contratação de engenheiros',
  manutencao: 'Manutenção', correcoes: 'Correção de falhas', atualizacoes: 'Atualização de componentes',
};

/** Efeito do investimento: custo, ritmo da etapa e qualidade da pesquisa. */
const FUND: Record<OwnEngineFunding, { cost: number; pace: number; quality: number; maint: number }> = {
  minimo: { cost: 0.6, pace: 0.78, quality: 0.75, maint: 0.6 },
  padrao: { cost: 1, pace: 1, quality: 1, maint: 1 },
  intenso: { cost: 1.7, pace: 1.12, quality: 1.3, maint: 1.5 },
};
/** Peso de cada frente de pesquisa conforme o foco escolhido (frentes independentes). */
const FOCUS: Record<OwnEngineFocus, { power: number; reliability: number; efficiency: number }> = {
  potencia: { power: 1.4, reliability: 0.7, efficiency: 0.8 },
  equilibrio: { power: 1, reliability: 1, efficiency: 1 },
  confiabilidade: { power: 0.75, reliability: 1.4, efficiency: 0.9 },
  eficiencia: { power: 0.85, reliability: 1, efficiency: 1.5 },
};
/** O que cada etapa pesquisa. */
const STAGE_MIX: Record<1 | 2 | 3, { power: number; reliability: number; efficiency: number }> = {
  1: { power: 1, reliability: 0.4, efficiency: 1 },
  2: { power: 1.1, reliability: 0.9, efficiency: 0.7 },
  3: { power: 0.5, reliability: 1.4, efficiency: 0.6 },
};
/** Para onde vai o dinheiro de cada etapa. */
const STAGE_COSTS: Record<1 | 2 | 3, Partial<Record<OwnEngineCost, number>>> = {
  1: { pesquisa: 0.45, engenheiros: 0.35, desenvolvimento: 0.2 },
  2: { desenvolvimento: 0.4, fabricacao: 0.3, testes: 0.2, engenheiros: 0.1 },
  3: { testes: 0.45, correcoes: 0.3, fabricacao: 0.15, engenheiros: 0.1 },
};
/** Circuitos quentes: mais exigência térmica. */
const HOT_TRACKS = new Set(['bahrain', 'bahrain_end', 'sakhir_outer', 'sepang', 'marina_bay', 'yas_marina', 'hungaroring', 'losail', 'jeddah', 'buddh', 'hermanos_rodriguez', 'baku', 'interlagos']);
/** Motivos de abandono do motor próprio (contam como troca de unidade). */
export const OWN_ENGINE_REASONS = ['Superaquecimento do motor', 'Falha de componente do motor', 'Problema interno no motor', 'Falha de pressão de óleo', 'Falha no MGU-K'];

const dataYear = (year: number) => Math.min(year, LAST_YEAR);

/** Projetos de motor próprio da carreira (saves antigos recebem a lista vazia sob demanda). */
export function engineProjects(career: Career): OwnEngineProject[] {
  if (!career.engineProjects) career.engineProjects = [];
  return career.engineProjects;
}

/** Projeto em andamento ou concluído da equipe (ignora os abandonados). */
export function activeProject(career: Career, teamId: string): OwnEngineProject | null {
  return engineProjects(career).find((p) => p.teamId === teamId && p.abandoned === undefined) ?? null;
}

/** O motor próprio está homologado e pode correr na temporada? */
export function ownEngineReady(career: Career, teamId: string, year: number): OwnEngineProject | null {
  const p = activeProject(career, teamId);
  return p && p.stage === 4 && p.debutYear !== null && p.debutYear <= year ? p : null;
}

/** A equipe planeja usar o motor próprio na temporada (projeto com estreia prevista até lá)? */
export function ownEnginePlanned(career: Career, teamId: string, year: number): boolean {
  const p = activeProject(career, teamId);
  return !!p && (p.debutYear ?? p.plannedDebut) <= year;
}

/** Potência do melhor fabricante na temporada (referência do regulamento da época). */
export function eraTopPower(year: number): number {
  return Math.max(...Object.values(ENGINES[dataYear(year)] ?? {}).map((v) => v![0]), 85);
}

/** Custos de referência (M US$): investimento inicial, desenvolvimento por temporada e manutenção. */
export function ownEngineCosts(year: number) {
  const v8 = getRegs(dataYear(year)).engineType === 'V8';
  return v8 ? { initial: 35, season: 55, maintenance: 12 } : { initial: 50, season: 80, maintenance: 18 };
}

/** Atributos que a pesquisa acumulada produz. Potência e confiabilidade vêm de frentes independentes. */
export function estimateFromResearch(research: OwnEngineProject['research'], year: number) {
  const top = eraTopPower(year);
  return {
    power: round1(clamp(top - 15 + research.power * 0.17, 66, top + 1)),
    reliability: round1(clamp(66 + research.reliability * 0.27, 55, 95)),
    efficiency: round1(clamp(45 + research.efficiency * 0.5, 30, 98)),
    thermal: round1(clamp(45 + research.reliability * 0.3 + research.efficiency * 0.15, 30, 98)),
    wear: round1(clamp(45 + research.reliability * 0.35 + research.power * 0.05, 30, 98)),
  };
}

/** Atualiza as estimativas do projeto em desenvolvimento. */
function refreshEstimate(p: OwnEngineProject) {
  Object.assign(p, estimateFromResearch(p.research, p.plannedDebut));
}

/** Nome padrão do motor (ex.: "RBR PU-13"). */
export function defaultEngineName(team: TeamState, debut: number): string {
  return `${team.short} ${getRegs(dataYear(debut)).engineType === 'V8' ? 'V8' : 'PU'}-${String(debut).slice(2)}`;
}

/** Registra um fato no histórico do projeto. */
function logEvent(career: Career, p: OwnEngineProject, kind: OwnEngineLog['kind'], text: string) {
  p.log.unshift({ year: career.year, round: career.round, kind, text });
  if (p.log.length > 150) p.log.length = 150;
}

export interface OwnEnginePreview {
  initial: number;
  seasonCost: Record<OwnEngineFunding, number>;
  maintenance: number;
  startYear: number;
  plannedDebut: number;
  engineType: 'V8' | 'V6H';
  power: [number, number];
  reliability: [number, number];
  staff: { rating: number; required: number; ok: boolean };
  factory: { level: number; required: number; ok: boolean };
  contractWarning: string | null;
  problems: string[];
  ok: boolean;
}

/** O que a equipe vê antes de confirmar o investimento. */
export function ownEnginePreview(career: Career, teamId: string): OwnEnginePreview {
  const team = career.teams[teamId];
  const plannedDebut = career.year + MIN_DEV_SEASONS;
  const costs = ownEngineCosts(plannedDebut);
  const top = eraTopPower(plannedDebut);
  const staff = staffRating(career, teamId, 'power');
  const problems: string[] = [];
  if (team.works && team.engine !== 'proprio') problems.push('A equipe já é fabricante: usa o motor da própria fábrica.');
  if (activeProject(career, teamId)) problems.push('A equipe já tem um projeto de motor próprio.');
  if (plannedDebut > LAST_YEAR) problems.push(`Sem tempo para estrear na era histórica: o motor só ficaria pronto em ${plannedDebut}.`);
  if (career.phase !== 'season' || career.round >= career.calendar.length) problems.push('Inicie o projeto durante a temporada, com GPs a disputar.');
  if (team.facilities.factory < MIN_FACTORY) problems.push(`Estrutura insuficiente: a Fábrica precisa do nível ${MIN_FACTORY} (atual ${team.facilities.factory}).`);
  if (team.balance < costs.initial) problems.push(`Saldo insuficiente para o investimento inicial (US$ ${costs.initial} mi).`);
  const ext = engineContracts(career).find((k) => k.teamId === teamId && k.supplier !== 'proprio' && contractEnd(k) >= plannedDebut && contractEnd(k) >= k.startYear);
  return {
    initial: costs.initial,
    seasonCost: { minimo: round1(costs.season * FUND.minimo.cost), padrao: costs.season, intenso: round1(costs.season * FUND.intenso.cost) },
    maintenance: costs.maintenance,
    startYear: career.year, plannedDebut, engineType: getRegs(dataYear(plannedDebut)).engineType,
    power: [round1(top - 9), round1(top + 1)], reliability: [76, 93],
    staff: { rating: round1(staff), required: MIN_POWER_STAFF, ok: staff >= MIN_POWER_STAFF },
    factory: { level: team.facilities.factory, required: MIN_FACTORY, ok: team.facilities.factory >= MIN_FACTORY },
    contractWarning: ext ? `O contrato com a ${SUPPLIER_NAME[ext.supplier]} vai até ${contractEnd(ext)}: rescinda-o ou o motor próprio só estreará em ${contractEnd(ext) + 1}.` : null,
    problems, ok: problems.length === 0,
  };
}

/** Confirma o investimento e inicia o projeto (etapa 1). A equipe segue com o fornecedor atual. */
export function startOwnEngine(career: Career, teamId: string, opts: { name?: string; focus: OwnEngineFocus; funding: OwnEngineFunding }, rng?: Rng): { ok: boolean; msg: string; project?: OwnEngineProject } {
  const pv = ownEnginePreview(career, teamId);
  if (!pv.ok) return { ok: false, msg: pv.problems[0] };
  const team = career.teams[teamId];
  const r = rng ?? rngOf(career);
  const p: OwnEngineProject = {
    id: r.id('pu'), teamId, name: opts.name?.trim().slice(0, 30) || defaultEngineName(team, pv.plannedDebut),
    startYear: career.year, startRound: career.round, stage: 1, stageProgress: 0, plannedDebut: pv.plannedDebut, debutYear: null,
    engineType: pv.engineType, focus: opts.focus, funding: opts.funding, research: { power: 0, reliability: 0, efficiency: 0 },
    power: 0, reliability: 0, efficiency: 0, thermal: 0, wear: 0, experience: 0, invested: pv.initial,
    costs: { pesquisa: round1(pv.initial * 0.4), engenheiros: round1(pv.initial * 0.35), desenvolvimento: round1(pv.initial * 0.25) },
    seasonCosts: { [career.year]: pv.initial }, issues: [], log: [], failures: [], upgrades: [], done: {},
  };
  refreshEstimate(p);
  engineProjects(career).push(p);
  team.balance = round1(team.balance - pv.initial);
  logEvent(career, p, 'marco', `Projeto iniciado: investimento inicial de US$ ${pv.initial} mi. Estreia prevista para ${pv.plannedDebut}.`);
  news(career, 'engine', `${team.name} anuncia motor próprio (${p.name}): desenvolvimento a partir de ${career.year}, estreia prevista para ${pv.plannedDebut}. Até lá segue com motores ${team.engineLabel}.`);
  if (!rng) commit(career, r);
  return { ok: true, msg: `Projeto ${p.name} iniciado. Estreia prevista: ${pv.plannedDebut}.`, project: p };
}

/** Muda a prioridade da pesquisa (só durante o desenvolvimento). */
export function setOwnEngineFocus(career: Career, teamId: string, focus: OwnEngineFocus): string | null {
  const p = activeProject(career, teamId);
  if (!p) return 'Nenhum projeto em andamento.';
  if (p.stage === 4) return 'O motor já foi homologado: use as atualizações.';
  if (p.focus === focus) return null;
  p.focus = focus;
  logEvent(career, p, 'marco', `Prioridade da pesquisa alterada para "${FOCUS_LABEL[focus]}".`);
  return null;
}

/** Muda o nível de investimento (vale a partir do próximo GP; não encurta o prazo). */
export function setOwnEngineFunding(career: Career, teamId: string, funding: OwnEngineFunding): string | null {
  const p = activeProject(career, teamId);
  if (!p) return 'Nenhum projeto em andamento.';
  if (p.funding === funding) return null;
  p.funding = funding;
  logEvent(career, p, 'marco', `Investimento ajustado para "${FUNDING_LABEL[funding]}".`);
  return null;
}

/** Abandona o projeto: o dinheiro investido é perdido e a equipe continua com fornecedor externo. */
export function abandonOwnEngine(career: Career, teamId: string): string | null {
  const p = activeProject(career, teamId);
  if (!p) return 'Nenhum projeto em andamento.';
  if (career.teams[teamId]?.engine === 'proprio') return 'O motor próprio está em uso nesta temporada: contrate um fornecedor para a próxima antes de encerrar o programa.';
  p.abandoned = career.year;
  logEvent(career, p, 'marco', `Projeto abandonado após US$ ${p.invested.toFixed(1)} mi investidos.`);
  news(career, 'engine', `${career.teams[teamId]?.name ?? teamId} abandona o projeto de motor próprio ${p.name}.`);
  return null;
}

/** GPs disponíveis para a etapa atual nesta temporada (a etapa 1 começa no GP em que o projeto nasceu). */
export function stageRaces(career: Career, p: OwnEngineProject): number {
  const n = career.calendar.length;
  return p.stage === 1 && career.year === p.startYear ? Math.max(1, n - p.startRound) : n;
}

/** Custo do motor próprio por GP: desenvolvimento (etapas 1–3) ou manutenção (homologado). */
export function ownEngineRaceCost(career: Career, team: TeamState): number {
  const p = activeProject(career, team.id);
  if (!p) return 0;
  const n = career.calendar.length;
  const costs = ownEngineCosts(career.year);
  if (p.stage < 4) return round1((costs.season * FUND[p.funding].cost) / n);
  return round1((costs.maintenance * FUND[p.funding].maint) / n);
}

/** Distribui um gasto entre as categorias de custo do projeto. */
function spend(career: Career, p: OwnEngineProject, amount: number, mix: Partial<Record<OwnEngineCost, number>>) {
  for (const [k, w] of Object.entries(mix) as [OwnEngineCost, number][]) p.costs[k] = round1((p.costs[k] ?? 0) + amount * w);
  p.invested = round1(p.invested + amount);
  p.seasonCosts[career.year] = round1((p.seasonCosts[career.year] ?? 0) + amount);
}

const ISSUES_V8 = ['Vibração no virabrequim', 'Superaquecimento dos cabeçotes', 'Pressão de óleo irregular', 'Desgaste prematuro dos pistões', 'Falha na injeção', 'Vazamento no sistema de arrefecimento'];
const ISSUES_HY = ['Superaquecimento do turbo', 'Instabilidade do MGU-K', 'Falha de software do MGU-H', 'Desgaste da bateria', 'Pressão de óleo irregular', 'Falha na injeção direta', 'Vibração no virabrequim'];

/** Testes de bancada, de resistência e de temperatura: identificam e corrigem problemas. */
function testEvent(career: Career, p: OwnEngineProject, rng: Rng) {
  if (p.stage === 1 || !rng.chance(p.stage === 2 ? 0.35 : 0.5)) return;
  const pool = (p.engineType === 'V8' ? ISSUES_V8 : ISSUES_HY).filter((x) => !p.issues.includes(x));
  const solve = p.stage === 3 && p.issues.length > 0 && rng.chance(p.funding === 'intenso' ? 0.75 : p.funding === 'minimo' ? 0.45 : 0.6);
  if (solve) {
    const fixed = p.issues.splice(rng.int(0, p.issues.length - 1), 1)[0];
    p.research.reliability = clamp(p.research.reliability + 1.5, 0, 100);
    logEvent(career, p, 'solucao', `Problema corrigido: ${fixed.toLowerCase()}.`);
  } else if (pool.length && rng.chance(p.stage === 2 ? 0.45 : 0.25)) {
    const found = rng.pick(pool);
    p.issues.push(found);
    logEvent(career, p, 'problema', `Problema identificado nos testes: ${found.toLowerCase()}.`);
  } else {
    const kind = p.stage === 2 ? 'Teste de bancada' : rng.pick(['Teste de resistência', 'Avaliação de temperatura', 'Teste de desempenho']);
    const est = estimateFromResearch(p.research, p.plannedDebut);
    logEvent(career, p, 'teste', `${kind}: potência estimada ${est.power.toFixed(1)}, confiabilidade ${est.reliability.toFixed(1)}.`);
  }
}

/**
 * Um GP de desenvolvimento: avança a etapa (no máximo até 100% — a etapa só muda na virada de
 * temporada), acumula pesquisa conforme investimento, engenheiros, estrutura e foco, e registra gastos.
 */
function developRace(career: Career, p: OwnEngineProject, team: TeamState, rng: Rng) {
  const stage = p.stage as 1 | 2 | 3;
  const f = FUND[p.funding];
  const staffK = clamp(staffRating(career, p.teamId, 'power') / 65, 0.6, 1.4);
  const fac = 0.85 + team.facilities.factory * 0.04 + team.facilities.simulator * 0.02;
  let pace = (100 / stageRaces(career, p)) * 1.1 * f.pace * Math.sqrt(staffK) * fac;
  if (team.balance < 0) pace *= 0.5; // sem caixa, o trabalho desacelera
  p.stageProgress = round1(Math.min(100, p.stageProgress + pace));
  const gain = (20 / career.calendar.length) * f.quality * Math.pow(staffK, 0.7);
  for (const k of ['power', 'reliability', 'efficiency'] as const) {
    p.research[k] = round1(clamp(p.research[k] + gain * FOCUS[p.focus][k] * STAGE_MIX[stage][k] * rng.range(0.7, 1.3), 0, 100));
  }
  spend(career, p, ownEngineRaceCost(career, team), STAGE_COSTS[stage]);
  testEvent(career, p, rng);
  refreshEstimate(p);
}

/** Atenuação (0–0,35) que investimento, experiência, atualizações e engenheiros dão à fase inicial. */
function earlyMitigation(career: Career, p: OwnEngineProject): number {
  const staff = staffRating(career, p.teamId, 'power');
  const fund = p.funding === 'intenso' ? 0.08 : p.funding === 'minimo' ? -0.05 : 0;
  return clamp((p.experience / 100) * 0.15 + (p.done.confiabilidade ?? 0) * 0.04 + fund + (staff - 60) / 300, 0, 0.35);
}

/** Penalidade de confiabilidade conforme a temporada de uso (0 = estreia). Nas duas primeiras é inevitável. */
export function ownEnginePenalty(career: Career, p: OwnEngineProject, year: number): number {
  if (p.debutYear === null) return 0;
  const u = year - p.debutYear;
  const mitig = earlyMitigation(career, p);
  if (u <= 0) return round1(24 * (1 - mitig));
  if (u === 1) return round1(15 * (1 - mitig));
  return round1(Math.max(0, 8 - (u - 2) * 3) * (1 - p.experience / 150));
}

/** Confiabilidade efetiva do motor próprio na temporada. */
export function ownEngineEffectiveRel(career: Career, p: OwnEngineProject, year = career.year): number {
  return round1(clamp(p.reliability - ownEnginePenalty(career, p, year), 40, 97));
}

/**
 * Probabilidade extra, por volta, de falha do motor próprio. Muito alta na estreia, ainda alta na
 * segunda temporada; depois depende da confiabilidade. Cresce com a exigência de potência do circuito,
 * o calor, o desgaste ao longo do ano e a falta de manutenção.
 */
export function ownEngineRisk(career: Career, team: TeamState, trackId: string): number {
  if (team.engine !== 'proprio') return 0;
  const p = ownEngineReady(career, team.id, career.year);
  if (!p || p.debutYear === null) return 0;
  const u = career.year - p.debutYear;
  const rel = ownEngineEffectiveRel(career, p);
  const base = u <= 0 ? 0.0068 : u === 1 ? 0.0042 : 0.0009 * clamp((92 - rel) / 12, 0, 2);
  const early = u <= 1 ? 1 - earlyMitigation(career, p) * 0.8 : 1; // nunca some na fase inicial
  const track = getTrack(trackId);
  const demand = 0.7 + (track?.power ?? 0.5) * 0.6;
  const heat = HOT_TRACKS.has(trackId) ? 1.25 * (1.3 - p.thermal / 250) : 1.15 - p.thermal / 400;
  const wear = (1 + (career.round / Math.max(1, career.calendar.length)) * 0.35) * (1.2 - p.wear / 300);
  const upkeep = p.funding === 'minimo' ? 1.15 : 1;
  return base * early * demand * heat * wear * upkeep;
}

/** Sorteia o tipo de problema: abandono (falha grave) ou perda de potência. */
export function ownEngineFailure(rng: Rng, year: number): { dnf: boolean; reason: string } {
  if (!rng.chance(0.65)) return { dnf: false, reason: 'Perda de potência' };
  const pool = OWN_ENGINE_REASONS.filter((r) => year >= 2014 || r !== 'Falha no MGU-K');
  return { dnf: true, reason: rng.pick(pool) };
}

/** Registra uma falha do motor próprio (treino ou corrida): alimenta relatórios e experiência. */
export function logOwnEngineFailure(career: Career, teamId: string, driverId: string, session: 'treino' | 'corrida', reason: string, dnf: boolean) {
  const p = ownEngineReady(career, teamId, career.year);
  if (!p) return;
  p.failures.push({ year: career.year, round: career.round, driverId, session, reason, dnf });
  if (p.failures.length > 400) p.failures.splice(0, p.failures.length - 400);
  p.experience = round1(clamp(p.experience + (dnf ? 1.2 : 0.6), 0, 100)); // cada falha analisada ensina
  logEvent(career, p, 'falha', `${session === 'treino' ? 'Treino' : 'Corrida'}: ${reason.toLowerCase()}${dnf ? ' (abandono)' : ''}.`);
}

/**
 * Quebras nos treinos livres: o piloto perde tempo de pista (acerto e leitura de pneus piores) e,
 * às vezes, a unidade precisa ser trocada (conta para as punições de motor).
 */
export function ownEnginePracticeIssues(career: Career, w: WeekendState, drivers: string[], rng: Rng) {
  const track = career.calendar[w.round]?.track ?? '';
  for (const d of drivers) {
    const team = career.teams[career.drivers[d].teamId!];
    const risk = ownEngineRisk(career, team, track);
    if (!risk || !rng.chance(Math.min(0.45, risk * 35))) continue;
    const { reason } = ownEngineFailure(rng, career.year);
    w.practice.setup[d] = clamp((w.practice.setup[d] ?? 0.5) - 0.15, 0, 1);
    w.practice.tyreKnow[d] = clamp((w.practice.tyreKnow[d] ?? 0.4) - 0.15, 0, 1);
    const swap = rng.chance(0.4);
    if (swap) team.engineUses[d] = (team.engineUses[d] ?? 1) + 1;
    logOwnEngineFailure(career, team.id, d, 'treino', reason, false);
    if (team.id === career.playerTeamId) news(career, 'bad', `Treino livre: quebra no motor próprio de ${d} (${reason.toLowerCase()})${swap ? '; unidade substituída' : ''}.`);
  }
}

const UPGRADE: Record<OwnEngineArea, { cost: number; races: number; gain: number }> = {
  potencia: { cost: 9, races: 5, gain: 1.2 },
  confiabilidade: { cost: 8, races: 4, gain: 2.5 },
  eficiencia: { cost: 6, races: 4, gain: 4 },
  consumo: { cost: 5, races: 3, gain: 3 },
  termica: { cost: 6, races: 4, gain: 5 },
  desgaste: { cost: 6, races: 4, gain: 5 },
};

/** Custo, prazo e ganho de uma atualização do motor homologado. */
export function upgradeQuote(year: number, area: OwnEngineArea) {
  const u = UPGRADE[area];
  const mult = getRegs(dataYear(year)).engineType === 'V8' ? 1 : 1.3;
  return { cost: round1(u.cost * mult), races: u.races, gain: u.gain };
}

/** Inicia uma atualização (máximo de duas simultâneas, uma por área). Paga na hora. */
export function startOwnEngineUpgrade(career: Career, teamId: string, area: OwnEngineArea): { ok: boolean; msg: string } {
  const p = activeProject(career, teamId);
  const team = career.teams[teamId];
  if (!p || p.stage !== 4) return { ok: false, msg: 'Atualizações só depois da homologação do motor.' };
  if (p.upgrades.some((u) => u.area === area)) return { ok: false, msg: 'Já há uma atualização dessa área em andamento.' };
  if (p.upgrades.length >= 2) return { ok: false, msg: 'Capacidade da fábrica de motores esgotada (2 atualizações simultâneas).' };
  const q = upgradeQuote(career.year, area);
  if (team.balance < q.cost) return { ok: false, msg: `Saldo insuficiente (US$ ${q.cost.toFixed(1)} mi).` };
  team.balance = round1(team.balance - q.cost);
  spend(career, p, q.cost, { atualizacoes: 0.7, testes: 0.3 });
  p.upgrades.push({ area, remaining: q.races, total: q.races, cost: q.cost, gain: q.gain });
  logEvent(career, p, 'atualizacao', `Atualização iniciada: ${AREA_LABEL[area].toLowerCase()} (${q.races} GPs, US$ ${q.cost.toFixed(1)} mi).`);
  return { ok: true, msg: `${AREA_LABEL[area]}: pronta em ${q.races} GPs.` };
}

/** Aplica uma atualização concluída ao projeto e, se o motor estiver em uso, ao carro. */
function applyUpgrade(career: Career, p: OwnEngineProject, area: OwnEngineArea, gain: number) {
  const team = career.teams[p.teamId];
  if (area === 'potencia') p.power = round1(Math.min(eraTopPower(career.year) + 2, p.power + gain));
  if (area === 'confiabilidade') { p.reliability = round1(Math.min(96, p.reliability + gain)); p.experience = round1(Math.min(100, p.experience + 2)); }
  if (area === 'eficiencia' || area === 'consumo') p.efficiency = round1(Math.min(98, p.efficiency + gain));
  if (area === 'termica') p.thermal = round1(Math.min(98, p.thermal + gain));
  if (area === 'desgaste') p.wear = round1(Math.min(98, p.wear + gain));
  p.done[area] = (p.done[area] ?? 0) + 1;
  if (team?.engine === 'proprio') {
    if (area === 'potencia') team.parts.engine = round1(Math.min(100, team.parts.engine + gain));
    team.engineRel = ownEngineEffectiveRel(career, p);
  }
  logEvent(career, p, 'atualizacao', `Atualização concluída: ${AREA_LABEL[area].toLowerCase()}.`);
  if (p.teamId === career.playerTeamId) news(career, 'good', `${p.name}: atualização concluída (${AREA_LABEL[area].toLowerCase()}).`);
}

/** Um GP com o motor homologado: manutenção, atualizações em produção e experiência de pista. */
function serviceRace(career: Career, p: OwnEngineProject, team: TeamState) {
  spend(career, p, ownEngineRaceCost(career, team), { manutencao: 0.7, correcoes: 0.3 });
  if (team.engine === 'proprio') {
    p.experience = round1(Math.min(100, p.experience + 0.4));
    team.engineRel = ownEngineEffectiveRel(career, p); // a experiência de pista reduz a penalidade aos poucos
  }
  for (const u of [...p.upgrades]) {
    u.remaining -= 1;
    if (u.remaining <= 0) { p.upgrades = p.upgrades.filter((x) => x !== u); applyUpgrade(career, p, u.area, u.gain); }
  }
}

/** Avança todos os projetos após um GP (os custos por GP são cobrados em raceFinance). */
export function ownEngineTick(career: Career) {
  const rng = rngOf(career);
  for (const p of engineProjects(career)) {
    const team = career.teams[p.teamId];
    if (p.abandoned !== undefined || !team) continue;
    if (p.stage < 4) developRace(career, p, team, rng);
    else serviceRace(career, p, team);
  }
  commit(career, rng);
}

/** Homologação: fixa os atributos reais (com variação) e a temporada de estreia. */
function homologate(career: Career, p: OwnEngineProject, debut: number, rng: Rng) {
  const est = estimateFromResearch(p.research, debut);
  const n = () => rng.normal(0, 1.5);
  p.power = round1(clamp(est.power + n(), 66, eraTopPower(debut) + 1));
  p.reliability = round1(clamp(est.reliability + n() - p.issues.length * 1.5, 55, 95)); // problemas não resolvidos pesam
  p.efficiency = round1(clamp(est.efficiency + n(), 30, 98));
  p.thermal = round1(clamp(est.thermal + n(), 30, 98));
  p.wear = round1(clamp(est.wear + n(), 30, 98));
  p.debutYear = debut;
  p.plannedDebut = debut;
  const team = career.teams[p.teamId];
  logEvent(career, p, 'marco', `Motor homologado para ${debut}: potência ${p.power.toFixed(1)}, confiabilidade de projeto ${p.reliability.toFixed(1)}${p.issues.length ? ` (${p.issues.length} problema(s) sem solução)` : ''}.`);
  news(career, 'engine', `${team?.name ?? p.teamId} conclui o motor próprio ${p.name}: estreia em ${debut}. As duas primeiras temporadas devem ser de baixa confiabilidade.`);
}

/**
 * Virada de temporada de um projeto: etapa concluída avança (uma por temporada, no máximo);
 * etapa incompleta atrasa a estreia em um ano. Mudança de regulamento de motor custa pesquisa.
 */
function closeStage(career: Career, p: OwnEngineProject, nextYear: number, rng: Rng) {
  if (p.stage === 4) {
    const next = getRegs(dataYear(nextYear)).engineType;
    if (p.debutYear !== null && next !== p.engineType) {
      // novo regulamento: a unidade é refeita a partir da experiência acumulada
      p.power = round1(clamp(eraTopPower(nextYear) - (eraTopPower(career.year) - p.power) - 3, 66, eraTopPower(nextYear) + 1));
      p.reliability = round1(Math.max(55, p.reliability - 4));
      p.engineType = next;
      logEvent(career, p, 'marco', `Unidade adaptada ao novo regulamento (${next === 'V8' ? 'V8' : 'V6 turbo híbrido'}) para ${nextYear}.`);
    }
    if (p.funding === 'minimo') { p.reliability = round1(Math.max(55, p.reliability - 1.5)); logEvent(career, p, 'problema', 'Manutenção mínima: a confiabilidade de projeto caiu.'); }
    p.experience = round1(Math.min(100, p.experience + 3));
    return;
  }
  const team = career.teams[p.teamId];
  const completed = p.stageProgress >= 99.5;
  if (completed) {
    p.stage = (p.stage + 1) as 2 | 3 | 4;
    p.stageProgress = 0;
    if (p.stage < 4) logEvent(career, p, 'marco', `Etapa concluída. Início da etapa ${p.stage}: ${STAGE_NAME[p.stage].toLowerCase()}.`);
  } else {
    p.plannedDebut += 1;
    logEvent(career, p, 'problema', `Etapa ${p.stage} não concluída (${p.stageProgress.toFixed(0)}%): estreia adiada para ${p.plannedDebut}.`);
    news(career, 'engine', `${team?.name ?? p.teamId}: atraso no motor ${p.name}, estreia adiada para ${p.plannedDebut}.`);
  }
  const type = getRegs(dataYear(p.plannedDebut)).engineType;
  if (type !== p.engineType) {
    p.research.power = round1(p.research.power * 0.6);
    p.research.efficiency = round1(p.research.efficiency * 0.7);
    logEvent(career, p, 'problema', `Novo regulamento de motores (${type === 'V8' ? 'V8' : 'V6 turbo híbrido'}) para ${p.plannedDebut}: parte da pesquisa foi perdida.`);
    p.engineType = type;
  }
  if (p.stage === 4) homologate(career, p, nextYear, rng);
  else refreshEstimate(p);
}

/** Virada de temporada de todos os projetos (antes de montar as equipes do novo ano). */
export function ownEngineSeasonTransition(career: Career, nextYear: number) {
  const rng = rngOf(career);
  for (const p of engineProjects(career)) {
    if (p.abandoned !== undefined) continue;
    if (!gridIds(career, nextYear).includes(p.teamId)) { p.abandoned = career.year; continue; } // equipe saiu do grid
    closeStage(career, p, nextYear, rng);
  }
  commit(career, rng);
}

/**
 * Definição da equipe com o motor próprio, se ele estiver homologado para a temporada e não houver
 * contrato externo cobrindo o ano (o contrato vigente sempre é respeitado).
 */
export function withOwnEngine(career: Career, def: SeasonTeamDef, year: number): SeasonTeamDef {
  const p = ownEngineReady(career, def.id, year);
  if (!p) return def;
  const k = contractFor(career, def.id, year);
  if (k && k.supplier !== 'proprio') return def;
  return { ...def, engine: 'proprio', engineLabel: p.name, works: true, engineOverride: p.power };
}

/** Ajusta a confiabilidade efetiva da equipe que usa motor próprio. */
export function applyOwnEngineTeam(career: Career, team: TeamState, year = career.year) {
  const p = team.engine === 'proprio' ? ownEngineReady(career, team.id, year) : null;
  if (p) team.engineRel = ownEngineEffectiveRel(career, p, year);
  else delete team.engineRel;
}

/** Ganho de ritmo (s/volta) da eficiência do motor próprio: menos combustível a bordo. */
export function ownEngineEfficiencyGain(career: Career, team: TeamState): number {
  if (team.engine !== 'proprio') return 0;
  const p = ownEngineReady(career, team.id, career.year);
  return p ? (p.efficiency - 70) * 0.003 : 0;
}

export interface OwnEngineSeasonReport {
  year: number;
  use: number; // 1 = estreia
  reliability: number;
  penalty: number;
  practice: number;
  race: number;
  dnfs: number;
  components: Record<string, number>;
}

/** Relatório por temporada de uso: falhas em treinos e corridas, abandonos e componentes. */
export function ownEngineReport(career: Career, p: OwnEngineProject): OwnEngineSeasonReport[] {
  if (p.debutYear === null) return [];
  const out: OwnEngineSeasonReport[] = [];
  for (let y = p.debutYear; y <= career.year; y++) {
    const fs = p.failures.filter((f) => f.year === y);
    const components: Record<string, number> = {};
    for (const f of fs) components[f.reason] = (components[f.reason] ?? 0) + 1;
    out.push({
      year: y, use: y - p.debutYear + 1, reliability: ownEngineEffectiveRel(career, p, y), penalty: ownEnginePenalty(career, p, y),
      practice: fs.filter((f) => f.session === 'treino').length, race: fs.filter((f) => f.session === 'corrida').length,
      dnfs: fs.filter((f) => f.dnf).length, components,
    });
  }
  return out;
}

/** Progresso total do projeto (0–100). */
export function ownEngineProgress(p: OwnEngineProject): number {
  if (p.stage === 4) return 100;
  return round1(((p.stage - 1) * 100 + p.stageProgress) / MIN_DEV_SEASONS);
}

/**
 * IA: na metade da temporada, equipes clientes ricas, estruturadas e ambiciosas podem iniciar um motor
 * próprio (no máximo um projeto da IA em desenvolvimento por vez). Também ajusta o investimento e
 * escolhe atualizações depois da estreia (priorizando confiabilidade nas primeiras temporadas).
 */
export function aiOwnEngineTick(career: Career) {
  const rng = rngOf(career);
  const n = career.calendar.length;
  for (const p of engineProjects(career)) {
    if (p.abandoned !== undefined || p.teamId === career.playerTeamId) continue;
    const team = career.teams[p.teamId];
    if (!team) continue;
    if (team.balance < 0 && p.funding !== 'minimo') p.funding = 'minimo';
    else if (team.balance > team.budget * 0.25 && p.funding === 'minimo') p.funding = 'padrao';
    if (p.stage === 4 && p.upgrades.length < 2 && team.balance > 20 && rng.chance(0.08)) {
      const early = p.debutYear !== null && career.year - p.debutYear <= 1;
      const area = rng.pick<OwnEngineArea>(early ? ['confiabilidade', 'confiabilidade', 'termica', 'desgaste'] : ['potencia', 'confiabilidade', 'eficiencia', 'consumo', 'termica', 'desgaste']);
      startOwnEngineUpgrade(career, p.teamId, area);
    }
  }
  const busy = engineProjects(career).some((p) => p.abandoned === undefined && p.teamId !== career.playerTeamId && p.stage < 4);
  if (career.round === Math.ceil(n / 2) && !busy && career.year + MIN_DEV_SEASONS <= LAST_YEAR - 1) {
    for (const id of career.teamOrder) {
      const team = career.teams[id];
      if (id === career.playerTeamId || team.works || activeProject(career, id)) continue;
      if (team.budget < 220 || team.prestige < 70 || team.facilities.factory < MIN_FACTORY) continue;
      const pos = career.teamOrder.indexOf(id) + 1;
      const ambition = (team.prestige - 60) / 100 + (pos <= 4 ? 0.05 : 0);
      if (!rng.chance(0.03 + ambition * 0.1)) continue;
      const focus = rng.pick<OwnEngineFocus>(['potencia', 'equilibrio', 'equilibrio', 'confiabilidade', 'eficiencia']);
      if (startOwnEngine(career, id, { focus, funding: team.budget >= 300 ? 'intenso' : 'padrao' }, rng).ok) break;
    }
  }
  commit(career, rng);
}
