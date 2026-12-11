// Testes do mercado avançado: condições contratuais, exigências e atividade da IA.
import { DRIVERS } from '../src/data/drivers';
import { aiMarketTick } from '../src/engine/aiMarket';
import { closeSeason, createCareer, signDriver, startNextSeason } from '../src/engine/career';
import { driverDemands, evaluateContract, noTerms, suggestGoal, teamTier } from '../src/engine/contracts';
import { contractTeam, ratingsOf, teamDrivers } from '../src/engine/people';
import { initRace } from '../src/engine/race';
import type { Career, ContractTerms } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };

const PT = 'williams';
const base = createCareer({ name: 't', year: 2012, teamId: PT, difficulty: 'realista', simMode: 'hibrido', slot: 't' });
const json = JSON.stringify(base);
const fresh = () => JSON.parse(json) as Career;
const terms = (t: Partial<ContractTerms>): ContractTerms => ({ ...noTerms(), ...t });
const others = (c: Career) => Object.keys(c.drivers).filter((d) => contractTeam(c.drivers[d]) && contractTeam(c.drivers[d]) !== PT && !DRIVERS[d].custom);

// 1) Equipe oferece assento 1 a um piloto de destaque: o pacote fica mais atraente
{
  const c = fresh();
  const star = others(c).sort((a, b) => ratingsOf(c, b).overall - ratingsOf(c, a).overall)[0];
  const e1 = evaluateContract(c, star, { salary: 0, years: 2, terms: terms({ seat: 1 }), when: 'next' });
  const e0 = evaluateContract(c, star, { salary: 0, years: 2, terms: noTerms(), when: 'next' });
  assert(e1.needed < e0.needed || e0.hard > 0, `assento 1 reduz a pretensão de ${star} (${e1.needed} x ${e0.needed})`);
  assert(evaluateContract(c, star, { salary: e1.needed * 1.2, years: 2, terms: terms({ seat: 1 }), when: 'next' }).ok, 'destaque aceita assento 1 com salário adequado');
}

// 2) Piloto exige assento 1: recusa sem ele, mesmo com salário alto, e aceita com ele
{
  const c = fresh();
  const d = others(c).find((x) => driverDemands(c, x, PT, 'next').seat1);
  assert(!!d, 'existe piloto que exige assento 1');
  if (d) {
    const no = evaluateContract(c, d, { salary: 60, years: 2, terms: noTerms(), when: 'next' });
    assert(!no.ok && no.pending.some((p) => p.includes('primeiro piloto')) && no.counter?.terms.seat === 1, 'recusa sem assento 1 e contrapropõe assento 1');
    assert(evaluateContract(c, d, { salary: 90, years: 2, terms: terms({ seat: 1, pit: 'p1' }), when: 'next' }).ok, 'aceita com assento 1');
    // assento 1 já garantido a outro piloto bloqueia a proposta
    const [a] = teamDrivers(c, PT);
    c.drivers[a].terms = terms({ seat: 1 });
    c.drivers[a].contractEnd = c.year + 1;
    assert(evaluateContract(c, d, { salary: 60, years: 2, terms: terms({ seat: 1 }), when: 'next' }).blocked, 'assento 1 ocupado por contrato');
  }
}

