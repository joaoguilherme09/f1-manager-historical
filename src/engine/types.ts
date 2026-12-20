// ===== Tipos centrais do F1 Manager — Historical Era 2010–2021 =====

export type PartId =
  | 'frontWing' | 'rearWing' | 'nose' | 'sidepods' | 'floor' | 'diffuser'
  | 'suspension' | 'brakes' | 'engine' | 'gearbox' | 'cooling';

export type AttrId =
  | 'topSpeed' | 'acceleration' | 'downforce' | 'aeroEff'
  | 'cornering' | 'stability' | 'reliability' | 'tyreCare';

/** Compostos secos: nomes Pirelli/Bridgestone (2010–2018) e códigos técnicos C1–C5 (2019–2021). */
export type DryCompound = 'HS' | 'US' | 'SS' | 'S' | 'M' | 'H' | 'SH' | 'C1' | 'C2' | 'C3' | 'C4' | 'C5';
export type Compound = DryCompound | 'I' | 'W';
export type DriveMode = 'push' | 'normal' | 'save';
export type Difficulty = 'facil' | 'realista' | 'dificil';
export type SimMode = 'hibrido' | 'rapido';
export type FacilityId = 'windTunnel' | 'cfd' | 'simulator' | 'factory' | 'marketing';
export type StaffRole = 'td' | 'aero' | 'design' | 'power' | 'engineer' | 'pit' | 'commercial';
/** 'proprio' = motor desenvolvido pela própria equipe (fabricante independente). */
export type EngineSupplier = 'mercedes' | 'ferrari' | 'renault' | 'cosworth' | 'honda' | 'proprio';

// ---------- Dados estáticos ----------
export interface TrackDef {
  id: string;
  name: string;
  country: string;
  flag: string;
  laps: number;
  lengthKm: number;
  baseLap: number; // segundos, referência
  pitLoss: number; // segundos perdidos no pit lane
  power: number; // 0..1 importância de motor/reta
  downforce: number; // 0..1 importância de downforce
  tyreWear: number; // multiplicador
  overtaking: number; // 0..1 facilidade
  rain: number; // chance de chuva
  sc: number; // propensão a Safety Car
  street?: boolean;
  seed: number; // traçado esquemático
}

export interface CalendarEntry {
  track: string;
  gp: string;
  sprint?: boolean;
  sprintLaps?: number;
}

export interface SeasonTeamDef {
  id: string; // linhagem (ex.: enstone = Renault/Lotus/Alpine)
  name: string;
  short: string;
  chassis: string;
  engine: EngineSupplier;
  engineLabel: string;
  works: boolean;
  color: string;
  color2: string;
  chassisRating: number;
  aeroBias: number; // -1 (baixo arrasto) .. 1 (alto downforce)
  reliability: number;
  budget: number; // milhões US$
  prestige: number;
  drivers: [string, string];
  engineOverride?: number; // motor de especificação antiga
}

export interface SeasonDef {
  year: number;
  teams: SeasonTeamDef[];
  calendar: CalendarEntry[];
}

export interface Regulations {
  year: number;
  engineType: 'V8' | 'V6H';
  engineLabel: string;
  drs: boolean;
  kers: boolean;
  ers: boolean;
  halo: boolean;
  wideCars: boolean;
  vsc: boolean;
  fastestLapPoint: boolean;
  budgetCap: number | null;
  tyreSupplier: 'Bridgestone' | 'Pirelli';
  dryCompounds: Compound[];
  compoundNames: Record<Compound, string>;
  /** Cores da temporada (ou do GP, via eventRegs); o que faltar usa as cores padrão. */
  compoundColors?: Partial<Record<Compound, string>>;
  /** Sigla exibida no pneu (ex.: 'S' para o C4 que é o macio do GP). */
  compoundLabels?: Partial<Record<Compound, string>>;
  /** Ajuste de maciez de cada composto em relação ao papel que ocupa no GP (ritmo/desgaste próprios). */
  tyreShift?: Partial<Record<Compound, number>>;
  /** true quando a seleção de pneus do GP vem de dado histórico cadastrado. */
  tyreHistorical?: boolean;
  degMult: number;
  overtakeMult: number;
  dirtyAir: number;
  lapFactor: number;
  fuelKg: number;
  engineAllocation: number;
  engineDevMult: number;
  points: number[];
  doubleLastRace: boolean;
  carryOver: number; // fração do desenvolvimento que passa ao ano seguinte
  notes: string[];
}

