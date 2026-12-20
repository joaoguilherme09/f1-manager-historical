import { SEASONS } from './seasons';
import type { CalendarEntry } from '../engine/types';

// ===== Categorias de base do Driver Career =====
// A base histórica da F2 (e da GP2, sua antecessora até 2016) ainda é parcial no jogo:
// - as equipes abaixo disputaram a categoria nas temporadas indicadas (equipes de que não há
//   registro confiável ficaram de fora, então alguns grids são menores que os reais);
// - a força de cada equipe é uma ESTIMATIVA do jogo (carro único; muda só a operação da equipe);
// - os pilotos do grid são simulados: prospectos da base de dados que ainda não chegaram à F1 e
//   nomes fictícios gerados pelo jogo. Nenhum resultado aqui é apresentado como oficial.

/** Categorias da escada de formação (F3 reservada para uma fase futura). */
export type FeederCategory = 'F2';

export interface FeederTeamDef {
  id: string;
  name: string;
  short: string;
  nat: string;
  color: string;
  color2: string;
  /** Temporadas disputadas (inclusive). */
  years: [number, number];
  /** Estimativa do jogo (0–100) da força da equipe. */
  strength: number;
}

const F = (id: string, name: string, short: string, nat: string, color: string, color2: string, years: [number, number], strength: number): FeederTeamDef =>
  ({ id, name, short, nat, color, color2, years, strength });

export const FEEDER_TEAMS: FeederTeamDef[] = [
  F('art', 'ART Grand Prix', 'ART', '🇫🇷', '#1a1a1a', '#ffd400', [2010, 2021], 82),
  F('dams', 'DAMS', 'DAM', '🇫🇷', '#0b2a5b', '#38b6ff', [2010, 2021], 80),
  F('prema', 'Prema Racing', 'PRE', '🇮🇹', '#d40000', '#f2f2f2', [2016, 2021], 83),
  F('racingeng', 'Racing Engineering', 'RE', '🇪🇸', '#0a1f44', '#e2c044', [2010, 2017], 76),
  F('addax', 'Barwa Addax', 'ADX', '🇪🇸', '#7a0019', '#f2f2f2', [2010, 2011], 78),
  F('carlin', 'Carlin', 'CAR', '🇬🇧', '#0d2c6c', '#f2f2f2', [2011, 2021], 76),
  F('russiantime', 'Russian Time', 'RT', '🇷🇺', '#c8102e', '#1f4fa3', [2013, 2018], 74),
  F('virtuosi', 'UNI-Virtuosi', 'UNI', '🇬🇧', '#5b2a86', '#f2c94c', [2019, 2021], 76),
  F('hitech', 'Hitech Grand Prix', 'HIT', '🇬🇧', '#f2f2f2', '#c8102e', [2020, 2021], 74),
  F('rapax', 'Rapax', 'RAP', '🇮🇹', '#f2f2f2', '#0057b8', [2010, 2017], 72),
  F('isport', 'iSport International', 'ISP', '🇬🇧', '#111111', '#e10600', [2010, 2011], 70),
  F('mp', 'MP Motorsport', 'MP', '🇳🇱', '#ff6a00', '#111111', [2015, 2021], 68),
  F('arden', 'Arden International', 'ARD', '🇬🇧', '#e10600', '#111111', [2010, 2019], 68),
  F('supernova', 'Super Nova Racing', 'SNR', '🇬🇧', '#1c1c1c', '#9aa0a6', [2010, 2011], 68),
  F('campos', 'Campos Racing', 'CAM', '🇪🇸', '#f2f2f2', '#d4001a', [2014, 2021], 66),
  F('trident', 'Trident', 'TRI', '🇮🇹', '#0b1b3d', '#c0c0c0', [2010, 2021], 66),
  F('hwa', 'HWA Racelab', 'HWA', '🇩🇪', '#1f1f1f', '#00a19c', [2020, 2021], 64),
  F('charouz', 'Charouz Racing System', 'CHA', '🇨🇿', '#101010', '#d9a400', [2018, 2021], 64),
];

export const feederTeams = (year: number) => FEEDER_TEAMS.filter((t) => year >= t.years[0] && year <= t.years[1]);
export const feederTeam = (id: string) => FEEDER_TEAMS.find((t) => t.id === id);

/** Nome da categoria na temporada (a GP2 virou FIA Fórmula 2 em 2017). */
export const seriesName = (year: number) => (year >= 2017 ? 'FIA Fórmula 2' : 'GP2 Series');

// ---------- Formato do fim de semana ----------
export interface FeederRaceDef {
  key: 'feature' | 'sprint' | 'sprint1' | 'sprint2';
  label: string;
  /** 'race' tem parada obrigatória (dois compostos); 'sprint' não tem parada. */
  kind: 'race' | 'sprint';
  /** Distância aproximada (km). */
  km: number;
  /** Origem do grid e quantos dos primeiros têm a ordem invertida. */
  grid: { from: 'quali' | 'feature' | 'sprint1'; reverse: number };
  points: number[];
}