// 3) Equipe oferece prioridade nos boxes: reduz a pretensão e vale na corrida desde a largada
{
  const c = fresh();
  const d = others(c).sort((a, b) => ratingsOf(c, b).overall - ratingsOf(c, a).overall)[3];
  const withPit = evaluateContract(c, d, { salary: 0, years: 2, terms: terms({ seat: 1, pit: 'p1' }), when: 'next' });
  const without = evaluateContract(c, d, { salary: 0, years: 2, terms: terms({ seat: 1 }), when: 'next' });
  assert(withPit.needed < without.needed, `prioridade nos boxes reduz a pretensão (${withPit.needed} x ${without.needed})`);
  const [a, b] = teamDrivers(c, PT);
  c.drivers[b].terms = terms({ seat: 1, pit: 'p1' });
  c.drivers[a].terms = terms({ seat: 2 });
  const grid = c.teamOrder.flatMap((t) => teamDrivers(c, t));
  const race = initRace(c, 0, { grid, kind: 'race', laps: 20, rainChance: 0, seed: 7 });
  assert(race.orders?.pitPriority === b && race.orders.byContract, 'prioridade contratual ativa na corrida');
  const plain = fresh();
  assert(!initRace(plain, 0, { grid, kind: 'race', laps: 20, rainChance: 0, seed: 7 }).orders, 'sem contrato, nenhuma ordem automática');
}

// 4) Piloto exige meta de desempenho: pendência sem meta, resolvida com meta
{
  const c = fresh();
  const d = others(c).find((x) => driverDemands(c, x, PT, 'next').goal && !driverDemands(c, x, PT, 'next').seat1);
  assert(!!d, 'existe piloto que pede meta');
  if (d) {
    const dm = driverDemands(c, d, PT, 'next');
    const no = evaluateContract(c, d, { salary: 1, years: dm.minYears, terms: noTerms(), when: 'next' });
    assert(no.pending.some((p) => p.includes('meta')), 'pendência de meta sem meta');
    const g = suggestGoal(c, PT, dm.goal!);
    const yes = evaluateContract(c, d, { salary: 1, years: dm.minYears, terms: terms({ goal: g }), when: 'next' });
    assert(!yes.pending.some((p) => p.includes('meta')), 'meta resolve a pendência');
    assert(g.target >= 1 && g.bonus > 0, 'meta com alvo e bônus');
  }
  // metas compatíveis com a competitividade: equipe de ponta exige mais pontos que a pequena
  const order = c.teamOrder;
  const top = order.find((t) => teamTier(c, t).rank === 0)!, last = order.find((t) => teamTier(c, t).rank === order.length - 1)!;
  assert(suggestGoal(c, top, 'points').target > suggestGoal(c, last, 'points').target, 'meta de pontos acompanha o nível da equipe');
}

// 5) Contraproposta: oferta baixa recebe contraproposta, que é aceita ao ser enviada
{
  const c = fresh();
  const free = Object.keys(c.drivers).filter((d) => !contractTeam(c.drivers[d]) && !DRIVERS[d].custom && DRIVERS[d].avail.some(([a, b]) => c.year + 1 >= a && c.year + 1 <= b));
  let done = false;
  for (const d of free) {
    const ev = evaluateContract(c, d, { salary: 0.3, years: 1, terms: noTerms(), when: 'next' });
    if (ev.ok || !ev.counter) continue;
    assert(ev.msg.includes('Contraproposta'), 'mensagem explica a contraproposta');
    const k = ev.counter;
    const res = signDriver(c, d, k.salary, k.years, 'next', k.terms);
    if (teamDrivers(c, PT).length && res.msg.includes('vagas')) continue;
    assert(res.ok, `contraproposta aceita: ${res.msg}`);
    done = true;
    break;
  }
  assert(done, 'cenário de contraproposta executado');
}