export interface DriverDef {
  id: string;
  name: string;
  code: string;
  nat: string; // emoji de bandeira
  born: number;
  peak: number;
  q?: number; r?: number; c?: number; w?: number; t?: number; // modificadores
  avail: [number, number][];
  pay?: number; // patrocínio pessoal (M US$/ano)
  yearAdj?: Record<number, number>;
  /** Piloto criado pelo jogador: evolui de overall até potential. */
  custom?: { startYear: number; overall: number; potential: number };
  /** Piloto do Driver Career (o criado pelo jogador ou um gerado para as categorias de base): avaliações vêm dos atributos. */
  dc?: { ratings: DriverRatings; generated?: boolean };
}

// ---------- Estado dinâmico ----------
export interface DriverRatings {
  overall: number;
  pace: number; // volta lançada
  racecraft: number;
  consistency: number;
  wet: number;
  tyre: number;
}

export interface DriverState {
  id: string;
  teamId: string | null;
  /** Equipe em que é piloto reserva (nunca junto com teamId, que indica titular). */
  reserveOf?: string | null;
  salary: number;
  contractEnd: number;
  nextTeamId?: string | null; // pré-contrato para a próxima temporada
  nextSalary?: number;
  nextContractEnd?: number;
  morale: number;
  form: number;
  career: { starts: number; wins: number; podiums: number; poles: number; points: number; titles: number };
  /** Condições do contrato atual (ausente em saves antigos = sem condições). */
  terms?: ContractTerms;
  /** Condições do pré-contrato ou da renovação para a próxima temporada. */
  nextTerms?: ContractTerms;
  /** Piloto que perde a vaga quando o pré-contrato da IA entra em vigor. */
  nextReplaces?: string | null;
  /** Resultado da última meta contratual avaliada. */
  lastGoal?: { year: number; kind: GoalKind; met: boolean };
}

export type GoalKind = 'top10' | 'points' | 'beatMate' | 'champPos' | 'podiums' | 'wins';

export interface ContractGoal {
  kind: GoalKind;
  target: number;
  /** Bônus pago pela equipe se a meta for cumprida (M US$). */
  bonus: number;
}

/** Prioridade nos boxes: para o piloto 1, para o piloto 2 ou estratégia independente. */
export type PitTerm = 'p1' | 'p2' | 'free';

export interface ContractTerms {
  seat: 1 | 2 | null;
  pit: PitTerm;
  goal: ContractGoal | null;
}

/** Proposta de uma equipe da IA por um piloto do jogador em fim de contrato. */
export interface RivalBid {
  driverId: string;
  teamId: string;
  year: number;
  salary: number;
  years: number;
  terms: ContractTerms;
  replaces: string | null;
}

/** Registro de uma negociação da IA, exibido no mercado. */
export interface MarketEvent {
  year: number;
  round: number;
  teamId: string;
  driverId: string;
  salary: number;
  years: number;
  terms: ContractTerms;
  outcome: 'aceita' | 'recusada' | 'contraproposta' | 'renovação' | 'proposta';
  note: string;
}

/** Origem do contrato de motor: herdado da história, fechado pelo jogador ou pela IA. */
export type EngineContractOrigin = 'historico' | 'jogador' | 'ia' | 'proprio';

/**
 * Contrato de fornecimento de motores. É assinado numa temporada (signedYear) e só passa a valer
 * em startYear (sempre a temporada seguinte ou depois): nunca altera o motor da temporada em curso.
 */
export interface EngineContract {
  id: string;
  teamId: string;
  supplier: EngineSupplier;
  /** Temporada e etapa em que o contrato foi assinado. */
  signedYear: number;
  signedRound: number;
  /** Primeira temporada atendida. */
  startYear: number;
  /** Duração em temporadas (startYear..startYear + years - 1). */
  years: number;
  /** Custo anual (M US$); 0 para a equipe de fábrica. */
  cost: number;
  origin: EngineContractOrigin;
  /** Rescisão negociada: última temporada atendida (menor que startYear = cancelado antes de começar). */
  rescindedAfter?: number;
}

