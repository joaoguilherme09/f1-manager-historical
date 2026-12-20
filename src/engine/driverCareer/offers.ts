// Fim de temporada do Driver Career: resumo, duelo com o companheiro e oportunidades de carreira.
// As propostas dependem do desempenho e das vagas que realmente existem na simulação; vencer o
// campeonato nunca garante uma vaga na F1.
import { feederTeam, seriesName } from '../../data/feeder';
import { standings } from '../career';
import { gridFor } from '../grid';
import { ratingsOf, teamDrivers } from '../people';
import { Rng, round1 } from '../rng';
import type { Career } from '../types';
import { cloneAttrs, overallOf } from './attributes';
import { PLAYER_ID } from './driver';
import { carCompetitiveness, openSeats } from './series';
import { driverName } from './stats';
import type { DCOffer, DCSeasonRecord, DCTeammateDuel, DriverCareer } from './types';
import { f1RookieSalary, f1Seats } from './world';

/** Companheiro mais frequente e o duelo da temporada (classificação e corridas). */
export function teammateDuel(c: Career, teamId: string): DCTeammateDuel | null {
  const count = new Map<string, number>();
  for (const ev of c.results) for (const r of ev.race) if (r.t === teamId && r.d !== PLAYER_ID) count.set(r.d, (count.get(r.d) ?? 0) + 1);
  const mate = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!mate) return null;
  const duel: DCTeammateDuel = { name: driverName(mate), points: 0, champPos: 0, quali: [0, 0], race: [0, 0] };
  for (const ev of c.results) {
    const a = ev.quali.indexOf(PLAYER_ID), b = ev.quali.indexOf(mate);
    if (a >= 0 && b >= 0) duel.quali[a < b ? 0 : 1]++;
    for (const rows of [ev.race, ev.sprint ?? []]) {
      const x = rows.find((r) => r.d === PLAYER_ID), y = rows.find((r) => r.d === mate);
      if (!x || !y) continue;
      const px = x.status === 'FIN' && x.pos ? x.pos : 99, py = y.status === 'FIN' && y.pos ? y.pos : 99;
      if (px !== py) duel.race[px < py ? 0 : 1]++;
    }
  }
  const st = standings(c).drivers;
  const i = st.findIndex((d) => d.d === mate);
  duel.points = i >= 0 ? st[i].pts : 0;
  duel.champPos = i + 1;
  return duel;
}

/** Registro completo da temporada que terminou. */
export function seasonRecord(dc: DriverCareer, c: Career): DCSeasonRecord {
  const st = standings(c);
  const i = st.drivers.findIndex((d) => d.d === PLAYER_ID);
  const me = st.drivers[i];
  const teamId = c.drivers[PLAYER_ID]?.teamId ?? dc.contract?.teamId ?? '';
  const team = c.teams[teamId];
  const lines = dc.rounds.filter((r) => r.year === dc.year).flatMap((r) => r.sessions.filter((s) => s.kind !== 'quali'));
  const champ = st.drivers[0], cc = st.constructors[0];
  return {
    year: dc.year, category: dc.category, series: dc.category === 'F1' ? 'Fórmula 1' : seriesName(dc.year), teamId,
    teamName: team?.name ?? dc.contract?.teamName ?? '', color: team?.color ?? '#888', champPos: i + 1, field: st.drivers.length,
    points: me?.pts ?? 0, wins: lines.filter((l) => l.pos === 1).length, podiums: lines.filter((l) => l.pos && l.pos <= 3).length,
    poles: dc.rounds.filter((r) => r.year === dc.year && r.pole).length, fastestLaps: lines.filter((l) => l.fl).length,
    dnfs: lines.filter((l) => l.status === 'DNF' || l.status === 'DSQ').length, races: lines.filter((l) => l.status !== 'DNQ').length,
    bestFinish: lines.reduce<number | null>((b, l) => (l.pos && l.status === 'FIN' && (b === null || l.pos < b) ? l.pos : b), null),
    attrsStart: cloneAttrs(dc.player.seasonStart), attrsEnd: cloneAttrs(dc.player.attrs), teammate: teammateDuel(c, teamId),
    champion: { name: driverName(champ.d), team: c.teams[champ.t]?.name ?? '', pts: champ.pts },
    teamChampion: { name: c.teams[cc.t]?.name ?? '', pts: cc.pts },
    table: st.drivers.map((d) => ({ name: driverName(d.d), team: c.teams[d.t]?.short ?? '', pts: d.pts, me: d.d === PLAYER_ID || undefined })),
  };
}

