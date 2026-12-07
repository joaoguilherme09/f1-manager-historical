// Testes das ordens de equipe: efeitos na corrida e imprevisibilidade.
import { createCareer } from '../src/engine/career';
import { teamDrivers } from '../src/engine/people';
import { initRace, stepLap } from '../src/engine/race';
import { emptyOrders, orderDefend, orderSwap, ordersOf, setHold, setPitPriority } from '../src/engine/teamOrders';
import type { Career, RaceState } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };

const T = 'mclaren';
const base = createCareer({ name: 't', year: 2010, teamId: T, difficulty: 'realista', simMode: 'hibrido', slot: 't' });
const baseJson = JSON.stringify(base);
const [A, B] = teamDrivers(base, T);
const others = base.teamOrder.filter((t) => t !== T).flatMap((t) => teamDrivers(base, t));
const N = 60;

function setup(seed: number, grid = [A, B, ...others], laps = 30): { c: Career; race: RaceState } {
  const c = JSON.parse(baseJson) as Career;
  const race = initRace(c, 0, { grid, kind: 'race', laps, rainChance: 0, seed });
  return { c, race };
}
const pos = (r: RaceState, d: string) => r.order.indexOf(d);
function run(c: Career, r: RaceState, until = r.totalLaps, each?: (lap: number) => void) {
  while (!r.finished && r.lap < until) { r.pausedFor = null; stepLap(c, r); each?.(r.lap); }
}
const car = (r: RaceState, d: string) => r.cars.find((x) => x.d === d)!;

// 1) Ordens desligadas não mudam nada na simulação
for (let s = 1; s <= 10; s++) {
  const x = setup(s), y = setup(s);
  y.race.orders = emptyOrders();
  run(x.c, x.race); run(y.c, y.race);
  assert(x.race.order.join() === y.race.order.join() && x.race.cars.every((cc, i) => cc.cum === y.race.cars[i].cum), `seed ${s}: ordens desligadas alteraram a corrida`);
}

// cenários válidos: após a 1ª volta, `back` logo atrás de `front`, ambos na pista e sem SC
const adjacent = (r: RaceState, front: string, back: string) =>
  !r.sc && car(r, front).status === 'run' && car(r, back).status === 'run' && pos(r, back) === pos(r, front) + 1;

// 2) Manter posições: o companheiro mais rápido fica atrás (na maior parte das voltas)
let behindFree = 0, behindHold = 0, rebels = 0, cases = 0;
for (let s = 1; s <= N * 2; s++) {
  const probe = setup(s);
  car(probe.race, B).pace -= 1.2;
  run(probe.c, probe.race, 1);
  if (!adjacent(probe.race, A, B)) continue;
  cases++;
  for (const hold of [false, true]) {
    const { c, race } = setup(s);
    car(race, B).pace -= 1.2;
    c.drivers[B].morale = 30;
    run(c, race, 1);
    if (hold) assert(!setHold(race, true), 'aceita manter posições');
    let behind = 0;
    run(c, race, 20, () => { if (car(race, A).status === 'run' && car(race, B).status === 'run' && pos(race, B) > pos(race, A)) behind++; });
    if (hold) { behindHold += behind; if (race.orders?.rebel) rebels++; } else behindFree += behind;
  }
}
assert(cases >= 10, `poucos cenários válidos (${cases})`);
assert(behindHold > behindFree * 1.1, `manter posições deveria segurar o mais rápido (hold ${behindHold} x livre ${behindFree})`);
assert(rebels > 0 && rebels < cases, `rebeldia deveria ser possível mas não certa (${rebels}/${cases})`);
console.log(`manter posições (${cases} cenários): voltas atrás ${behindHold} (livre ${behindFree}), rebeldes ${rebels}`);