// ---------- Motor próprio ----------
/** Prioridade da pesquisa durante o desenvolvimento do motor próprio. */
export type OwnEngineFocus = 'potencia' | 'equilibrio' | 'confiabilidade' | 'eficiencia';
/** Nível de investimento por temporada (afeta custo, ritmo e qualidade, nunca o prazo mínimo). */
export type OwnEngineFunding = 'minimo' | 'padrao' | 'intenso';
/** Áreas de atualização do motor após a estreia. */
export type OwnEngineArea = 'potencia' | 'confiabilidade' | 'eficiencia' | 'consumo' | 'termica' | 'desgaste';
/** Categorias de custo do projeto. */
export type OwnEngineCost = 'pesquisa' | 'desenvolvimento' | 'fabricacao' | 'testes' | 'engenheiros' | 'manutencao' | 'correcoes' | 'atualizacoes';

export interface OwnEngineLog {
  year: number;
  round: number;
  kind: 'marco' | 'teste' | 'problema' | 'solucao' | 'falha' | 'atualizacao';
  text: string;
}

export interface OwnEngineFailure {
  year: number;
  round: number;
  driverId: string;
  session: 'treino' | 'corrida';
  /** Componente afetado / causa. */
  reason: string;
  /** true quando terminou em abandono. */
  dnf: boolean;
}

export interface OwnEngineUpgrade {
  area: OwnEngineArea;
  remaining: number; // GPs até ficar pronta
  total: number;
  cost: number;
  gain: number;
}
/**
 * Projeto de motor próprio. Três etapas, uma por temporada completa (pesquisa, construção,
 * homologação): a estreia é no mínimo startYear + 3 e o prazo nunca é encurtado.
 */
export interface OwnEngineProject {
  id: string;
  teamId: string;
  name: string;
  startYear: number;
  startRound: number;
  /** 1 pesquisa e concepção · 2 construção e engenharia · 3 testes e homologação · 4 concluído. */
  stage: 1 | 2 | 3 | 4;
  /** Progresso (0–100) da etapa atual. */
  stageProgress: number;
  /** Estreia prevista (muda se uma etapa atrasar). */
  plannedDebut: number;
  /** Temporada de estreia, definida na homologação. */
  debutYear: number | null;
  /** Tipo de motor exigido pelo regulamento da estreia prevista. */
  engineType: 'V8' | 'V6H';
  focus: OwnEngineFocus;
  funding: OwnEngineFunding;
  /** Pesquisa acumulada (0–100) em cada frente: são independentes entre si. */
  research: { power: number; reliability: number; efficiency: number };
  /** Atributos do motor (estimados durante o projeto, reais após a homologação). */
  power: number;
  /** Confiabilidade madura (sem a penalidade das primeiras temporadas). */
  reliability: number;
  efficiency: number;
  thermal: number;
  wear: number;
  /** Experiência acumulada (0–100): corridas, testes e falhas analisadas. */
  experience: number;
  invested: number;
  costs: Partial<Record<OwnEngineCost, number>>;
  seasonCosts: Record<number, number>;
  /** Problemas identificados ainda sem solução. */
  issues: string[];
  log: OwnEngineLog[];
  failures: OwnEngineFailure[];
  upgrades: OwnEngineUpgrade[];
  /** Atualizações concluídas por área. */
  done: Partial<Record<OwnEngineArea, number>>;
  /** Temporada em que o projeto foi abandonado. */
  abandoned?: number;
}

// ---------- Grid dinâmico: novas equipes ----------
/** Perfil de quem quer entrar na F1 (a entrada de marcas reais é sempre um acontecimento fictício da simulação). */
export type EntrantKind = 'fabricante' | 'motores' | 'tecnologia' | 'investidores' | 'categoria' | 'projeto';
/** Caminho de entrada: compra de equipe em crise, vaga deixada por equipe que saiu ou expansão do grid. */
export type EntryPath = 'compra' | 'vaga' | 'expansao';
export type BidStage = 'interesse' | 'candidatura' | 'aprovada' | 'rejeitada' | 'adiada' | 'retirada' | 'estreou';

/** Candidatura de uma empresa a uma vaga no campeonato. */
export interface TeamBid {
  id: string;
  /** Perfil do catálogo de candidatos (src/data/entrants.ts). */
  profile: string;
  company: string;
  /** Nome que a equipe usará no grid. */
  teamName: string;
  short: string;
  kind: EntrantKind;
  nat: string;
  owners: string;
  path: EntryPath;
  /** Equipe em crise que seria comprada (caminho 'compra'). */
  targetTeamId?: string | null;
  year: number;
  round: number;
  stage: BidStage;
  /** Avaliações 0–100 usadas pela organização. */
  finance: number;
  experience: number;
  facilities: number;
  commercial: number;
  /** Orçamento anual previsto (M US$). */
  funds: number;
  /** Fornecedor de motores pretendido (fabricante de motores usa o próprio, se houver). */
  engine: EngineSupplier;
  /** Nota final da organização. */
  score?: number;
  debutYear: number;
  /** Equipe criada a partir da candidatura. */
  teamId?: string;
  reason?: string;
  color: string;
  color2: string;
}

