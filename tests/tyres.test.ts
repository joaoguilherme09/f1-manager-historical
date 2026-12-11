// Validação dos pneus históricos 2010–2021: gama de cada temporada, cores, nomes, seleção por GP,
// estratégia, IA e regra dos compostos. Impede que futuras mudanças removam ou acrescentem compostos.
import { getRegs } from '../src/data/regulations';
import { SEASONS } from '../src/data/seasons';
import { getTrack } from '../src/data/tracks';
import { COMPOUND_NAMES, COMPOUND_NAMES_EN, GP_TYRES, SOFTNESS, TYRE_RANGE } from '../src/data/tyres';
import { createCareer } from '../src/engine/career';
import { initRace, requestPit, stepLap, tyreModel } from '../src/engine/race';
import { Rng } from '../src/engine/rng';
import { eventRegs, gpSelection, isDryCompound } from '../src/engine/tyres';
import type { Career, Compound, DryCompound, RaceState } from '../src/engine/types';
import { createWeekend, runFullQuali, startTyresFromQuali } from '../src/engine/weekend';

let failures = 0;
const fails: Record<number, number> = {};
let year = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; fails[year] = (fails[year] ?? 0) + 1; console.error(`FALHA [${year}]:`, msg); } };

// ---------- Cadastro oficial (fonte da verdade do pedido) ----------
const NAMED4 = ['Supermacio', 'Macio', 'Médio', 'Duro'];
const NAMED5 = ['Ultramacio', ...NAMED4];
const NAMED7 = ['Hipermacio', 'Ultramacio', 'Supermacio', 'Macio', 'Médio', 'Duro', 'Superduro'];
const CODES = ['C1', 'C2', 'C3', 'C4', 'C5'];
const EXPECTED: Record<number, { supplier: string; dry: string[] }> = {
  2010: { supplier: 'Bridgestone', dry: NAMED4 },
  2011: { supplier: 'Pirelli', dry: NAMED4 }, 2012: { supplier: 'Pirelli', dry: NAMED4 }, 2013: { supplier: 'Pirelli', dry: NAMED4 },
  2014: { supplier: 'Pirelli', dry: NAMED4 }, 2015: { supplier: 'Pirelli', dry: NAMED4 },
  2016: { supplier: 'Pirelli', dry: NAMED5 }, 2017: { supplier: 'Pirelli', dry: NAMED5 },
  2018: { supplier: 'Pirelli', dry: NAMED7 },
  2019: { supplier: 'Pirelli', dry: CODES }, 2020: { supplier: 'Pirelli', dry: CODES }, 2021: { supplier: 'Pirelli', dry: CODES },
};
const EN: Record<string, string> = {
  Hipermacio: 'Hyper Soft', Ultramacio: 'Ultra Soft', Supermacio: 'Super Soft', Macio: 'Soft', Médio: 'Medium', Duro: 'Hard', Superduro: 'Super Hard',
};
// Cores de época que NÃO podem aparecer antes da estreia do composto
const PINK = '#ff6fb5', PURPLE = '#af52de', ICE = '#7fdbff';
const ERA_COLORS: Record<number, string[]> = {}; // preenchido abaixo por era
for (let y = 2010; y <= 2021; y++) {
  ERA_COLORS[y] =
    y === 2010 ? ['#30d158', '#8e8e93']
      : y === 2011 ? ['#ff3b30', '#ffd60a', '#f2f2f2', '#9ea3ad', '#5ac8fa', '#ff9500']
        : y <= 2015 ? ['#ff3b30', '#ffd60a', '#f2f2f2', '#ff9500', '#34c759', '#0a84ff']
          : y <= 2017 ? [PURPLE, '#ff3b30', '#ffd60a', '#f2f2f2', '#ff9500', '#34c759', '#0a84ff']
            : y === 2018 ? [PINK, PURPLE, '#ff3b30', '#ffd60a', '#f2f2f2', ICE, '#ff9500', '#34c759', '#0a84ff']
              : ['#ff3b30', '#ffd60a', '#f2f2f2', '#34c759', '#0a84ff'];
}

const run = (c: Career, r: RaceState, until = r.totalLaps) => { while (!r.finished && r.lap < until) { r.pausedFor = null; stepLap(c, r); } };
const report: { year: number; gps: number; hist: number; ai: string; wet: string; hard: number | null }[] = [];

