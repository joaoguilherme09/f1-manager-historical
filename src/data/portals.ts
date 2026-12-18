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