/** Equipe criada durante a carreira (não existe nos grids históricos). */
export interface EntrantTeam {
  id: string;
  bidId: string;
  name: string;
  short: string;
  chassisBase: string;
  nat: string;
  owners: string;
  kind: EntrantKind;
  path: EntryPath;
  /** Linhagem comprada, quando a equipe nasceu de uma aquisição. */
  predecessor?: string | null;
  debut: number;
  /** Última temporada disputada (quando a equipe deixou o campeonato). */
  exit?: number;
  color: string;
  color2: string;
  budget: number;
  prestige: number;
  /** Nota de chassi da temporada (evolui com o investimento). */
  chassisRating: number;
  aeroBias: number;
  reliability: number;
  engine: EngineSupplier;
  /** Equipe de fábrica (usa o motor da própria marca, sem custo). */
  works: boolean;
  /** Marca que pretende desenvolver motor próprio depois da estreia. */
  ownEngine: boolean;
  /** Identidade visual e carro já apresentados. */
  revealed?: boolean;
  director: string;
  goal: string;
  /** Pilotos anunciados para a estreia. */
  drivers: string[];
}

export interface TeamRecordEvent {
  year: number;
  round: number;
  kind: 'estreia' | 'nome' | 'compra' | 'venda' | 'saida' | 'crise' | 'motor' | 'instalacoes' | 'titulo';
  text: string;
}

/** Registro histórico de cada equipe que passou pelo campeonato nesta carreira. */
export interface TeamRecord {
  id: string;
  /** Nome original e mudanças de nome (ano em que passou a valer). */
  names: { year: number; name: string }[];
  owners: { year: number; owner: string }[];
  nat: string;
  debut: number;
  exit?: number;
  seasons: number[];
  titles: number;
  driverTitles: number;
  wins: number;
  podiums: number;
  poles: number;
  points: number;
  /** Equipe de origem (compra) e sucessora (vendida). */
  predecessor?: string | null;
  successor?: string | null;
  entrant?: boolean;
  events: TeamRecordEvent[];
}

/** Limites do campeonato configurados para a carreira. */
export interface GridRules {
  /** Máximo de equipes aceitas pela organização (cada uma com dois carros). */
  maxTeams: number;
  /** Abaixo disso a organização procura ativamente novas equipes. */
  minTeams: number;
  /** Largadores por circuito: 'circuito' usa a capacidade de cada pista; número fixa um limite geral. */
  capacity: 'circuito' | number;
  /** Desliga a chegada de novas equipes (o grid segue apenas a história). */
  frozen?: boolean;
}

export interface GridState {
  rules: GridRules;
  bids: TeamBid[];
  entrants: EntrantTeam[];
  /** Linhagens históricas que deixaram o campeonato nesta carreira: última temporada disputada. */
  exits: Record<string, number>;
  /** Temporadas seguidas em crise financeira por equipe. */
  crisis: Record<string, number>;
  /** Equipes à venda (id → temporada em que foram colocadas à venda). */
  forSale: Record<string, number>;
  registry: Record<string, TeamRecord>;
  /** Temporadas já registradas no histórico das equipes. */
  recorded: number[];
}

// ---------- Paddock e imprensa ----------
/** Portais fictícios (inspirados nos veículos reais, com nome e identidade próprios). */
export type PortalId = 'ge' | 'espneu' | 'sai' | 'fofo' | 'bob' | 'susto' | 'treta' | 'umbral' | 'fofoqueiro';
/** Classificação da publicação: um rumor nunca é apresentado como fato. */
export type ArticleKind = 'comunicado' | 'noticia' | 'reportagem' | 'analise' | 'rumor' | 'opiniao' | 'exclusiva';
export type PaddockCategory =
  | 'geral' | 'mercado' | 'contratos' | 'bastidores' | 'equipes' | 'motores' | 'tecnica' | 'financas' | 'corridas'
  | 'rivalidades' | 'entrevistas' | 'administracao' | 'regulamento' | 'aposentadorias' | 'talentos' | 'pretemporada' | 'paddock';