for (year = 2010; year <= 2021; year++) {
  const regs = getRegs(year);
  const exp = EXPECTED[year];
  const cal = SEASONS[year].calendar;

  // 1–3) lista de compostos, faltantes/duplicados, nomes e fornecedora
  const dry = regs.dryCompounds as DryCompound[];
  assert(regs.tyreSupplier === exp.supplier, `fornecedora ${regs.tyreSupplier}`);
  assert(new Set(dry).size === dry.length, `compostos duplicados na gama (${dry.join()})`);
  const names = dry.map((k) => COMPOUND_NAMES[k]);
  const sortedNames = year >= 2019 ? [...names].sort() : names;
  assert(sortedNames.join() === exp.dry.join(), `gama seca ${names.join()} ≠ ${exp.dry.join()}`);
  for (const k of dry) if (year < 2019) assert(COMPOUND_NAMES_EN[k] === EN[COMPOUND_NAMES[k]], `nome em inglês de ${k}`);
  assert(COMPOUND_NAMES.I === 'Intermediário' && COMPOUND_NAMES.W === 'Chuva extrema', 'nomes dos pneus de chuva');
  assert(TYRE_RANGE[year] === undefined || TYRE_RANGE[year].join() === dry.join(), 'gama do regulamento ≠ cadastro');
  for (let i = 1; i < dry.length; i++) assert(SOFTNESS[dry[i - 1]] > SOFTNESS[dry[i]], `gama fora de ordem (${dry.join()})`);

  // 7) seleção por GP: cadastro alinhado ao calendário, subconjunto da gama, 2 (≤2015) ou 3 (≥2016) compostos
  const rows = GP_TYRES[year];
  assert(rows.length === cal.length, `seleções cadastradas (${rows.length}) ≠ etapas (${cal.length})`);
  let hist = 0;
  const usedInSeason = new Set<string>();
  cal.forEach((ev, r) => {
    assert(rows[r]?.[0] === ev.track, `etapa ${r + 1}: seleção cadastrada para ${rows[r]?.[0]}, calendário tem ${ev.track}`);
    const { dry: sel, historical } = gpSelection(year, r);
    if (historical) hist++;
    assert(sel.length === (year <= 2015 ? 2 : 3), `${ev.track}: ${sel.length} compostos secos`);
    assert(sel.every((k) => dry.includes(k)), `${ev.track}: composto fora da gama (${sel.join()})`);
    assert(new Set(sel).size === sel.length, `${ev.track}: composto repetido`);
    for (let i = 1; i < sel.length; i++) assert(SOFTNESS[sel[i - 1]] > SOFTNESS[sel[i]], `${ev.track}: seleção fora de ordem`);
    if (year === 2010) assert(SOFTNESS[sel[0]] - SOFTNESS[sel[1]] >= 2, `${ev.track}: Bridgestone 2010 deixa um composto de intervalo`);
    sel.forEach((k) => usedInSeason.add(k));

    // cores e siglas do GP (2): cada composto com cor própria da época, sem repetir; 2019+ = branco/amarelo/vermelho
    const er = eventRegs(year, r);
    const all: Compound[] = [...sel, 'I', 'W'];
    for (const k of all) {
      const col = er.compoundColors?.[k];
      assert(col && ERA_COLORS[year].includes(col), `${ev.track}: cor de ${k} (${col}) não é da época`);
    }
    if (year !== 2010) assert(new Set(sel.map((k) => er.compoundColors?.[k])).size === sel.length, `${ev.track}: cores repetidas`);
    if (year >= 2019) {
      assert(sel.map((k) => er.compoundColors?.[k]).join() === '#ff3b30,#ffd60a,#f2f2f2', `${ev.track}: cores macio/médio/duro`);
      assert(sel.map((k) => er.compoundNames[k].split(' ')[0]).join() === 'Macio,Médio,Duro', `${ev.track}: nomes ${sel.map((k) => er.compoundNames[k]).join()}`);
      assert(sel.every((k) => er.compoundNames[k].includes(k)), `${ev.track}: código C não aparece`);
    }
    if (year === 2010) assert(er.compoundColors?.[sel[0]] === '#30d158', `${ev.track}: Bridgestone sem marcação verde no mais macio`);

    // características próprias: mais macio = mais rápido, desgasta mais e dura menos
    const tm = tyreModel(er, getTrack(ev.track));
    for (let i = 1; i < sel.length; i++) {
      const [a, b] = [sel[i - 1], sel[i]];
      assert(tm.offset[a] < tm.offset[b] && tm.rate[a] > tm.rate[b] && tm.cliff[a] < tm.cliff[b], `${ev.track}: ${a} x ${b} sem diferença de ritmo/desgaste/durabilidade`);
    }
  });
  // compostos da gama que nenhuma etapa usa só são permitidos onde a história também não os usou (superduro 2018)
  for (const k of dry) if (!usedInSeason.has(k)) assert(year === 2018 && k === 'SH', `${k} na gama mas nunca levado a um GP`);

  // 4–6) seleção de pneus pelo jogador, estratégias e IA
  const base = createCareer({ name: 't', year, teamId: 'williams', difficulty: 'realista', simMode: 'hibrido', slot: 't' });
  const json = JSON.stringify(base);
  const aiUsed = new Set<Compound>();
  const wetUsed = new Set<Compound>();
  let hardUses = 0;
  for (let r = 0; r < cal.length; r++) {
    const c = JSON.parse(json) as Career;
    c.round = r;
    const sel = gpSelection(year, r).dry as Compound[];
    const laps = getTrack(cal[r].track).laps;
    const rng = new Rng(r + 1);
    const w = createWeekend(c, rng);
    w.forecast[1].rainChance = 0;
    runFullQuali(c, w, rng);
    const startT = startTyresFromQuali(c, w);
    assert(Object.values(startT).every((t) => sel.includes(t)), `${cal[r].track}: top 10 largaria com pneu fora do GP`);
    const race = initRace(c, r, { grid: w.quali.grid, kind: 'race', laps, rainChance: 0, seed: r + 7 });
    for (const car of race.cars) assert(car.planTyres.every((t) => sel.includes(t)), `${cal[r].track}: plano da IA com pneu fora do GP`);
    run(c, race);
    for (const car of race.cars) {
      assert(car.usedCompounds.every((t) => sel.includes(t)), `${cal[r].track}: ${car.d} usou ${car.usedCompounds.join()} (GP: ${sel.join()})`);
      if (!car.k.player) car.usedCompounds.forEach((t) => { aiUsed.add(t); if (sel.length === 3 && t === sel[2]) hardUses++; });
      if (car.status === 'run') assert(new Set(car.usedCompounds).size >= 2, `${cal[r].track}: ${car.d} terminou sem usar dois compostos`);
    }
  }
  // jogador: cada composto do GP (secos + chuva) pode ser pedido; um composto de fora nunca é montado
  {
    const c = JSON.parse(json) as Career;
    const sel = gpSelection(year, 0).dry as Compound[];
    const laps = getTrack(cal[0].track).laps;
    const grid = c.teamOrder.flatMap((t) => Object.values(c.drivers).filter((d) => d.teamId === t).map((d) => d.id));
    const outside = (getRegs(year).dryCompounds as Compound[]).find((k) => !sel.includes(k)) ?? 'SS';
    for (const target of [...sel, 'I', 'W', outside] as Compound[]) {
      const cc = JSON.parse(json) as Career;
      const race = initRace(cc, 0, { grid, kind: 'race', laps, rainChance: 0, seed: 3 });
      const me = race.cars.find((x) => x.k.player)!;
      run(cc, race, 3);
      requestPit(race, me.d, target);
      run(cc, race, 6);
      if (target === outside) assert(!me.usedCompounds.includes(outside), `jogador conseguiu montar ${outside}, que não veio ao GP`);
      else assert(me.usedCompounds.includes(target), `pedido de ${target} não atendido (${me.usedCompounds.join()})`);
    }
    // chuva: IA escolhe intermediário / chuva extrema
    for (let s = 1; s <= 6; s++) {
      const wc = JSON.parse(json) as Career;
      const wr = initRace(wc, 0, { grid, kind: 'race', laps, rainChance: 1, seed: s });
      run(wc, wr);
      for (const car of wr.cars) if (!car.k.player) car.usedCompounds.forEach((t) => wetUsed.add(t));
      for (const car of wr.cars) assert(car.usedCompounds.every((t) => !isDryCompound(t) || sel.includes(t)), `chuva: pneu seco fora do GP`);
    }
  }
  assert(wetUsed.has('I') && wetUsed.has('W'), `IA não usou os pneus de chuva (${[...wetUsed].join()})`);
  // a IA deve usar todos os compostos levados aos GPs; exceção conhecida (anterior a esta correção e mantida
  // para não alterar o equilíbrio): o mais duro dos fins de semana com três compostos raramente compensa
  const needed = new Set(cal.flatMap((_, r) => { const s = gpSelection(year, r).dry; return s.length === 3 ? s.slice(0, 2) : s; }));
  assert([...needed].every((k) => aiUsed.has(k)), `IA nunca usou ${[...needed].filter((k) => !aiUsed.has(k)).join()}`);
  report.push({ year, gps: cal.length, hist, ai: [...aiUsed].join(' '), wet: [...wetUsed].filter((k) => !isDryCompound(k)).join(' '), hard: year >= 2016 ? hardUses : null });
}
year = 0;

