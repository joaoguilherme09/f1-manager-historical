// Teste de integração do motor: simula carreiras completas e valida invariantes.
import { DRIVERS } from '../src/data/drivers';
import { SEASONS, YEARS } from '../src/data/seasons';
import { closeSeason, createCareer, standings, startNextSeason } from '../src/engine/career';
import { simulateWeekend } from '../src/engine/flow';
import { teamDrivers } from '../src/engine/people';
import type { Career } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };

function checkSeason(c: Career) {
  for (const t of c.teamOrder) assert(teamDrivers(c, t).length === 2, `${c.year} ${t} tem ${teamDrivers(c, t).length} pilotos`);
  const seated = Object.values(c.drivers).filter((d) => d.teamId);
  assert(new Set(seated.map((d) => d.id)).size === seated.length, 'piloto duplicado');
}

function runSeason(c: Career, log: boolean) {
  checkSeason(c);
  let guard = 0;
  while (c.phase === 'season' && guard++ < 30) {
    const err = simulateWeekend(c);
    if (err) { assert(false, `erro no fim de semana: ${err}`); break; }
  }
  const st = standings(c);
  const wins = new Map<string, number>();
  c.results.forEach((r) => wins.set(r.race[0].t, (wins.get(r.race[0].t) ?? 0) + 1));
  const dnfRate = c.results.reduce((a, r) => a + r.race.filter((x) => x.status !== 'FIN').length, 0) / c.results.length;
  const stops = c.results.reduce((a, r) => a + r.race.filter((x) => x.status === 'FIN').reduce((s, x) => s + x.stops, 0) / r.race.filter((x) => x.status === 'FIN').length, 0) / c.results.length;
  const sc = c.results.reduce((a, r) => a + r.sc + r.vsc, 0);
  if (log) {
    console.log(`\n${c.year}: campeão ${DRIVERS[st.drivers[0].d].name} (${c.teams[st.drivers[0].t].short}) ${st.drivers[0].pts} pts | construtores: ${st.constructors.slice(0, 4).map((x) => `${c.teams[x.t].short} ${x.pts}`).join(', ')}`);
    console.log(`   vitórias por equipe: ${[...wins].map(([t, n]) => `${c.teams[t].short}:${n}`).join(' ')} | abandonos/GP ${dnfRate.toFixed(1)} | paradas médias ${stops.toFixed(2)} | SC+VSC ${sc}`);
    console.log(`   jogador (${c.teams[c.playerTeamId].short}): P${st.constructors.findIndex((x) => x.t === c.playerTeamId) + 1}, saldo ${c.teams[c.playerTeamId].balance.toFixed(1)} mi, objetivo ${c.board.objective}º, satisfação ${c.board.satisfaction}`);
  }
  assert(c.results.length === SEASONS[c.year].calendar.length, `${c.year}: corridas ${c.results.length}`);
  for (const r of c.results) {
    const pts = r.race.reduce((a, x) => a + x.pts, 0);
    assert(pts > 0, `${c.year} ${r.gp}: sem pontos`);
    assert(new Set(r.race.map((x) => x.d)).size === r.race.length, `${r.gp}: piloto repetido no resultado`);
  }
}

const t0 = Date.now();
const c = createCareer({ name: 'Teste', year: 2010, teamId: 'williams', difficulty: 'realista', simMode: 'rapido', slot: 's1' });
for (;;) {
  runSeason(c, true);
  closeSeason(c);
  if (c.phase === 'finished') break;
  if (c.phase === 'jobMarket') { console.log('   -> mercado de trabalho:', c.pendingMessage); startNextSeason(c, c.jobOffers![0]); }
  else startNextSeason(c);
}
assert(c.history.length === YEARS.length, `histórico com ${c.history.length} temporadas`);
const json = JSON.stringify(c);
console.log(`\nTamanho do save: ${(json.length / 1024).toFixed(0)} KB, tempo: ${((Date.now() - t0) / 1000).toFixed(1)}s`);

// cada ano inicial e cada equipe
for (const y of YEARS) for (const t of SEASONS[y].teams) {
  const cc = createCareer({ name: 'x', year: y, teamId: t.id, difficulty: 'realista', simMode: 'rapido', slot: 'x' });
  checkSeason(cc);
}
console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
