// Testes do piloto criado e do piloto reserva.
import { DRIVERS, registerCustomDrivers } from '../src/data/drivers';
import { SEASONS, YEARS } from '../src/data/seasons';
import { closeSeason, createCareer, promoteReserve, promotionSalary, raceFinance, releaseDriver, signDriver, signReserve, startNextSeason } from '../src/engine/career';
import { validateCustomDriver, type CustomDriverInput } from '../src/engine/customDriver';
import { beginWeekend, simulateWeekend } from '../src/engine/flow';
import { driverRatings, freeAgents, ratingsOf, reserveDriver, teamDrivers } from '../src/engine/people';
import { getTalk, marketValue, offerTransfer } from '../src/engine/transfer';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };
const input = (p: Partial<CustomDriverInput> = {}): CustomDriverInput => ({ name: 'Zé Ávila', nat: '🇧🇷', age: 20, overall: 75, potential: 90, teamId: 'williams', ...p });
const mk = (p: Partial<CustomDriverInput> = {}, year = 2010, teamId = 'williams') =>
  createCareer({ name: 't', year, teamId, difficulty: 'facil', simMode: 'rapido', slot: 't', customDriver: input(p) });
const ID = 'custom1', W = 'williams';

// validação
assert(!validateCustomDriver(input()), 'entrada válida');
for (const bad of [{ name: ' ' }, { age: 17 }, { age: 41 }, { overall: 100 }, { potential: 70 }]) assert(validateCustomDriver(input(bad)), `deveria recusar ${JSON.stringify(bad)}`);