export interface FeederFormat {
  races: FeederRaceDef[];
  /** Pontos da pole (somados na corrida principal). */
  pole: number;
  /** Pontos da volta mais rápida em cada corrida e posição mínima exigida (null = qualquer). */
  fl: number;
  flTop: number | null;
  note: string;
}

const FEATURE_25 = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

/** Formato de referência da categoria em cada era (2010–11, 2012–20, 2021). */
export function feederFormat(year: number): FeederFormat {
  if (year <= 2011) {
    return {
      races: [
        { key: 'feature', label: 'Corrida principal', kind: 'race', km: 180, grid: { from: 'quali', reverse: 0 }, points: [10, 8, 6, 5, 4, 3, 2, 1] },
        { key: 'sprint', label: 'Corrida sprint', kind: 'sprint', km: 120, grid: { from: 'feature', reverse: 8 }, points: [6, 5, 4, 3, 2, 1] },
      ],
      pole: 2, fl: 1, flTop: null, note: 'Sábado: corrida principal com parada obrigatória. Domingo: sprint com os 8 primeiros invertidos.',
    };
  }
  if (year >= 2021) {
    return {
      races: [
        { key: 'sprint1', label: 'Sprint 1', kind: 'sprint', km: 120, grid: { from: 'quali', reverse: 10 }, points: [15, 12, 10, 8, 6, 5, 4, 3, 2, 1] },
        { key: 'sprint2', label: 'Sprint 2', kind: 'sprint', km: 120, grid: { from: 'sprint1', reverse: 10 }, points: [15, 12, 10, 8, 6, 5, 4, 3, 2, 1] },
        { key: 'feature', label: 'Corrida principal', kind: 'race', km: 170, grid: { from: 'quali', reverse: 0 }, points: FEATURE_25 },
      ],
      pole: 4, fl: 2, flTop: 10, note: 'Duas sprints (10 primeiros invertidos) e a corrida principal no domingo, largando pela classificação.',
    };
  }
  return {
    races: [
      { key: 'feature', label: 'Corrida principal', kind: 'race', km: 170, grid: { from: 'quali', reverse: 0 }, points: FEATURE_25 },
      { key: 'sprint', label: 'Corrida sprint', kind: 'sprint', km: 120, grid: { from: 'feature', reverse: 8 }, points: [15, 12, 10, 8, 6, 4, 2, 1] },
    ],
    pole: 4, fl: 2, flTop: 10, note: 'Sábado: corrida principal com parada obrigatória. Domingo: sprint com os 8 primeiros invertidos.',
  };
}

// ---------- Calendário ----------
/** Circuitos em que a categoria costuma correr como preliminar da F1. */
const SUPPORT_TRACKS = new Set([
  'bahrain', 'sepang', 'catalunya', 'monaco', 'istanbul', 'valencia', 'silverstone', 'hockenheim', 'nurburgring', 'hungaroring',
  'spa', 'monza', 'marina_bay', 'yas_marina', 'red_bull_ring', 'sochi', 'baku', 'paul_ricard', 'jeddah', 'zandvoort', 'imola',
]);
const MAX_ROUNDS = 12, MIN_ROUNDS = 8;

/** Etapa da categoria de base: sempre junto de um GP da F1 da mesma temporada. */
export interface FeederCalendarEntry extends CalendarEntry {
  /** Índice do GP de F1 que a etapa acompanha (define a data). */
  f1Round: number;
}

/** Calendário de apoio montado a partir do calendário da F1 da temporada (seleção do jogo, não o oficial). */
export function feederCalendar(year: number): FeederCalendarEntry[] {
  const f1 = SEASONS[year]?.calendar ?? [];
  const used = new Set<string>();
  const take = (pred: (e: CalendarEntry) => boolean) => {
    const r: { e: CalendarEntry; i: number }[] = [];
    f1.forEach((e, i) => { if (pred(e) && !used.has(e.track)) { used.add(e.track); r.push({ e, i }); } });
    return r;
  };
  let out = take((e) => SUPPORT_TRACKS.has(e.track));
  if (out.length < MIN_ROUNDS) out = [...out, ...take(() => true).slice(0, MIN_ROUNDS - out.length)].sort((a, b) => a.i - b.i);
  if (out.length > MAX_ROUNDS) {
    const step = out.length / MAX_ROUNDS;
    out = Array.from({ length: MAX_ROUNDS }, (_, k) => out[Math.floor(k * step)]);
  }
  return out.map(({ e, i }) => ({ track: e.track, gp: e.gp, f1Round: i }));
}

/** Data estimada da etapa (mesma regra de datas usada pelo paddock: GPs a partir de março, a cada ~2 semanas). */
export function feederDate(year: number, f1Round: number) {
  const total = SEASONS[year]?.calendar.length ?? 20;
  const span = Math.min(14, Math.floor(250 / Math.max(1, total)));
  return new Date(Date.UTC(year, 0, 70 + f1Round * span));
}
