// ===== Tipos do Driver Career (Modo Carreira de Piloto) =====
// O jogador controla só um piloto. O campeonato de base (F2) reaproveita a estrutura `Career`
// do motor (equipes, pilotos, calendário, resultados) e a F1 é o mesmo universo do Team Management.
import type { Career, Difficulty, RaceEntryResult, WeekendState } from '../types';

/** Categorias da escada. 'F3' fica reservada para a fase futura de expansão das categorias. */
export type CategoryId = 'F3' | 'F2' | 'F1';

export type DCAttrId = 'quali' | 'race' | 'consistency' | 'tyres' | 'experience';
export type DCAttrs = Record<DCAttrId, number>;

/** Desenhos de capacete disponíveis na criação do piloto. */
export type DCHelmetDesign =
  | 'liso' | 'faixa' | 'listras' | 'estrela' | 'dividido' | 'diagonal' | 'chevron' | 'coroa'
  | 'chamas' | 'xadrez' | 'raio' | 'degrade' | 'bolinhas' | 'alvo' | 'filetes' | 'arco';

/** Aparência básica: cor principal, cor secundária e desenho do capacete. */
export interface DCLook {
  helmet: string;
  helmet2: string;
  design: DCHelmetDesign;
}

export interface DCPlayer {
  id: string;
  first: string;
  last: string;
  nat: string;
  born: number;
  /** Idade ao criar a carreira. */
  startAge: number;
  number: number;
  look: DCLook;
  attrs: DCAttrs;
  /** Atributos no início da temporada (base do resumo e do limite de evolução por temporada). */
  seasonStart: DCAttrs;
}

export interface DCStatLine {
  races: number;
  wins: number;
  podiums: number;
  poles: number;
  fastestLaps: number;
  points: number;
  dnfs: number;
  bestFinish: number | null;
  bestChampPos: number | null;
  seasons: number;
}

export interface DCContract {
  category: CategoryId;
  teamId: string;
  teamName: string;
  startYear: number;
  /** Última temporada coberta. */
  endYear: number;
  /** M US$ por temporada. */
  salary: number;
  role: 'titular';
}

export type DCOfferKind = 'renovacao' | 'equipe-f2' | 'f1' | 'vaga-f2';

/** Oportunidade de carreira apresentada no fim da temporada. */
export interface DCOffer {
  id: string;
  kind: DCOfferKind;
  category: CategoryId;
  teamId: string;
  teamName: string;
  color: string;
  /** Vaga oferecida (ex.: "titular no lugar de X"). */
  seat: string;
  /** Situação esportiva da equipe. */
  status: string;
  salary: number;
  years: number;
  startYear: number;
  /** Piloto que perde a vaga (F1). */
  replaces?: string | null;
  note: string;
}

/** Resultado do jogador numa sessão. */
export interface DCSessionLine {
  label: string;
  kind: 'quali' | 'race' | 'sprint';
  pos: number | null;
  grid: number | null;
  status: RaceEntryResult['status'] | 'Q';
  pts: number;
  fl?: boolean;
  field: number;
}

export interface DCRoundRecord {
  year: number;
  category: CategoryId;
  round: number;
  gp: string;
  track: string;
  teamId: string;
  qualiPos: number | null;
  pole: boolean;
  sessions: DCSessionLine[];
  points: number;
  champPos: number;
}

export interface DCTeammateDuel {
  name: string;
  points: number;
  champPos: number;
  /** [jogador, companheiro] */
  quali: [number, number];
  race: [number, number];
}

export interface DCSeasonRecord {
  year: number;
  category: CategoryId;
  series: string;
  teamId: string;
  teamName: string;
  color: string;
  champPos: number;
  field: number;
  points: number;
  wins: number;
  podiums: number;
  poles: number;
  fastestLaps: number;
  dnfs: number;
  races: number;
  bestFinish: number | null;
  attrsStart: DCAttrs;
  attrsEnd: DCAttrs;
  teammate: DCTeammateDuel | null;
  champion: { name: string; team: string; pts: number };
  teamChampion: { name: string; pts: number };
  /** Classificação final (nomes gravados: o save não depende de pilotos gerados antigos). */
  table: { name: string; team: string; pts: number; me?: boolean }[];
}

export interface DCEvolutionEntry {
  year: number;
  round: number;
  category: CategoryId;
  reason: string;
  deltas: Partial<DCAttrs>;
}

export interface DCNews {
  year: number;
  round: number;
  kind: 'info' | 'good' | 'bad' | 'race' | 'contract';
  text: string;
}

/** Corrida já disputada no fim de semana da categoria de base. */
export interface DCRaceRun {
  key: string;
  label: string;
  kind: 'race' | 'sprint';
  results: RaceEntryResult[];
  fastest: { d: string; time: number } | null;
  sc: number;
  vsc: number;
  wet: number;
}

/** Fim de semana da categoria de base: treino → classificação → corridas do formato da temporada. */
export interface DCFeederWeekend {
  round: number;
  base: WeekendState;
  qualiDone: boolean;
  quali: { d: string; time: number; tyre: string }[];
  grid: string[];
  races: DCRaceRun[];
}

export type DCPhase = 'setup' | 'season' | 'seasonEnd' | 'finished';

export interface DriverCareer {
  version: number;
  mode: 'driver';
  id: string;
  slot: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  difficulty: Difficulty;
  startYear: number;
  year: number;
  category: CategoryId;
  phase: DCPhase;
  player: DCPlayer;
  contract: DCContract | null;
  /** Campeonato de base da temporada (null quando o piloto está na F1). */
  series: Career | null;
  /** Temporada seguinte da categoria, montada no fim da temporada (define as vagas das propostas). */
  nextSeries?: Career | null;
  /** Universo compartilhado da F1 (mesmo motor e mesmos dados do Team Management). */
  world: Career;
  weekend: DCFeederWeekend | null;
  /** Etapas da temporada atual. */
  rounds: DCRoundRecord[];
  seasons: DCSeasonRecord[];
  stats: { total: DCStatLine; byCategory: Partial<Record<CategoryId, DCStatLine>> };
  evolution: DCEvolutionEntry[];
  offers: DCOffer[];
  news: DCNews[];
  rng: number;
  /** Espaço para as fases futuras (treinos, mercado, paddock, F3, legado) gravarem dados sem mudar a estrutura. */
  ext?: Record<string, unknown>;
}