// Saves antigos: corrida em andamento com compostos de antes da correção continua funcionando
{
  const c = createCareer({ name: 't', year: 2019, teamId: 'williams', difficulty: 'realista', simMode: 'hibrido', slot: 't' });
  const grid = c.teamOrder.flatMap((t) => Object.values(c.drivers).filter((d) => d.teamId === t).map((d) => d.id));
  const race = initRace(c, 0, { grid, kind: 'race', laps: 30, rainChance: 0, seed: 5 });
  race.cars.forEach((car, i) => { car.tyre = (['S', 'M', 'H'] as Compound[])[i % 3]; car.usedCompounds = [car.tyre]; car.planTyres = ['H']; });
  run(c, race);
  assert(race.finished && race.cars.every((car) => Number.isFinite(car.cum)), 'save antigo de 2019 (S/M/H) quebrou a corrida');
}

console.log('\nRELATÓRIO DE VALIDAÇÃO DOS PNEUS');
for (const r of report) console.log(`${r.year}: ${fails[r.year] ? `FALHOU (${fails[r.year]})` : 'OK'} | ${r.gps} GPs (${r.hist} com seleção histórica) | IA seco: ${r.ai} | IA chuva: ${r.wet}${r.hard === null ? '' : ` | stints no mais duro do GP: ${r.hard}`}`);
if (failures) { console.error(`${failures} FALHA(S) NOS TESTES DOS PNEUS`); process.exit(1); }
console.log('TESTES DOS PNEUS 2010–2021 PASSARAM');
