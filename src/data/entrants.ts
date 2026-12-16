import type { EngineSupplier, EntrantKind } from '../engine/types';

// ===== Candidatos a novas equipes =====
// Marcas reais aparecem apenas como possibilidades da simulação: o interesse, as candidaturas e as
// equipes que surgem na carreira são acontecimentos fictícios, sem relação com planos reais das empresas.
// As demais empresas e grupos são inventados pelo jogo.

export interface EntrantProfile {
  key: string;
  company: string;
  /** Nome da equipe no grid. */
  team: string;
  short: string;
  kind: EntrantKind;
  nat: string;
  owners: string;
  /** Faixas de avaliação (0–100) e orçamento anual pretendido (M US$). */
  finance: [number, number];
  experience: [number, number];
  facilities: [number, number];
  commercial: [number, number];
  funds: [number, number];
  prestige: number;
  color: string;
  color2: string;
  /** Fabricante que já fornece motores no jogo: estreia como equipe de fábrica quando disponível. */
  supplier?: EngineSupplier;
  /** Fabricante de motores sem unidade no jogo: inicia um motor próprio depois da estreia. */
  ownEngine?: boolean;
  /** Primeira temporada em que a candidatura faz sentido. */
  from?: number;
}

const P = (
  key: string, company: string, team: string, short: string, kind: EntrantKind, nat: string, owners: string,
  finance: [number, number], experience: [number, number], facilities: [number, number], commercial: [number, number],
  funds: [number, number], prestige: number, color: string, color2: string, extra: Partial<EntrantProfile> = {},
): EntrantProfile => ({ key, company, team, short, kind, nat, owners, finance, experience, facilities, commercial, funds, prestige, color, color2, ...extra });

