// Testes dos pneus da temporada 2011: seis compostos (SS, S, M, H, I, W) sem mexer nas demais temporadas.
import { getRegs, REGS } from '../src/data/regulations';
import { getTrack } from '../src/data/tracks';
import { createCareer } from '../src/engine/career';
import { initRace, requestPit, stepLap, tyreModel } from '../src/engine/race';
import { Rng } from '../src/engine/rng';
import type { Career, Compound, RaceState } from '../src/engine/types';
import { createWeekend, runFullQuali, startTyresFromQuali } from '../src/engine/weekend';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };

const career = (year: number) => createCareer({ name: 't', year, teamId: 'williams', difficulty: 'realista', simMode: 'hibrido', slot: 't' });
const run = (c: Career, r: RaceState, until = r.totalLaps, each?: () => void) => {
  while (!r.finished && r.lap < until) { r.pausedFor = null; stepLap(c, r); each?.(); }
};

// 1) Os seis compostos aparecem na gama de 2011
const r11 = getRegs(2011);
assert(r11.dryCompounds.join() === 'SS,S,M,H', `2011: compostos secos ${r11.dryCompounds.join()}`);
const six: Compound[] = [...r11.dryCompounds, 'I', 'W'];
const expectedNames: Record<string, string> = { SS: 'Supermacio', S: 'Macio', M: 'Médio', H: 'Duro', I: 'Intermediário', W: 'Chuva extrema' };
for (const k of six) assert(r11.compoundNames[k] === expectedNames[k], `2011: nome de ${k} = ${r11.compoundNames[k]}`);
const dryColors = r11.dryCompounds.map((k) => r11.compoundColors?.[k]);
assert(dryColors.every(Boolean) && new Set(dryColors).size === 4, `2011: cores dos secos repetidas ou ausentes (${dryColors.join()})`);

// 2) Demais temporadas intactas
for (const y of Object.keys(REGS).map(Number).filter((y) => y !== 2011)) {
  const r = getRegs(y);
  const exp = y >= 2016 ? 'S,M,H' : 'S,H';
  assert(r.dryCompounds.join() === exp, `${y}: compostos secos mudaram (${r.dryCompounds.join()})`);
  assert(!r.compoundColors, `${y}: ganhou cores próprias`);
  assert(r.compoundNames.S === (y >= 2016 ? 'Macio' : 'Opção (macio)'), `${y}: nome do macio mudou`);
}

// 3) Características individuais: SS mais rápido, mas degrada mais e dura menos
for (const tr of career(2011).calendar.map((e) => getTrack(e.track))) {
  const tm = tyreModel(r11, tr);
  const [ss, s, m, h] = ['SS', 'S', 'M', 'H'] as Compound[];
  assert(tm.offset[ss] < tm.offset[s] && tm.offset[s] < tm.offset[m] && tm.offset[m] < tm.offset[h], `${tr.id}: ordem de ritmo`);
  assert(tm.rate[ss] > tm.rate[s] && tm.rate[s] > tm.rate[m] && tm.rate[m] > tm.rate[h], `${tr.id}: ordem de desgaste`);
  assert(tm.cliff[ss] < tm.cliff[s] && tm.cliff[s] < tm.cliff[m] && tm.cliff[m] < tm.cliff[h], `${tr.id}: ordem de durabilidade`);
}

// 4) Jogador consegue colocar cada um dos seis compostos na estratégia de corrida
const base11 = career(2011);
const json11 = JSON.stringify(base11);
const ev = base11.calendar[0];
const laps = getTrack(ev.track).laps;
const grid = base11.teamOrder.flatMap((t) => Object.values(base11.drivers).filter((d) => d.teamId === t).map((d) => d.id));
for (const target of six) {
  const c = JSON.parse(json11) as Career;
  const race = initRace(c, 0, { grid, kind: 'race', laps, rainChance: 0, seed: 7 });
  const me = race.cars.find((x) => x.k.player)!;
  run(c, race, 3);
  requestPit(race, me.d, target);
  run(c, race, 6);
  assert(me.usedCompounds.includes(target), `pedido de ${target} não foi atendido (usados: ${me.usedCompounds.join()})`);
}

// 5) IA usa os quatro secos em corrida seca e os de chuva quando chove
const aiUsed = new Set<Compound>();
const wetUsed = new Set<Compound>();
for (let s = 1; s <= 40; s++) {
  const c = JSON.parse(json11) as Career;
  const rng = new Rng(s);
  const w = createWeekend(c, rng);
  w.forecast[1].rainChance = 0;
  runFullQuali(c, w, rng);
  const race = initRace(c, 0, { grid, kind: 'race', laps, rainChance: 0, seed: s, startTyres: startTyresFromQuali(c, w) });
  run(c, race);
  for (const car of race.cars) if (!car.k.player) car.usedCompounds.forEach((u) => aiUsed.add(u));
  const okRule = race.cars.filter((x) => x.status === 'run').every((x) => new Set(x.usedCompounds).size >= 2);
  assert(okRule, `seed ${s}: alguém terminou sem usar dois compostos secos`);
  const wet = JSON.parse(json11) as Career;
  const wr = initRace(wet, 0, { grid, kind: 'race', laps, rainChance: 1, seed: s });
  run(wet, wr);
  for (const car of wr.cars) if (!car.k.player) car.usedCompounds.forEach((u) => wetUsed.add(u));
}
for (const k of ['SS', 'S', 'M', 'H'] as Compound[]) assert(aiUsed.has(k), `IA nunca usou ${k} em 2011 (usou ${[...aiUsed].join()})`);
assert(wetUsed.has('I') && wetUsed.has('W'), `IA não usou os pneus de chuva (usou ${[...wetUsed].join()})`);

// 6) Classificação: 2011 no supermacio, outras temporadas seguem no macio
for (const [y, exp] of [[2011, 'SS'], [2010, 'S'], [2013, 'S']] as const) {
  const c = career(y);
  const rng = new Rng(3);
  const w = createWeekend(c, rng);
  w.forecast[1].rainChance = 0;
  runFullQuali(c, w, rng);
  const tyres = new Set(Object.values(startTyresFromQuali(c, w)));
  assert(tyres.size === 1 && tyres.has(exp), `${y}: top 10 larga com ${[...tyres].join()} (esperado ${exp})`);
}

console.log(`IA 2011 (seco): ${[...aiUsed].join(', ')} | IA 2011 (chuva): ${[...wetUsed].join(', ')}`);
if (failures) { console.error(`${failures} FALHA(S) NOS TESTES DOS PNEUS DE 2011`); process.exit(1); }
console.log('TESTES DOS PNEUS DE 2011 PASSARAM');
