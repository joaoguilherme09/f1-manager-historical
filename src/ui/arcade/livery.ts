// Pinturas dos carros na visão de cima, a partir dos designs históricos já cadastrados no jogo:
// - o formato vem da mesma divisão por era do desenho lateral (CarSvg): bico alto (2010–11),
//   bico em degrau (2012–13), bico "dedo" (2014), bico curto (2015–16), carros largos com bico
//   largo (2017+), barbatana (2010 e 2017), T-wing (2017), Halo (2018+), asas 2019, corte no assoalho (2021);
// - as cores vêm do sprite original da equipe/ano (public/cars, mesmo mapa do CarSvg), lidas coluna a
//   coluna do bico à traseira, ou, sem sprite, das cores da equipe na temporada (color/color2).
import { spriteFor } from '../components/CarSvg';

export type NoseKind = 'alto' | 'degrau' | 'dedo' | 'curto' | 'largo';

/** Proporções de época para a visão superior (medidas em metros). */
export interface EraShape {
  year: number;
  wide: boolean;
  nose: NoseKind;
  /** Envergadura da asa dianteira. */
  frontWing: number;
  /** Envergadura da asa traseira. */
  rearWing: number;
  /** Barbatana sobre a cobertura do motor. */
  fin: boolean;
  /** T-wing sobre a asa traseira (2017). */
  tWing: boolean;
  halo: boolean;
  /** Defletores laterais grandes (bargeboards) da era dos carros largos. */
  bargeboards: boolean;
  /** Corte diagonal no assoalho diante da roda traseira (2021). */
  floorCut: boolean;
  /** Asa dianteira simplificada de 2019 em diante (menos elementos e endplates lisos). */
  simpleFrontWing: boolean;
}

export function eraShape(year: number): EraShape {
  const wide = year >= 2017;
  const nose: NoseKind = year <= 2011 ? 'alto' : year <= 2013 ? 'degrau' : year === 2014 ? 'dedo' : year <= 2016 ? 'curto' : 'largo';
  return {
    year, wide, nose,
    frontWing: year <= 2013 ? 1.8 : year <= 2016 ? 1.65 : year <= 2018 ? 1.8 : 2.0,
    rearWing: year <= 2016 ? 0.75 : year <= 2018 ? 0.95 : 1.05,
    fin: year === 2010 || year === 2017,
    tWing: year === 2017,
    halo: year >= 2018,
    bargeboards: wide,
    floorCut: year >= 2021,
    simpleFrontWing: year >= 2019,
  };
}

export interface Livery {
  key: string;
  teamId: string;
  year: number;
  /** Cor principal da carroceria. */
  base: string;
  /** Segunda cor (faixas, asas, endplates, capacete). */
  accent: string;
  /** Faixas de cor do bico (índice 0) à traseira, lidas do sprite original; null sem sprite. */
  bands: string[] | null;
  source: 'sprite' | 'cores';
  shape: EraShape;
}

const hex2 = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
export const toHex = (r: number, g: number, b: number) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

export function parseHex(c: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return [128, 128, 128];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colorDistance(a: string, b: string) {
  const [r1, g1, b1] = parseHex(a), [r2, g2, b2] = parseHex(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

/** Agrupa os tons de pixel art: cores saturadas por matiz (as sombras do mesmo vermelho ficam juntas)
 * e cinzas por claridade. Pneus e contornos (cinza bem escuro) pesam pouco, senão as rodas do desenho
 * lateral dominariam as faixas das pontas; carros pretos continuam pretos porque a carroceria toda é escura. */
function binOf(r: number, g: number, b: number): { key: number; w: number; lum: number } {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), lum = (mx + mn) / 510;
  const sat = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
  if (sat < 0.22 || mx < 40) {
    const level = Math.min(4, Math.floor(lum * 5));
    return { key: 100 + level, w: level === 0 ? 0.15 : level === 1 ? 0.5 : 1, lum };
  }
  let hue = 0;
  const d = mx - mn;
  if (mx === r) hue = ((g - b) / d + 6) % 6; else if (mx === g) hue = (b - r) / d + 2; else hue = (r - g) / d + 4;
  return { key: Math.floor((hue / 6) * 12) % 12, w: 1, lum };
}

interface Bin { w: number; px: number[] }

function addPixel(hist: Map<number, Bin>, r: number, g: number, b: number) {
  const { key, w } = binOf(r, g, b);
  const bin = hist.get(key);
  const packed = (r << 16) | (g << 8) | b;
  if (bin) { bin.w += w; bin.px.push(packed); } else hist.set(key, { w, px: [packed] });
}

/** Cor representativa do grupo: um tom real do sprite, um pouco acima da claridade mediana (a cor
 * "acesa" da pintura, não a sombra nem o reflexo). */
function representative(bin: Bin) {
  const lum = (c: number) => Math.max(c >> 16, (c >> 8) & 255, c & 255) + Math.min(c >> 16, (c >> 8) & 255, c & 255);
  const sorted = [...bin.px].sort((a, b) => lum(a) - lum(b));
  const c = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.6))];
  return toHex(c >> 16, (c >> 8) & 255, c & 255);
}

function ranked(hist: Map<number, Bin>) {
  return [...hist.entries()].sort((a, b) => b[1].w - a[1].w).map(([key, x]) => ({ key, w: x.w, hex: representative(x) }));
}

/** Contornos e pneus (cinza bem escuro) só viram a cor de uma faixa se ela for quase toda escura. */
const DARK = new Set([100, 101]);

export interface SpritePalette { bands: string[]; base: string; accent: string }
