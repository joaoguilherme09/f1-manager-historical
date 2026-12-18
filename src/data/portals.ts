// Portais de notícias fictícios do paddock. Cada um é inspirado em um veículo real de cobertura
// de automobilismo (proposta editorial e tipo de conteúdo), mas com nome, logotipo e identidade
// próprios, sempre com um trocadilho que denuncia a inspiração. Nenhuma marca real é usada.
import type { ArticleKind, PaddockCategory, PortalId } from '../engine/types';

export interface PortalDef {
  id: PortalId;
  name: string;
  /** Veículo real que serviu de referência editorial (exibido como curiosidade). */
  inspiredBy: string;
  specialty: string;
  slogan: string;
  /** Identidade visual: cores do logotipo, forma do selo e estilo da tipografia. */
  logo: { bg: string; fg: string; accent: string; glyph: string; font: 'serif' | 'sans' | 'mono' | 'italic' | 'round' | 'block' };
  /** 0–100: quanto a redação checa as informações antes de publicar. */
  credibility: number;
  /** 0–100: gosto por manchetes exageradas. */
  sensationalism: number;
  /** 0–100: quanto humor entra no texto. */
  humor: number;
  categories: PaddockCategory[];
  /** Tipos de publicação que o portal costuma fazer. */
  kinds: ArticleKind[];
  /** Jornalistas que fazem perguntas nas coletivas. */
  journalists: string[];
}

export const PORTALS: Record<PortalId, PortalDef> = {
  ge: {
    id: 'ge', name: 'Gé Racing', inspiredBy: 'ge.globo', specialty: 'Notícias gerais e cobertura esportiva completa',
    slogan: 'Tudo o que acontece na pista. E um pouco do que não acontece.',
    logo: { bg: '#0b8a3e', fg: '#ffffff', accent: '#ffd400', glyph: 'gé', font: 'round' },
    credibility: 78, sensationalism: 55, humor: 45,
    categories: ['geral', 'corridas', 'mercado', 'equipes', 'pretemporada', 'talentos', 'entrevistas'],
    kinds: ['noticia', 'reportagem', 'analise'], journalists: ['Renata Brisa', 'Tiago Quebra-Molas', 'Lu Calandra'],
  },
  espneu: {
    id: 'espneu', name: 'ESPNEUMÁTICO', inspiredBy: 'ESPN', specialty: 'Análises de desempenho, estratégia e pneus',
    slogan: 'A borracha nunca mente.',
    logo: { bg: '#121212', fg: '#ff2a2a', accent: '#ffffff', glyph: '◎', font: 'block' },
    credibility: 74, sensationalism: 40, humor: 50,
    categories: ['corridas', 'tecnica', 'pretemporada', 'geral'],
    kinds: ['analise', 'noticia', 'opiniao'], journalists: ['Duda Composto', 'Caio Graining', 'Bia Delta'],
  },
  sai: {
    id: 'sai', name: 'Sai Sports F1', inspiredBy: 'Sky Sports F1', specialty: 'Entrevistas, declarações e bastidores',
    slogan: 'Sai da frente que a câmera está ligada.',
    logo: { bg: '#0a1f6b', fg: '#ffffff', accent: '#e10600', glyph: 'S', font: 'italic' },
    credibility: 76, sensationalism: 50, humor: 40,
    categories: ['entrevistas', 'bastidores', 'corridas', 'equipes'],
    kinds: ['noticia', 'reportagem', 'exclusiva'], journalists: ['Martin Microfone', 'Ted Paddock', 'Natalie Pitwall'],
  },
  fofo: {
    id: 'fofo', name: 'MotorFofo.com', inspiredBy: 'Motorsport.com', specialty: 'Mercado, contratos e mudanças de equipe',
    slogan: 'Contratos assinados com carinho.',
    logo: { bg: '#ff6a00', fg: '#ffffff', accent: '#2b2b2b', glyph: 'm♥', font: 'sans' },
    credibility: 72, sensationalism: 45, humor: 40,
    categories: ['mercado', 'contratos', 'equipes', 'motores', 'talentos', 'aposentadorias'],
    kinds: ['noticia', 'exclusiva', 'rumor'], journalists: ['Felipe Cláusula', 'Andréa Rescisão', 'Jonas Luvas'],
  },
  bob: {
    id: 'bob', name: 'B.O.B. News', inspiredBy: 'BBC Sport', specialty: 'Cobertura geral e repercussão internacional',
    slogan: 'Notícia séria, chá quente.',
    logo: { bg: '#1c1c1c', fg: '#ffffff', accent: '#ffffff', glyph: 'BOB', font: 'block' },
    credibility: 88, sensationalism: 20, humor: 25,
    categories: ['geral', 'corridas', 'administracao', 'regulamento', 'financas', 'equipes'],
    kinds: ['noticia', 'reportagem', 'analise'], journalists: ['Andrew Biscuit', 'Clara Fogg', 'Nigel Umbrella'],
  },
  susto: {
    id: 'susto', name: 'AutoSusto', inspiredBy: 'Autosport', specialty: 'Análise técnica, quebras, acidentes e surpresas',
    slogan: 'Se fumaçou, a gente explica.',
    logo: { bg: '#b00020', fg: '#ffffff', accent: '#ffd60a', glyph: '⚠', font: 'serif' },
    credibility: 80, sensationalism: 55, humor: 55,
    categories: ['tecnica', 'motores', 'corridas', 'pretemporada'],
    kinds: ['analise', 'reportagem', 'noticia'], journalists: ['Gary Junta', 'Edu Virabrequim', 'Mila Torque'],
  },
  treta: {
    id: 'treta', name: 'The Treta', inspiredBy: 'The Race', specialty: 'Bastidores, investigações, rivalidades e polêmicas',
    slogan: 'Onde tem fumaça, tem a gente.',
    logo: { bg: '#141414', fg: '#e6ff00', accent: '#e6ff00', glyph: 'T!', font: 'block' },
    credibility: 66, sensationalism: 75, humor: 60,
    categories: ['rivalidades', 'bastidores', 'paddock', 'equipes', 'motores'],
    kinds: ['reportagem', 'opiniao', 'exclusiva', 'rumor'], journalists: ['Scott Polêmica', 'Vic Farpas', 'Edd Treta'],
  },
  umbral: {
    id: 'umbral', name: 'Fórmula Umbral', inspiredBy: 'Formula1.com', specialty: 'Comunicados oficiais e informações da categoria',
    slogan: 'O portal oficial do outro lado da cerca.',
    logo: { bg: '#e10600', fg: '#ffffff', accent: '#15151e', glyph: 'F∪', font: 'italic' },
    credibility: 96, sensationalism: 10, humor: 15,
    categories: ['administracao', 'regulamento', 'corridas', 'geral', 'pretemporada', 'equipes'],
    kinds: ['comunicado', 'noticia'], journalists: ['Assessoria Umbral', 'Lawrence Regulamento'],
  },
  fofoqueiro: {
    id: 'fofoqueiro', name: 'Paddock Fofoqueiro', inspiredBy: 'portais de entretenimento', specialty: 'Rumores, fofocas e vida no paddock',
    slogan: 'Ninguém contou nada pra gente. Mas a gente ouviu.',
    logo: { bg: '#ff2d95', fg: '#ffffff', accent: '#ffe14d', glyph: '👀', font: 'round' },
    credibility: 45, sensationalism: 90, humor: 85,
    categories: ['paddock', 'bastidores', 'rivalidades', 'mercado'],
    kinds: ['rumor', 'opiniao', 'noticia'], journalists: ['Kiki Cochicho', 'Dudu Olheiro', 'Tati Radinho'],
  },
};