// 3) Inverter posições: B passa A logo após a ordem
let swapped = 0, swappedFree = 0, swapCases = 0;
for (let s = 1; s <= N * 2; s++) {
  // uso típico: quem vem atrás está um pouco mais rápido, mas não o bastante para passar sozinho
  const probe = setup(s);
  car(probe.race, B).pace -= 0.4;
  run(probe.c, probe.race, 2);
  if (!adjacent(probe.race, A, B)) continue;
  swapCases++;
  for (const order of [false, true]) {
    const { c, race } = setup(s);
    car(race, B).pace -= 0.4;
    run(c, race, 2);
    if (order) assert(!orderSwap(race, A), 'aceita a troca');
    run(c, race, 8);
    const ok = pos(race, B) < pos(race, A);
    if (order) swapped += +ok; else swappedFree += +ok;
  }
}
assert(swapped >= swapCases * 0.5 && swapped > swappedFree + swapCases * 0.2, `troca deveria inverter as posições (${swapped}/${swapCases}, sem ordem ${swappedFree})`);
console.log(`inverter posições (${swapCases} cenários): B à frente em ${swapped} (sem ordem ${swappedFree})`);
{
  const { race } = setup(1);
  assert(orderSwap(race, B), 'não pede para ceder quem já está atrás');
  assert(orderDefend(race, A), 'não protege estando à frente');
}

// 4) Prioridade de box: sem parada dupla dos dois carros na mesma volta
let doubleFree = 0, doublePrio = 0, prioFirst = 0, prioStops = 0;
for (let s = 1; s <= N; s++) {
  for (const prio of [false, true]) {
    const { c, race } = setup(s, [A, B, ...others], 50);
    if (prio) setPitPriority(race, B);
    run(c, race, race.totalLaps, () => {
      const a = car(race, A), b = car(race, B);
      if (a.inPitThisLap && b.inPitThisLap) { if (prio) doublePrio++; else doubleFree++; }
    });
    if (prio) { prioStops += car(race, B).stops; prioFirst += +(car(race, B).stops > 0); }
  }
}
assert(doublePrio <= 2 && doublePrio <= doubleFree, `prioridade deveria evitar paradas duplas (${doublePrio} x ${doubleFree})`);
assert(prioFirst > N * 0.8, 'piloto prioritário continua parando normalmente');
console.log(`prioridade de box: paradas duplas ${doublePrio} (sem ordem ${doubleFree}), paradas do prioritário ${prioStops}`);

// 5) Proteger: o escudeiro segura um rival mais rápido por mais tempo
const R = others[0];
let heldFree = 0, heldDef = 0, defCases = 0;
const defGrid = [A, B, R, ...others.slice(1)];
for (let s = 1; s <= N * 2; s++) {
  const probe = setup(s, defGrid);
  car(probe.race, R).pace -= 0.8;
  run(probe.c, probe.race, 1);
  if (!adjacent(probe.race, A, B) || !adjacent(probe.race, B, R)) continue;
  defCases++;
  for (const def of [false, true]) {
    const { c, race } = setup(s, defGrid);
    car(race, R).pace -= 0.8;
    run(c, race, 1);
    if (def) assert(!orderDefend(race, B), 'aceita proteger');
    let held = 0;
    run(c, race, 7, () => { if (pos(race, R) > pos(race, B)) held++; });
    if (def) heldDef += held; else heldFree += held;
  }
}
assert(defCases >= 5, `poucos cenários de proteção (${defCases})`);
assert(heldDef > heldFree, `proteção deveria segurar o rival (${heldDef} x ${heldFree})`);
console.log(`proteger posição (${defCases} cenários): voltas segurando o rival ${heldDef} (sem ordem ${heldFree})`);

// 6) Rádio e limpeza das ordens quando um carro abandona
{
  const { c, race } = setup(3);
  setHold(race, true); setPitPriority(race, A);
  assert(race.events.filter((e) => e.type === 'radio').length >= 2, 'ordens geram mensagens de rádio');
  orderSwap(race, A);
  car(race, B).status = 'dnf';
  run(c, race, race.lap + 1);
  const o = ordersOf(race);
  assert(!o.swap && !o.defend && o.fight === 'free', 'ordens canceladas com um carro fora');
  assert(setHold(race, true), 'sem os dois carros não há ordens');
}

console.log(failures ? `${failures} FALHA(S)` : 'TESTES DAS ORDENS DE EQUIPE PASSARAM');
process.exit(failures ? 1 : 0);