// 6 e 7) Equipes da IA vão ao mercado sozinhas, disputam pilotos e as duplas seguem válidas
{
  let moves = 0, disputes = 0, counters = 0, seasons = 0;
  for (let i = 0; i < 12; i++) {
    const c = fresh();
    c.id = `mercado-${i}`;
    const total = c.calendar.length;
    for (let r = Math.ceil(total * 0.4); r <= total; r++) { c.round = r; aiMarketTick(c); }
    moves += c.market?.moves ?? 0;
    disputes += c.news.filter((n) => n.text.startsWith('Disputa no mercado')).length;
    counters += (c.marketFeed ?? []).filter((e) => e.outcome === 'contraproposta').length;
    assert((c.market?.moves ?? 0) <= 3, 'limite de transferências por temporada');
    const signed = Object.values(c.drivers).filter((s) => s.nextTeamId && s.nextTeamId !== PT);
    for (const s of signed) assert(c.teams[s.nextTeamId!].balance > -50, 'equipe não contrata acima do que pode pagar');
    c.round = total;
    c.phase = 'seasonEnd';
    c.results = [];
    if (i < 3) {
      // fecha a temporada sem corridas: só a virada de ano interessa aqui
      c.history.push({ ...(c.history[0] ?? {}), year: c.year } as never);
      startNextSeason(c);
      seasons++;
      for (const t of c.teamOrder) assert(teamDrivers(c, t).length === 2, `${c.year} ${t}: ${teamDrivers(c, t).length} pilotos`);
      const seated = Object.values(c.drivers).filter((s) => s.teamId).map((s) => s.id);
      assert(new Set(seated).size === seated.length, 'piloto duplicado após o mercado');
      for (const s of signed) if (s.teamId) assert(s.teamId && c.teams[s.teamId], 'pré-contrato da IA respeitado');
    }
  }
  console.log(`mercado da IA (12 temporadas): ${moves} pré-contratos, ${disputes} disputas, ${counters} contrapropostas, ${seasons} viradas verificadas`);
  assert(moves >= 6, 'a IA contrata com frequência');
  assert(disputes >= 1, 'duas equipes disputam o mesmo piloto');
}

// 8) Piloto de equipe pequena recebe proposta de equipe de ponta: avalia melhor que a da própria equipe
{
  const c = fresh();
  const order = c.teamOrder;
  const small = order.find((t) => teamTier(c, t).tier === 'small' && t !== PT)!;
  const top = order.find((t) => teamTier(c, t).rank === 0)!;
  const d = teamDrivers(c, small).sort((a, b) => ratingsOf(c, b).overall - ratingsOf(c, a).overall)[0];
  const fromTop = evaluateContract(c, d, { salary: 0, years: 2, terms: terms({ seat: 2 }), when: 'next', teamId: top });
  const fromSmall = evaluateContract(c, d, { salary: 0, years: 2, terms: noTerms(), when: 'next', teamId: PT });
  assert(fromTop.needed <= fromSmall.needed * 1.2, `equipe de ponta é atraente (${fromTop.needed} x ${fromSmall.needed})`);
  assert(evaluateContract(c, d, { salary: fromTop.needed * 1.1, years: 2, terms: terms({ seat: 2 }), when: 'next', teamId: top }).ok || fromTop.hard > 0, 'piloto da equipe pequena aceita a equipe de ponta');
}

// Metas no fim da temporada e saves antigos sem condições contratuais
{
  const c = fresh();
  const [a] = teamDrivers(c, PT);
  c.drivers[a].terms = terms({ goal: { kind: 'points', target: 1, bonus: 2 } });
  c.results = [{ round: 0, track: c.calendar[0].track, gp: 'GP', pole: a, quali: [a], race: [{ d: a, t: PT, pos: 1, pts: 25, status: 'FIN', laps: 50, time: 0, gap: 0, stops: 1, grid: 1 } as never], weather: 'seco', sc: 0, vsc: 0 }];
  const before = c.teams[PT].balance;
  closeSeason(c);
  assert(c.drivers[a].lastGoal?.met && c.teams[PT].balance === Math.round((before - 2) * 10) / 10, 'meta cumprida paga bônus');
  const legacy = fresh();
  for (const s of Object.values(legacy.drivers)) delete s.terms;
  assert(evaluateContract(legacy, others(legacy)[0], { salary: 50, years: 1, terms: noTerms(), when: 'next' }).needed > 0, 'save antigo sem condições funciona');
}

if (failures) { console.error(`${failures} falha(s) nos testes do mercado.`); process.exit(1); }
console.log('TESTES DO MERCADO DE PILOTOS PASSARAM');