export const ENTRANT_PROFILES: EntrantProfile[] = [
  // ---- fabricantes de automóveis (marcas reais, entrada fictícia) ----
  P('porsche', 'Porsche', 'Porsche Motorsport', 'POR', 'fabricante', '🇩🇪', 'Porsche AG', [80, 95], [70, 90], [55, 75], [85, 95], [220, 320], 78, '#f2f2f2', '#c8102e', { ownEngine: true }),
  P('bmw', 'BMW', 'BMW Motorsport F1', 'BMW', 'fabricante', '🇩🇪', 'BMW Group', [78, 94], [70, 88], [55, 80], [80, 92], [210, 310], 76, '#1c69d4', '#f2f2f2', { ownEngine: true }),
  P('audi', 'Audi', 'Audi F1 Team', 'AUD', 'fabricante', '🇩🇪', 'Audi AG', [78, 94], [65, 85], [50, 72], [80, 92], [200, 300], 74, '#bb0a30', '#d9d9d9', { ownEngine: true }),
  P('toyota', 'Toyota', 'Toyota Gazoo Racing F1', 'TOY', 'fabricante', '🇯🇵', 'Toyota Motor Corporation', [82, 96], [60, 82], [60, 82], [75, 90], [230, 330], 72, '#eb0a1e', '#f2f2f2', { ownEngine: true }),
  P('honda', 'Honda', 'Honda Racing F1', 'HON', 'fabricante', '🇯🇵', 'Honda Motor Co.', [75, 92], [70, 88], [55, 75], [70, 88], [190, 290], 74, '#f2f2f2', '#cc0000', { supplier: 'honda', from: 2014 }),
  P('ford', 'Ford', 'Ford Performance F1', 'FRD', 'fabricante', '🇺🇸', 'Ford Motor Company', [72, 90], [55, 78], [45, 68], [78, 92], [180, 270], 70, '#003478', '#f2f2f2', { supplier: 'cosworth', from: 2010 }),
  P('hyundai', 'Hyundai', 'Hyundai N Racing', 'HYU', 'fabricante', '🇰🇷', 'Hyundai Motor Group', [72, 90], [45, 70], [40, 62], [65, 85], [170, 260], 60, '#002c5f', '#00aad2', { ownEngine: true }),
  P('lamborghini', 'Lamborghini', 'Squadra Lamborghini', 'LAM', 'fabricante', '🇮🇹', 'Automobili Lamborghini', [60, 82], [45, 68], [40, 60], [80, 94], [150, 230], 66, '#ddb321', '#1a1a1a', { ownEngine: true }),
  P('cadillac', 'Cadillac', 'Cadillac Racing', 'CAD', 'fabricante', '🇺🇸', 'General Motors', [70, 90], [50, 72], [40, 62], [75, 90], [170, 260], 62, '#1a1a1a', '#c9a227', { ownEngine: true }),
  P('renault', 'Renault', 'Renault Sport Racing', 'RSR', 'fabricante', '🇫🇷', 'Groupe Renault', [68, 88], [70, 90], [55, 75], [68, 85], [170, 260], 70, '#ffd800', '#1a1a1a', { supplier: 'renault' }),
  P('peugeot', 'Peugeot', 'Peugeot Sport F1', 'PEU', 'fabricante', '🇫🇷', 'Groupe PSA', [62, 84], [55, 75], [40, 62], [62, 82], [150, 230], 58, '#1c1c3c', '#b4b4c8', { ownEngine: true }),
  // ---- fabricantes de motores (fictícios) ----
  P('valtek', 'Valtek Powertrain', 'Valtek Racing', 'VTK', 'motores', '🇬🇧', 'Valtek Powertrain Ltd.', [55, 75], [60, 80], [45, 65], [40, 60], [110, 170], 45, '#2e3a4a', '#ff6b00', { ownEngine: true }),
  P('kessler', 'Kessler Motorenbau', 'Kessler F1', 'KES', 'motores', '🇩🇪', 'Kessler Motorenbau GmbH', [55, 76], [58, 78], [45, 66], [35, 55], [110, 170], 44, '#5a5a5a', '#e2e000', { ownEngine: true }),
  // ---- tecnologia, energia e engenharia (fictícias) ----
  P('helix', 'Helix Dynamics', 'Helix Dynamics F1', 'HLX', 'tecnologia', '🇺🇸', 'Helix Dynamics Inc.', [70, 92], [20, 40], [30, 50], [70, 90], [150, 240], 48, '#5b2be0', '#00e0c6'),
  P('nordvolt', 'Nordvolt Energia', 'Nordvolt Racing', 'NOR', 'tecnologia', '🇸🇪', 'Nordvolt AB', [62, 84], [15, 35], [30, 48], [62, 82], [130, 200], 42, '#0b3d2e', '#7cff6b'),
  P('aurora', 'Aurora Systems', 'Aurora Racing Team', 'AUR', 'tecnologia', '🇸🇬', 'Aurora Systems Pte.', [64, 86], [15, 30], [25, 45], [65, 85], [130, 210], 40, '#ff3d7f', '#1a1a2e'),
  P('atlas', 'Atlas Engenharia', 'Atlas F1 Team', 'ATL', 'tecnologia', '🇧🇷', 'Atlas Engenharia S.A.', [50, 72], [25, 45], [30, 50], [50, 70], [100, 160], 36, '#009c3b', '#ffdf00'),
  // ---- grupos de investidores (fictícios) ----
  P('meridian', 'Grupo Meridian', 'Meridian Grand Prix', 'MGP', 'investidores', '🇦🇪', 'Meridian Holdings', [60, 88], [10, 30], [20, 40], [45, 65], [110, 200], 34, '#7a1f2b', '#e8c170'),
  P('castellan', 'Castellan Capital', 'Castellan Racing', 'CAS', 'investidores', '🇨🇭', 'Castellan Capital AG', [58, 85], [10, 30], [20, 40], [40, 62], [100, 180], 32, '#14213d', '#fca311'),
  P('oriente', 'Oriente Ventures', 'Oriente F1', 'ORI', 'investidores', '🇨🇳', 'Oriente Ventures Ltd.', [55, 82], [5, 25], [20, 40], [55, 75], [100, 170], 30, '#d00000', '#ffba08'),
  P('lusitania', 'Lusitânia Capital', 'Lusitânia Racing', 'LUS', 'investidores', '🇵🇹', 'Lusitânia Capital SGPS', [45, 70], [10, 30], [20, 38], [35, 55], [80, 130], 28, '#006600', '#ff0000'),
  // ---- equipes de categorias de acesso (fictícias) ----
  P('kestrel', 'Kestrel Motorsport', 'Kestrel F1', 'KST', 'categoria', '🇬🇧', 'Kestrel Motorsport Ltd.', [35, 58], [55, 75], [40, 60], [30, 50], [70, 115], 32, '#0d1b2a', '#e0e1dd'),
  P('rossi', 'Rossi Corse', 'Rossi Corse F1', 'RSC', 'categoria', '🇮🇹', 'Famiglia Rossi', [32, 55], [55, 72], [38, 56], [30, 50], [65, 105], 30, '#8b0000', '#f5f5f5'),
  P('vantage', 'Vantage Racing', 'Vantage F1 Team', 'VAN', 'categoria', '🇳🇱', 'Vantage Racing B.V.', [35, 58], [50, 70], [36, 55], [30, 52], [70, 110], 28, '#ff6f00', '#1c1c1c'),
  P('tecpro', 'Tecpro Competición', 'Tecpro F1', 'TEC', 'categoria', '🇪🇸', 'Tecpro Competición S.L.', [30, 52], [48, 68], [35, 52], [28, 46], [60, 100], 26, '#ffd60a', '#003566'),
  // ---- projetos criados pelo jogo ----
  P('fenix', 'Projeto Fênix', 'Fênix Racing', 'FNX', 'projeto', '🇧🇷', 'Consórcio Fênix', [30, 55], [20, 40], [20, 38], [35, 55], [60, 100], 24, '#ff5400', '#1d1d1d'),
  P('horizonte', 'Equipe Horizonte', 'Horizonte F1', 'HOR', 'projeto', '🇦🇷', 'Fundação Horizonte', [28, 52], [20, 40], [20, 36], [30, 50], [55, 95], 22, '#74acdf', '#ffffff'),
  P('albion', 'Albion Grand Prix', 'Albion GP', 'ALB', 'projeto', '🇬🇧', 'Albion Racing Trust', [30, 55], [25, 45], [25, 42], [30, 50], [60, 100], 24, '#0a3161', '#b31942'),
];

export const ENTRANT_KIND_LABEL: Record<EntrantKind, string> = {
  fabricante: 'Fabricante de automóveis', motores: 'Fabricante de motores', tecnologia: 'Empresa de tecnologia/energia',
  investidores: 'Grupo de investidores', categoria: 'Equipe de categoria de acesso', projeto: 'Projeto independente',
};