// criação: livre ou reserva de qualquer equipe, em todos os anos
for (const y of YEARS) for (const t of [null, ...SEASONS[y].teams.map((x) => x.id)]) {
  const c = mk({ teamId: t }, y, SEASONS[y].teams[0].id);
  assert(ratingsOf(c, ID).overall === 75 && c.year - DRIVERS[ID].born === 20, `${y}: overall e idade iniciais`);
  if (t) assert(reserveDriver(c, t) === ID && !freeAgents(c).includes(ID) && teamDrivers(c, t).length === 2, `${y}: reserva da ${t}`);
  else assert(freeAgents(c).includes(ID), `${y}: livre no mercado`);
}
// evolução
for (const age of [18, 20, 27, 35]) {
  mk({ age });
  let prev = 0;
  for (let y = 2010; y <= 2021 && y - 2010 + age <= 33; y++) {
    const o = driverRatings(DRIVERS[ID], y).overall;
    assert(o >= prev && o <= 90, `evolução com ${age} anos em ${y}: ${o}`);
    prev = o;
  }
}
mk(); assert(driverRatings(DRIVERS[ID], 2018).overall === 90, 'chega ao potencial aos 28');
// o registro é restaurado a partir do save
{
  const c = JSON.parse(JSON.stringify(mk()));
  createCareer({ name: 'x', year: 2010, teamId: W, difficulty: 'facil', simMode: 'rapido', slot: 'x' });
  assert(!DRIVERS[ID], 'carreira sem piloto criado não herda o de outra');
  registerCustomDrivers(c.customDrivers);
  assert(DRIVERS[ID]?.name === 'Zé Ávila' && DRIVERS[ID].code === 'AVI', 'registro restaurado do save');
}
// promoção
{
  const c = mk();
  const [a, b] = teamDrivers(c, W);
  assert(!promoteReserve(c, 'vettel').ok, 'só aceita titular da equipe');
  assert(!promoteReserve(c, null).ok, 'sem vaga é preciso escolher um titular');
  c.teams[W].engineUses[a] = 5;
  const sal = promotionSalary(c, ID);
  assert(promoteReserve(c, a).ok, 'promove');
  assert(reserveDriver(c, W) === a && c.drivers[a].teamId === null, 'titular vira reserva');
  assert(teamDrivers(c, W).sort().join() === [b, ID].sort().join(), 'nova dupla');
  assert(c.drivers[ID].salary === sal && c.teams[W].engineUses[ID] === 5, 'salário e motores');
  assert(!simulateWeekend(c), 'corre o GP');
  const race = c.results[0].race.map((x) => x.d);
  assert(race.includes(ID) && !race.includes(a), 'quem corre é o promovido');
  beginWeekend(c);
  assert(!promoteReserve(c, b).ok, 'bloqueado durante o fim de semana');
}
// vaga aberta, dispensa, contratação, renovação e custo
{
  const c = mk();
  const before = raceFinance(c, c.teams[W]).items.drivers;
  c.drivers[ID].salary = 19 * 10;
  assert(raceFinance(c, c.teams[W]).items.drivers > before, 'salário do reserva é pago');
  c.drivers[ID].salary = 0.3;
  assert(!releaseDriver(c, ID) && !reserveDriver(c, W) && freeAgents(c).includes(ID), 'dispensa');
  assert(signReserve(c, ID, 20, 1).ok && reserveDriver(c, W) === ID, 'contrata livre como reserva');
  assert(!signReserve(c, freeAgents(c)[0], 50, 1).ok, 'um reserva por equipe');
  assert(signDriver(c, ID, 20, 2, 'next').ok && c.drivers[ID].contractEnd === 2012 && reserveDriver(c, W) === ID, 'renova como reserva');
  releaseDriver(c, teamDrivers(c, W)[0]);
  assert(promoteReserve(c, null).ok && teamDrivers(c, W).length === 2 && !reserveDriver(c, W), 'ocupa a vaga');
}
{
  const c = mk();
  c.teams[W].balance = -10;
  assert(signDriver(c, ID, 20, 1, 'next').ok, 'renova mesmo com saldo negativo');
}
// reserva de rival exige taxa
{
  const c = mk({ teamId: 'ferrari' });
  c.teams[W].balance = 500;
  releaseDriver(c, teamDrivers(c, W)[0]);
  assert(marketValue(c, ID, 'now').value > 0 && !signDriver(c, ID, 50, 1, 'now').ok, 'exige taxa');
  offerTransfer(c, ID, getTalk(c, ID, 'now')!.ask, 'now');
  assert(signDriver(c, ID, 50, 1, 'now').ok && c.drivers[ID].teamId === W && !reserveDriver(c, 'ferrari'), 'contrata após a taxa');
}
// temporadas completas, com o piloto em vários lugares
for (const teamId of [W, 'ferrari', 'hrt', null]) {
  const c = mk({ teamId, age: 20, overall: 72, potential: 97 });
  for (;;) {
    for (const t of c.teamOrder) assert(teamDrivers(c, t).length === 2, `${c.year} ${t}: ${teamDrivers(c, t).length} titulares`);
    for (const st of Object.values(c.drivers)) assert(!(st.teamId && st.reserveOf), `${c.year} ${st.id}: titular e reserva`);
    if (teamId === W && c.year < 2021 && [c.drivers[ID].teamId, c.drivers[ID].reserveOf].includes(W)) {
      assert(signDriver(c, ID, 200, 1, 'next').ok, `${c.year}: renovação do reserva`);
      if (c.year === 2014) promoteReserve(c, teamDrivers(c, W)[0]);
    }
    let guard = 0;
    while (c.phase === 'season' && guard++ < 30) { const e = simulateWeekend(c); if (e) { assert(false, e); break; } }
    const reserve = reserveDriver(c, W);
    closeSeason(c);
    if (c.phase === 'finished') break;
    const keep = reserve && c.drivers[reserve].contractEnd > c.year;
    startNextSeason(c, c.phase === 'jobMarket' ? c.jobOffers![0] : undefined);
    // o reserva também pode virar titular se a dupla histórica deixar uma vaga
    if (keep && c.playerTeamId === W) assert([c.drivers[reserve].teamId, c.drivers[reserve].reserveOf].includes(W), `${c.year}: reserva com contrato permanece`);
  }
  assert(ratingsOf(c, ID).overall <= 97, 'nunca passa do potencial');
  assert(c.drivers[ID].career.starts > 0, `${teamId ?? 'livre'}: piloto criado nunca correu`);
  console.log(`${teamId ?? 'livre'}: overall final ${ratingsOf(c, ID).overall}, ${c.drivers[ID].career.starts} GPs, equipe ${c.drivers[ID].teamId ?? c.drivers[ID].reserveOf ?? '—'}`);
}
console.log(failures ? `${failures} FALHA(S)` : 'TESTES DO PILOTO RESERVA PASSARAM');
process.exit(failures ? 1 : 0);
