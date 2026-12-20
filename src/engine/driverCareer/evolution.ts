// Evolução gradual dos atributos do piloto: um pouco a cada etapa (resultados, pole, vitórias,
// regularidade, experiência) e um ajuste no fim da temporada. Limites por etapa e por temporada
// impedem que o piloto fique excepcional depois de poucas corridas.
import { clamp, round1 } from '../rng';
import { ATTR_IDS, attrsDiff } from './attributes';
import { playerAge, syncPlayer } from './driver';
import type { DCAttrId, DCAttrs, DCRoundRecord, DriverCareer } from './types';

export const EVOLUTION = {
  /** Ganho máximo de um atributo numa etapa. */
  perRound: 0.35,
  /** Ganho máximo de um atributo numa temporada (somando etapas e o ajuste final). */
  perSeason: 4,
  /** Teto: perto dele o ganho fica bem menor. */
  ceiling: 97,
};

/** Jovens evoluem mais rápido; depois dos 28 o ganho cai bastante. */
export function ageFactor(age: number) {
  return age <= 21 ? 1.1 : age <= 24 ? 1 : age <= 27 ? 0.8 : age <= 30 ? 0.55 : 0.35;
}

/** Quanto mais perto do teto, menor o ganho. */
export function headroom(v: number) {
  return clamp((EVOLUTION.ceiling - v) / 25, 0.1, 1);
}

/** Desempenho relativo (1 = venceu, 0 = último). */
const rel = (pos: number | null, field: number) => (pos ? 1 - (pos - 1) / Math.max(1, field - 1) : 0);

/** Ganho bruto de cada atributo numa etapa, antes dos limites. */
export function roundGains(rec: DCRoundRecord): Partial<DCAttrs> {
  const races = rec.sessions.filter((s) => s.kind !== 'quali' && s.status !== 'DNQ');
  const q = rec.sessions.find((s) => s.kind === 'quali');
  const best = Math.max(0, ...races.map((r) => rel(r.status === 'FIN' ? r.pos : null, r.field)));
  const wins = races.filter((r) => r.pos === 1).length;
  const podiums = races.filter((r) => r.pos && r.pos <= 3).length;
  const dnfs = races.filter((r) => r.status === 'DNF' || r.status === 'DSQ').length;
  const main = races.find((r) => r.kind === 'race');
  const gained = main && main.status === 'FIN' && main.pos && main.grid ? clamp((main.grid - main.pos) / 8, 0, 1) : 0;
  return {
    experience: 0.22 + races.length * 0.04,
    quali: q ? 0.05 + 0.14 * rel(q.pos, q.field) + (rec.pole ? 0.08 : 0) : 0,
    race: 0.05 + 0.13 * best + 0.05 * wins + 0.02 * podiums,
    consistency: dnfs ? 0 : 0.06 + 0.06 * Math.min(1, races.length / 2),
    tyres: main && main.status === 'FIN' ? 0.04 + 0.1 * Math.max(gained, rel(main.pos, main.field) * 0.6) : 0.02,
  };
}

/** Aplica ganhos respeitando idade, teto, limite por etapa e limite da temporada. Devolve os ganhos reais. */
export function applyGains(dc: DriverCareer, raw: Partial<DCAttrs>, perCap = EVOLUTION.perRound): Partial<DCAttrs> {
  const p = dc.player;
  const af = ageFactor(playerAge(dc));
  const out: Partial<DCAttrs> = {};
  for (const k of ATTR_IDS) {
    const g = raw[k];
    if (!g) continue;
    const room = Math.max(0, p.seasonStart[k] + EVOLUTION.perSeason - p.attrs[k]);
    const v = Math.min(perCap, g * af * headroom(p.attrs[k]), room);
    if (v <= 0) continue;
    p.attrs[k] = round1(Math.min(99, p.attrs[k] + v));
    out[k] = round1(v);
  }
  syncPlayer(dc);
  return out;
}

const hasGain = (d: Partial<DCAttrs>) => Object.values(d).some((v) => (v ?? 0) > 0);

/** Evolução depois de uma etapa disputada. */
export function evolveAfterRound(dc: DriverCareer, rec: DCRoundRecord) {
  const deltas = applyGains(dc, roundGains(rec));
  if (hasGain(deltas)) dc.evolution.push({ year: dc.year, round: rec.round, category: rec.category, reason: `${rec.gp}`, deltas });
  return deltas;
}

/** Ajuste do fim da temporada: posição no campeonato e duelo com o companheiro. */
export function evolveSeasonEnd(dc: DriverCareer, champPos: number, field: number, beatMate: boolean) {
  const r = rel(champPos, field);
  const raw: Partial<Record<DCAttrId, number>> = {
    experience: 0.6,
    quali: 0.2 + 0.5 * r,
    race: 0.2 + 0.6 * r + (beatMate ? 0.2 : 0),
    consistency: 0.15 + 0.35 * r,
    tyres: 0.15 + 0.3 * r,
  };
  const deltas = applyGains(dc, raw, 1);
  if (hasGain(deltas)) dc.evolution.push({ year: dc.year, round: -1, category: dc.category, reason: `Balanço da temporada ${dc.year} (${champPos}º)`, deltas });
  return deltas;
}

/** Evolução da temporada inteira (para o resumo). */
export const seasonEvolution = (dc: DriverCareer): DCAttrs => attrsDiff(dc.player.seasonStart, dc.player.attrs);