const offerId = (rng: Rng) => rng.id('of');
const ordinal = (n: number) => `${n}º`;

/** Bônus de reputação esportiva pela posição no campeonato. */
export const champBonus = (pos: number) => (pos === 1 ? 3 : pos <= 3 ? 2 : pos <= 5 ? 1 : 0);

/** Equipes da categoria de base (próxima temporada) que querem o piloto. */
export function feederOffers(dc: DriverCareer, rec: DCSeasonRecord, next: Career, rng: Rng): DCOffer[] {
  const out: DCOffer[] = [];
  const cur = dc.category === 'F2' ? dc.contract?.teamId ?? null : null;
  const Y = dc.year + 1;
  // interesse: avaliação + campanha (posição relativa no campeonato e bônus de pódio no campeonato)
  const relPos = 1 - (rec.champPos - 1) / Math.max(1, rec.field - 1);
  const ovr = overallOf(dc.player.attrs) + champBonus(rec.champPos) + (relPos - 0.5) * 6;
  const free = new Map(openSeats(next).map((s) => [s.teamId, s.free]));
  const status = (t: string) => {
    const pos = dc.series?.teams[t]?.lastConstructorPos;
    return `${pos ? `${ordinal(pos)} entre as equipes em ${dc.year}` : 'estreia no seu radar'} · carro ${carCompetitiveness(next, t)}/100`;
  };
  const mk = (kind: DCOffer['kind'], t: string, note: string, years = 1): DCOffer => {
    const team = next.teams[t];
    return {
      id: offerId(rng), kind, category: 'F2', teamId: t, teamName: team.name, color: team.color, seat: 'Titular (vaga livre)', status: status(t),
      salary: 0, years, startYear: Y, replaces: null, note,
    };
  };
  if (cur && free.get(cur)) {
    const running = (dc.contract?.endYear ?? 0) >= Y;
    const happy = running || rec.champPos <= Math.ceil(rec.field * 0.7) || (rec.teammate && rec.teammate.points <= rec.points) || rng.chance(0.4);
    if (happy) out.push(mk('renovacao', cur, running ? 'Contrato em vigor: a vaga é sua.' : 'A equipe quer renovar por mais uma temporada.'));
  }
  const candidates = [...free.keys()].filter((t) => t !== cur)
    .sort((a, b) => (feederTeam(b)?.strength ?? 0) - (feederTeam(a)?.strength ?? 0));
  for (const t of candidates) {
    if (out.filter((o) => o.kind === 'equipe-f2').length >= 3) break;
    const need = 70 + ((feederTeam(t)?.strength ?? 70) - 70) * 0.5;
    if (ovr + rng.range(-1.5, 1.5) < need) continue;
    out.push(mk('equipe-f2', t, 'Proposta para a próxima temporada.'));
  }
  if (!out.length && candidates.length) {
    const weakest = candidates[candidates.length - 1];
    out.push(mk('vaga-f2', weakest, 'Vaga disponível para seguir na categoria e buscar resultados melhores.'));
  }
  return out;
}

/**
 * Propostas da F1: só há proposta quando existe vaga real e o piloto cumpre as exigências da equipe
 * (avaliação perto ou acima do piloto que sai; equipes grandes exigem mais). Da categoria de base,
 * entra no radar quem termina no top 3, no top 6 depois de duas temporadas ou já foi top 3 antes.
 */