export interface Article {
  id: string;
  portal: PortalId;
  kind: ArticleKind;
  category: PaddockCategory;
  headline: string;
  sub?: string;
  body: string;
  year: number;
  /** Etapa do calendário a que a publicação se refere (0 = pré-temporada). */
  round: number;
  /** Data e horário fictícios da publicação (AAAA-MM-DDTHH:MM). */
  date: string;
  drivers: string[];
  teams: string[];
  importance: 1 | 2 | 3 | 4 | 5;
  /** Acontecimento de origem: várias coberturas do mesmo fato compartilham o id. */
  event: string;
  /** Rumor ao qual a publicação se refere. */
  rumor?: string;
  /** Ilustração (pista do GP, carro da equipe ou ícone da categoria). */
  image?: { kind: 'track' | 'car' | 'icon'; ref: string };
}

export type RumorTopic =
  | 'transferencia' | 'renovacao' | 'demissao' | 'fabricante' | 'nova-equipe' | 'motor' | 'insatisfacao'
  | 'financas' | 'disputa' | 'aposentadoria' | 'regulamento' | 'tecnologia' | 'investidores';
export type RumorStatus = 'ativo' | 'confirmado' | 'desmentido' | 'abandonado' | 'adiado' | 'segredo';
/** 1 especulação · 2 bastidores · 3 fonte próxima · 4 negociação em andamento · 5 praticamente confirmado · 6 anúncio oficial. */
export type RumorLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface Rumor {
  id: string;
  topic: RumorTopic;
  level: RumorLevel;
  status: RumorStatus;
  text: string;
  drivers: string[];
  teams: string[];
  portal: PortalId;
  year: number;
  round: number;
  /** Fato da simulação que decide o rumor (um rumor por fato). */
  key: string;
  /** Temporada em que o rumor se resolve, no máximo. */
  deadline: number;
  resolvedYear?: number;
  resolvedRound?: number;
  outcome?: string;
}

export type PressRole = 'chefe' | 'piloto';
export type PressMoment =
  | 'pre-corrida' | 'pos-corrida' | 'vitoria' | 'podio' | 'resultado-ruim' | 'crise' | 'contratacao'
  | 'negociacao' | 'fim-temporada' | 'pretemporada';
export type AnswerTone =
  | 'confianca' | 'autocritica' | 'critica-piloto' | 'evasiva' | 'circunstancias' | 'defender-piloto' | 'provocar-rival'
  | 'elogiar-rival' | 'prometer' | 'humildade' | 'ambicao' | 'insatisfacao' | 'elogiar-equipe' | 'lealdade';

export interface PressOption { tone: AnswerTone; text: string }
export interface PressQuestion {
  id: string;
  portal: PortalId;
  journalist: string;
  topic: 'desempenho' | 'expectativa' | 'pilotos' | 'estrategia' | 'mecanica' | 'rivalidade' | 'contrato' | 'financas' | 'desenvolvimento' | 'objetivo' | 'companheiro';
  text: string;
  options: PressOption[];
  /** Piloto ou equipe que a resposta pode afetar. */
  driver?: string;
  rival?: string;
}

/** Coletiva pendente do jogador (responder é opcional, mas recusar tem custo). */
export interface PressConference {
  id: string;
  year: number;
  round: number;
  moment: PressMoment;
  role: PressRole;
  /** Quem fala: o chefe (jogador) ou o piloto do jogador. */
  subject: string;
  teamId: string;
  context: string;
  questions: PressQuestion[];
  answers: (number | null)[];
  /** Consequências aplicadas em cada resposta (exibidas ao jogador). */
  effects?: string[][];
}

export interface InterviewRecord {
  id: string;
  year: number;
  round: number;
  moment: PressMoment;
  role: PressRole;
  subject: string;
  teamId: string;
  /** Entrevista dada por uma equipe da IA. */
  ai?: boolean;
  qa: { portal: PortalId; q: string; a: string; tone: AnswerTone; effects: string[]; driver?: string; rival?: string }[];
}

/** Indicadores do jogador (0–100). */
export interface PressMeters {
  /** Pressão da imprensa. */
  pressure: number;
  /** Expectativa da torcida. */
  fans: number;
  /** Satisfação dos proprietários com a imagem da equipe. */
  owners: number;
  /** Confiança dos funcionários. */
  staff: number;
  /** Interesse dos patrocinadores. */
  sponsors: number;
}

