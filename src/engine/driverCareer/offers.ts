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