export function f1Offers(dc: DriverCareer, rec: DCSeasonRecord, rng: Rng): DCOffer[] {
  const w = dc.world;
  const inF1 = dc.category === 'F1';
  const f2 = dc.stats.byCategory.F2;
  const radar = inF1 || rec.champPos <= 3 || (rec.champPos <= 6 && (f2?.seasons ?? 0) >= 2) || (f2?.bestChampPos ?? 99) <= 3;
  if (!radar) return [];
  // na F1, uma temporada zerada enquanto o companheiro pontua afasta as outras equipes
  if (inF1 && rec.points === 0 && (rec.teammate?.points ?? 0) > 0) return [];
  const ovr = overallOf(dc.player.attrs);
  const bonus = inF1 ? 0 : champBonus(rec.champPos);
  const cur = inF1 ? dc.contract?.teamId : null;
  const out: DCOffer[] = [];
  const seats = f1Seats(w).filter((s) => s.teamId !== cur).sort(() => rng.next() - 0.5);
  for (const s of seats) {
    if (out.length >= 2) break;
    const demand = s.replacedRating - 1 + (s.attractiveness - 50) * 0.12;
    if (ovr + bonus < demand) continue;
    if (!rng.chance(0.45 + 0.1 * bonus + (inF1 ? 0.1 : 0))) continue;
    const team = w.teams[s.teamId];
    const years = rng.chance(0.5) ? 2 : 1;
    out.push({
      id: offerId(rng), kind: 'f1', category: 'F1', teamId: s.teamId, teamName: team.name, color: team.color,
      seat: s.replaces ? `Titular no lugar de ${driverName(s.replaces)}` : 'Titular (vaga aberta)',
      status: `${ordinal(s.pos)} no Mundial de Construtores de ${w.year}`, salary: f1RookieSalary(ovr), years, startYear: w.year + 1,
      replaces: s.replaces, note: inF1 ? 'Proposta de outra equipe da F1.' : 'Oportunidade de estrear na Fórmula 1.',
    });
  }
  return out;
}

/** Renovação na F1: contrato em vigor ou a equipe satisfeita com o desempenho. */
export function f1Renewal(dc: DriverCareer, rec: DCSeasonRecord, rng: Rng): DCOffer | null {
  const w = dc.world, c = dc.contract;
  if (!c || c.category !== 'F1' || !w.teams[c.teamId]) return null;
  if (!gridFor(w, w.year + 1).some((t) => t.id === c.teamId)) return null; // a equipe não segue no campeonato
  const running = c.endYear >= w.year + 1;
  const mate = rec.teammate;
  const happy = running || (mate ? rec.points >= mate.points * 0.7 : rec.points > 0) || rng.chance(0.35);
  if (!happy) return null;
  const pos = standings(w).constructors.findIndex((x) => x.t === c.teamId) + 1;
  return {
    id: offerId(rng), kind: 'renovacao', category: 'F1', teamId: c.teamId, teamName: w.teams[c.teamId].name, color: w.teams[c.teamId].color,
    seat: 'Titular (sua vaga atual)', status: `${ordinal(pos)} no Mundial de Construtores de ${w.year}`,
    salary: running ? c.salary : round1(Math.max(c.salary, f1RookieSalary(overallOf(dc.player.attrs)))), years: running ? c.endYear - w.year : 2,
    startYear: w.year + 1, replaces: null, note: running ? 'Contrato em vigor.' : 'A equipe quer renovar.',
  };
}

/** Avaliação geral do piloto frente ao grid da F1 do universo (para a tela de propostas). */
export function f1Benchmark(dc: DriverCareer) {
  const w = dc.world;
  const all = w.teamOrder.flatMap((t) => teamDrivers(w, t)).filter((d) => d !== PLAYER_ID).map((d) => ratingsOf(w, d).overall).sort((a, b) => a - b);
  const ovr = overallOf(dc.player.attrs);
  const below = all.filter((v) => v < ovr).length;
  return { overall: ovr, weakest: all[0] ?? 0, median: all[Math.floor(all.length / 2)] ?? 0, pct: all.length ? Math.round((below / all.length) * 100) : 0 };
}