export interface PressPromise {
  id: string;
  year: number;
  round: number;
  teamId: string;
  kind: 'melhorar' | 'pontos' | 'vitoria';
  /** Referência no momento da promessa (posição no campeonato ou pontos). */
  baseline: number;
  /** Etapa (índice) em que a promessa é cobrada. */
  dueRound: number;
  settled?: boolean;
}

export type RivalryKind = 'companheiros' | 'pilotos' | 'chefes' | 'equipes' | 'fabricantes';
export interface Rivalry {
  id: string;
  kind: RivalryKind;
  a: string;
  b: string;
  /** 0–100: abaixo de 15 a rivalidade esfria e deixa de ser ativa. */
  intensity: number;
  since: number;
  cause: string;
  events: { year: number; round: number; text: string }[];
  lastYear: number;
  lastRound: number;
  active: boolean;
}

export interface PaddockDecision {
  id: string;
  year: number;
  round: number;
  kind: 'grid' | 'regulamento' | 'calendario' | 'pontuacao' | 'motores' | 'procedimento' | 'equipes';
  title: string;
  text: string;
  status: 'discussao' | 'aprovada' | 'rejeitada';
  /** Temporada em que a decisão passa a valer. */
  effectYear?: number;
  /** Decisão histórica (registro da época, nunca altera as regras). */
  historical: boolean;
  votes?: { yes: number; no: number };
  /** Voto da equipe do jogador (decisões em discussão aceitam voto até a etapa de votação). */
  playerVote?: 'sim' | 'nao' | null;
  /** Etapa (índice) em que a votação acontece. */
  voteRound?: number;
}

/** Fotografia do estado da simulação usada para detectar acontecimentos entre um GP e outro. */
export interface PaddockSnapshot {
  year: number;
  /** Soma das peças aerodinâmicas e motor por equipe. */
  parts: Record<string, Record<string, number>>;
  engineContracts: string[];
  bids: Record<string, BidStage>;
  forSale: string[];
  /** Equipe atual e pré-contrato de cada piloto (titular ou reserva). */
  seats: Record<string, string>;
  next: Record<string, string>;
  contractEnd: Record<string, number>;
  feed: string[];
  balance: Record<string, number>;
  leader?: string;
}

export interface PaddockState {
  version: 1;
  /** Estado do gerador próprio (não interfere na aleatoriedade da simulação). */
  rng: number;
  seq: number;
  /** Feed recente (mais novas primeiro). */
  articles: Article[];
  /** Publicações importantes preservadas entre temporadas. */
  archive: Article[];
  rumors: Rumor[];
  conference: PressConference | null;
  interviews: InterviewRecord[];
  /** Reputação pública: 'chefe', 'd:<piloto>', 't:<equipe>', 'e:<fabricante>' (50 = neutra). */
  reputation: Record<string, number>;
  /** Relação da equipe do jogador com rivais e fabricantes (-30 a +30). */
  relations: Record<string, number>;
  meters: PressMeters;
  promises: PressPromise[];
  rivalries: Rivalry[];
  decisions: PaddockDecision[];
  snap: PaddockSnapshot | null;
  /** Portal acompanhado pelo jogador. */
  followed?: PortalId | null;
}

export interface StaffMember {
  id: string;
  name: string;
  nat: string;
  role: StaffRole;
  rating: number;
  salary: number;
  contractEnd: number;
  teamId: string | null;
  age: number;
}

export interface DevProject {
  id: string;
  part: PartId;
  intensity: 'normal' | 'push';
  remaining: number;
  total: number;
  cost: number;
  expected: number;
}

export interface TeamState {
  id: string;
  name: string;
  short: string;
  chassis: string;
  engine: EngineSupplier;
  engineLabel: string;
  works: boolean;
  color: string;
  color2: string;
  parts: Record<PartId, number>;
  aeroBias: number;
  reliabilityBase: number;
  balance: number;
  budget: number;
  prestige: number;
  facilities: Record<FacilityId, number>;
  facUpgrade: { fac: FacilityId; remaining: number } | null;
  projects: DevProject[];
  devGain: number;
  seasonSpend: number; // gasto sob o teto orçamentário
  engineUses: Record<string, number>;
  enginePenaltyPending: Record<string, number>;
  ledger: { round: number; income: number; expense: number; balance: number }[];
  lastConstructorPos: number;
  /** Confiabilidade efetiva do motor próprio na temporada (substitui a do fabricante). */
  engineRel?: number;
}