export const PORTAL_IDS = Object.keys(PORTALS) as PortalId[];

export const KIND_LABEL: Record<ArticleKind, string> = {
  comunicado: 'Comunicado oficial', noticia: 'Notícia', reportagem: 'Reportagem', analise: 'Análise',
  rumor: 'Rumor', opiniao: 'Opinião', exclusiva: 'Exclusiva',
};

export const KIND_COLOR: Record<ArticleKind, string> = {
  comunicado: '#0a84ff', noticia: '#30d158', reportagem: '#64d2ff', analise: '#bf5af2',
  rumor: '#ff9f0a', opiniao: '#ffd60a', exclusiva: '#ff375f',
};

export const CATEGORY_LABEL: Record<PaddockCategory, string> = {
  geral: 'Notícias gerais', mercado: 'Mercado de pilotos', contratos: 'Contratos e renovações', bastidores: 'Bastidores das equipes',
  equipes: 'Chegada e saída de escuderias', motores: 'Contratos de motores', tecnica: 'Desenvolvimento técnico',
  financas: 'Problemas financeiros', corridas: 'Resultados das corridas', rivalidades: 'Rivalidades', entrevistas: 'Entrevistas e declarações',
  administracao: 'Mudanças administrativas', regulamento: 'Regulamentos e decisões', aposentadorias: 'Aposentadorias',
  talentos: 'Novos talentos', pretemporada: 'Testes de pré-temporada', paddock: 'Acontecimentos do paddock',
};

export const CATEGORY_ICON: Record<PaddockCategory, string> = {
  geral: '📰', mercado: '🤝', contratos: '✍️', bastidores: '🚪', equipes: '🏢', motores: '🔩', tecnica: '🛠️', financas: '💸',
  corridas: '🏁', rivalidades: '⚔️', entrevistas: '🎙️', administracao: '🏛️', regulamento: '📜', aposentadorias: '👋',
  talentos: '🌱', pretemporada: '🧪', paddock: '👀',
};

export const RUMOR_LEVEL_LABEL = ['', 'Especulação', 'Rumor de bastidores', 'Fonte próxima', 'Negociação em andamento', 'Praticamente confirmado', 'Anúncio oficial'] as const;