export interface RaceEntryResult {
  d: string;
  t: string;
  pos: number | null; // null = não classificado
  grid: number;
  /** DNQ = não se classificou para a largada (grid acima da capacidade do circuito). */
  status: 'FIN' | 'DNF' | 'DSQ' | 'DNQ';
  reason?: string;
  laps: number;
  gap: string;
  pts: number;
  fl?: boolean;
  pen?: number;
  stops: number;
  time?: number;
}

export interface EventResult {
  round: number;
  track: string;
  gp: string;
  pole: string;
  quali: string[];
  race: RaceEntryResult[];
  sprint?: RaceEntryResult[];
  fastestLap?: { d: string; time: number };
  weather: string;
  sc: number;
  vsc: number;
}

export interface NewsItem {
  id: string;
  year: number;
  round: number;
  type: 'info' | 'good' | 'bad' | 'race' | 'market' | 'board' | 'engine' | 'paddock';
  text: string;
}

export interface SeasonSummary {
  year: number;
  teamId: string;
  teamName: string;
  playerPos: number;
  playerPoints: number;
  champion: { d: string; pts: number; team: string };
  constructorChampion: { t: string; name: string; pts: number };
  drivers: { d: string; t: string; pts: number; wins: number }[];
  constructors: { t: string; name: string; pts: number }[];
  winners: { gp: string; d: string; t: string }[];
  playerWins: number;
  playerPodiums: number;
  objective: number;
  /** Fornecedor de motor de cada equipe nesta temporada (registro histórico imutável). */
  engines?: Record<string, EngineSupplier>;
}

export interface PracticeState {
  programs: Record<string, 'setup' | 'longrun' | 'quali'>;
  done: boolean;
  setup: Record<string, number>;
  tyreKnow: Record<string, number>;
  qualiPrep: Record<string, number>;
  times: { d: string; time: number }[];
}

export interface QualiState {
  session: 0 | 1 | 2 | 3; // 0 = não iniciado, 3 = concluído
  q2Tyre: Compound;
  risk: 'safe' | 'normal' | 'attack';
  results: { d: string; q1?: number; q2?: number; q3?: number; tyre: Compound; elim?: 1 | 2 }[];
  grid: string[];
  /** Pilotos que ficaram fora da largada (mais carros que a capacidade do circuito). */
  dnq?: string[];
}

export interface WeekendState {
  round: number;
  stage: 'practice' | 'quali' | 'sprint' | 'race' | 'done';
  forecast: { session: string; rainChance: number }[];
  weatherSeed: number;
  practice: PracticeState;
  quali: QualiState;
  sprintResult?: RaceEntryResult[];
  raceGrid?: string[];
  race?: RaceState | null;
  raceKind?: 'sprint' | 'race';
}

// ---------- Corrida ----------
export interface CarRun {
  d: string;
  t: string;
  grid: number;
  cum: number; // tempo acumulado
  lap: number; // voltas completas
  lastLap: number;
  bestLap: number;
  tyre: Compound;
  tyreAge: number;
  usedCompounds: Compound[];
  fuel: number;
  mode: DriveMode;
  stops: number;
  status: 'run' | 'dnf' | 'dsq';
  reason?: string;
  penalty: number;
  damage: number; // segundos por volta
  pitRequest: Compound | null;
  plan: number[]; // voltas alvo de parada
  planTyres: Compound[];
  auto: boolean;
  pace: number; // fator de ritmo pré-calculado (s)
  inPitThisLap: boolean;
  retiredLap?: number;
  posHistory: number[];
  k: { rel: number; cons: number; wet: number; tyre: number; rc: number; pit: number; player: boolean; eng?: number };
  warned?: string[];
}

export interface RaceEvent {
  lap: number;
  type: 'info' | 'sc' | 'vsc' | 'red' | 'crash' | 'dnf' | 'pit' | 'overtake' | 'penalty' | 'weather' | 'flag' | 'fl' | 'radio';
  text: string;
  player?: boolean;
}

/** Ordens de equipe do jogador durante a corrida (todas opcionais). */
export interface TeamOrders {
  /** 'hold': os dois pilotos mantêm as posições e não atacam um ao outro. */
  fight: 'free' | 'hold';
  /** Piloto que deve abrir passagem para o companheiro (logo atrás dele). */
  swap: { yield: string; lapsLeft: number; refusals: number } | null;
  /** Piloto com prioridade nas paradas: o outro não para na mesma volta. */
  pitPriority: string | null;
  /** Piloto que segura os rivais para proteger o companheiro à frente. */
  defend: { helper: string; lapsLeft: number } | null;
  /** Piloto que já desobedeceu a ordem de manter posição nesta corrida. */
  rebel?: string | null;
  /** A prioridade de box veio do contrato (e não de uma ordem dada na corrida). */
  byContract?: boolean;
}

export interface RaceState {
  kind: 'sprint' | 'race';
  track: string;
  totalLaps: number;
  lap: number;
  cars: CarRun[];
  order: string[];
  rng: number;
  sc: { type: 'SC' | 'VSC'; lapsLeft: number } | null;
  scCount: number;
  vscCount: number;
  /** Bandeira vermelha em vigor: corrida parada até o início da próxima volta (troca de pneus livre). */
  red?: { reason: 'rain' | 'crash' } | null;
  redCount?: number;
  wetness: number;
  rain: number;
  rainTrend: number;
  events: RaceEvent[];
  finished: boolean;
  pausedFor: string | null;
  fastest: { d: string; time: number } | null;
  baseLap: number;
  leaderLapTime: number;
  pitLoss: number;
  rainPlan: { start: number; end: number; peak: number } | null;
  /** Ordens de equipe do jogador (ausente em corridas antigas). */
  orders?: TeamOrders;
  /** Última volta em que o rádio comentou a disputa entre companheiros. */
  radioLap?: number;
}

export interface TransferTalk {
  driverId: string;
  teamId: string; // equipe dona do contrato
  year: number;
  when: 'now' | 'next';
  patience: number; // rodadas restantes antes de a equipe encerrar a conversa
  ask: number; // pedida atual da equipe (M US$)
  agreed?: number; // valor acordado
  agreedRound?: number; // acordo vale até o próximo GP
  closed?: boolean;
  log: { by: 'you' | 'team'; fee: number; text: string }[];
}

/** Identificação do save: principal ou carreira alternativa (universo paralelo). */
export interface SaveInfo {
  kind: 'main' | 'alt';
  /** id e nome da carreira de origem, quando duplicada. */
  parentId?: string;
  parentName?: string;
  /** Mantém as escalações personalizadas na virada de temporada. */
  keepLineups?: boolean;
  /** Número de alterações de escalação feitas neste save. */
  edits?: number;
}

export interface Career {
  version: number;
  /** Ausente em saves antigos: tratado como save principal. */
  save?: SaveInfo;
  id: string;
  slot: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  difficulty: Difficulty;
  simMode: SimMode;
  autoPause: boolean;
  playerTeamId: string;
  startYear: number;
  year: number;
  rng: number;
  teams: Record<string, TeamState>;
  teamOrder: string[];
  drivers: Record<string, DriverState>;
  /** Pilotos criados pelo jogador nesta carreira. */
  customDrivers?: DriverDef[];
  staff: Record<string, StaffMember>;
  calendar: CalendarEntry[];
  round: number; // índice do próximo evento
  results: EventResult[];
  weekend: WeekendState | null;
  history: SeasonSummary[];
  news: NewsItem[];
  phase: 'season' | 'seasonEnd' | 'jobMarket' | 'finished';
  board: { objective: number; satisfaction: number; warnings: number };
  jobOffers?: string[];
  pendingMessage?: string | null;
  /** Negociações de transferência em andamento com outras equipes (por piloto). */
  talks?: Record<string, TransferTalk>;
  /** Propostas de equipes da IA pelos pilotos do jogador. */
  rivalBids?: RivalBid[];
  /** Últimas negociações da IA (mais recentes primeiro). */
  marketFeed?: MarketEvent[];
  /** Controle de movimentações da IA na temporada. */
  market?: { year: number; moves: number; bids: number; renewals: number; teams: string[] };
  /** Contratos de motores (vigentes, futuros e encerrados). Ausente em saves antigos. */
  engineContracts?: EngineContract[];
  /** Projetos de motor próprio (jogador e IA). Ausente em saves antigos. */
  engineProjects?: OwnEngineProject[];
  /** Grid dinâmico: candidaturas, novas equipes, saídas e histórico. Ausente em saves antigos. */
  grid?: GridState;
  /** Paddock e imprensa: notícias, rumores, entrevistas, reputação e rivalidades. Ausente em saves antigos. */
  paddock?: PaddockState;
  stats: { races: number; wins: number; podiums: number; poles: number; titles: number; cTitles: number };
  /** Universo do Driver Career: ninguém administra a equipe playerTeamId (todas seguem a IA). Ausente no Team Management. */
  universe?: { mode: 'driver'; driverId: string };
}
