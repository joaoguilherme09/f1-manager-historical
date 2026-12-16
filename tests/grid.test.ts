// Testes do grid dinâmico: compras, novas equipes, expansão do grid, saídas, histórico e saves antigos.
import { DRIVERS } from '../src/data/drivers';
import { ENTRANT_PROFILES } from '../src/data/entrants';
import { closeSeason, createCareer, standings, startNextSeason } from '../src/engine/career';
import { contractFor, engineContracts } from '../src/engine/engines';
import { simulateWeekend } from '../src/engine/flow';
import {
  approveBid, decideBids, ensureRegistry, entrantOf, gridFor, gridSeasonEnd, gridState, setGridRules, spawnInterest, submitBids, teamExit, trackCapacity,
} from '../src/engine/grid';
import { teamDrivers } from '../src/engine/people';
import { engineProjects } from '../src/engine/powerunit';
import { Rng } from '../src/engine/rng';
import type { Career, EntryPath, TeamBid } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };
const mk = (year: number, teamId = 'williams') =>
  createCareer({ name: 'Grid', year, teamId, difficulty: 'realista', simMode: 'rapido', slot: 'g1' });
const playRounds = (c: Career, until: number) => { let g = 0; while (c.phase === 'season' && c.round < until && g++ < 40) { const e = simulateWeekend(c); if (e) { assert(false, e); break; } } };
const playSeason = (c: Career) => playRounds(c, 99);
const nextSeason = (c: Career) => { closeSeason(c); if (c.phase === 'jobMarket') startNextSeason(c, c.jobOffers![0]); else if (c.phase !== 'finished') startNextSeason(c); };

/** Candidatura com os números máximos do perfil (para testes determinísticos). */
function bid(c: Career, key: string, path: EntryPath, target: string | null = null): TeamBid {
  const p = ENTRANT_PROFILES.find((x) => x.key === key)!;
  const b: TeamBid = {
    id: `bid-${key}-${c.year}`, profile: key, company: p.company, teamName: p.team, short: p.short, kind: p.kind, nat: p.nat, owners: p.owners,
    path, targetTeamId: target, year: c.year, round: c.round, stage: 'candidatura', finance: p.finance[1], experience: p.experience[1],
    facilities: p.facilities[1] + (path === 'compra' ? 20 : 0), commercial: p.commercial[1], funds: p.funds[1], engine: p.supplier ?? 'mercedes',
    debutYear: c.year + 1, color: p.color, color2: p.color2,
  };
  gridState(c).bids.push(b);
  return b;
}

/** Invariantes da temporada: todos os carros com dois pilotos, sem duplicidade, resultados com todos os participantes. */
function checkSeason(c: Career, label: string) {
  for (const t of c.teamOrder) assert(teamDrivers(c, t).length === 2, `${label}: ${t} tem ${teamDrivers(c, t).length} pilotos`);
  const seated = Object.values(c.drivers).filter((d) => d.teamId);
  assert(new Set(seated.map((d) => d.id)).size === seated.length, `${label}: piloto duplicado`);
  assert(seated.every((d) => c.teams[d.teamId!]), `${label}: piloto em equipe inexistente`);
  for (const r of c.results) {
    assert(r.race.length === c.teamOrder.length * 2, `${label} ${r.gp}: ${r.race.length} linhas para ${c.teamOrder.length * 2} pilotos`);
    assert(new Set(r.race.map((x) => x.d)).size === r.race.length, `${label} ${r.gp}: piloto repetido`);
    assert(r.race.reduce((a, x) => a + x.pts, 0) > 0, `${label} ${r.gp}: sem pontos`);
    const cap = trackCapacity(c, r.track);
    const dnq = r.race.filter((x) => x.status === 'DNQ');
    assert(dnq.length === Math.max(0, c.teamOrder.length * 2 - cap), `${label} ${r.gp}: ${dnq.length} DNQ com capacidade ${cap}`);
    assert(dnq.every((x) => x.pts === 0 && x.pos === null), `${label} ${r.gp}: DNQ com pontos`);
  }
  if (c.results.length) {
    const st = standings(c);
    assert(st.drivers.length >= c.teamOrder.length * 2, `${label}: classificação com ${st.drivers.length} pilotos`);
    assert(st.constructors.length === c.teamOrder.length, `${label}: construtores ${st.constructors.length}`);
  }
}

// ---------- 1. equipe em crise vendida para nova proprietária ----------
{
  const c = mk(2012);
  const g = gridState(c);
  g.rules.frozen = true; // só a compra forçada (sem candidaturas naturais)
  playRounds(c, 12);
  g.forSale.caterham = 2011; // posta à venda no fim da temporada anterior
  const keptDriver = teamDrivers(c, 'caterham')[0];
  c.drivers[keptDriver].contractEnd = 2013;
  c.drivers[keptDriver].nextTeamId = undefined;
  const staffBefore = Object.values(c.staff).filter((s) => s.teamId === 'caterham').length;
  const facBefore = { ...c.teams.caterham.facilities };
  const b = bid(c, 'meridian', 'compra', 'caterham');
  b.score = 90;
  const e = approveBid(c, b, new Rng(5));
  assert(e.predecessor === 'caterham' && e.debut === 2013, 'compra aprovada para 2013');
  playSeason(c);
  checkSeason(c, '2012 compra');
  nextSeason(c);
  assert(c.teams[e.id] && !c.teams.caterham, 'a nova proprietária assume a vaga e a equipe antiga sai');
  assert(c.teams[e.id].name === 'Meridian Grand Prix', `novo nome: ${c.teams[e.id].name}`);
  assert(c.drivers[keptDriver].teamId === e.id, `piloto com contrato segue na equipe comprada (${keptDriver}: ${c.drivers[keptDriver].teamId}, ${teamDrivers(c, e.id)})`);
  const staffKept = Object.values(c.staff).filter((s) => s.teamId === e.id).length;
  assert(staffKept >= 8 && staffBefore >= 8, `funcionários: ${staffKept}`);
  const fac = c.teams[e.id].facilities;
  assert((Object.keys(facBefore) as (keyof typeof fac)[]).every((k) => fac[k] >= facBefore[k] - 1), 'herda as instalações (no máximo um nível a menos)');
  assert(Math.abs(c.teams[e.id].balance - e.budget * 0.15) < 0.2, 'nova situação financeira');
  const rec = g.registry.caterham, nrec = g.registry[e.id];
  assert(rec?.exit === 2012 && rec.successor === e.id, 'histórico da antiga registra saída e sucessora');
  assert(nrec?.predecessor === 'caterham' && nrec.entrant && nrec.debut === 2013, 'histórico da nova registra a origem');
  assert(rec.seasons.includes(2012) && rec.points >= 0, 'temporada da antiga preservada');
  assert(c.history[0].constructors.some((x) => x.t === 'caterham'), 'resumo de 2012 preservado');
  assert(!gridFor(c, 2014).some((t) => t.id === 'caterham'), 'linhagem histórica não volta em 2014');
  checkSeason(c, '2013 após compra');
  // crise natural: saúde baixa por duas temporadas leva à venda ou a um aporte
  const c2 = mk(2011);
  c2.teams.hrt.balance = -20;
  gridState(c2).crisis.hrt = 1;
  gridSeasonEnd(c2);
  const g2 = gridState(c2);
  const sale = g2.forSale.hrt === 2011, aid = c2.teams.hrt.balance > -20;
  assert(sale !== aid && (sale ? g2.crisis.hrt === 2 : g2.crisis.hrt === 1), 'segunda temporada em crise: venda ou aporte');
}

// ---------- 2, 3, 7, 8. fabricante (fictício) e independente criadas do zero ----------
{
  const c = mk(2012);
  setGridRules(c, { maxTeams: 14, frozen: true });
  playRounds(c, 14);
  const pb = bid(c, 'porsche', 'expansao');
  const fb = bid(c, 'fenix', 'expansao');
  pb.score = 90; fb.score = 70;
  const porsche = approveBid(c, pb, new Rng(1));
  const fenix = approveBid(c, fb, new Rng(2));
  assert(porsche.debut === 2013, `fabricante estreia em 2013 (${porsche.debut})`);
  assert(porsche.chassisRating > fenix.chassisRating + 3, `força depende do investimento: ${porsche.chassisRating} x ${fenix.chassisRating}`);
  assert(porsche.budget > fenix.budget && porsche.prestige > fenix.prestige, 'orçamento e prestígio diferentes');
  playSeason(c);
  for (const e of [porsche, fenix].filter((x) => x.debut === 2013)) {
    const k = contractFor(c, e.id, 2013);
    assert(k && k.signedYear === 2012 && k.startYear === 2013, `${e.name}: contrato de motor negociado em 2012 para 2013`);
    assert(e.drivers.length === 2, `${e.name}: ${e.drivers.length} pilotos anunciados`);
    for (const d of e.drivers) assert(c.drivers[d].nextTeamId === e.id && DRIVERS[d], `${e.name}: pré-contrato de ${d}`);
    assert(e.revealed, `${e.name}: identidade apresentada`);
  }
  assert(c.news.some((n) => n.type === 'paddock' && n.text.includes('Porsche Motorsport')), 'notícias da nova equipe');
  nextSeason(c);
  const t = c.teams[porsche.id];
  assert(t && t.name === 'Porsche Motorsport', 'Porsche Motorsport no grid de 2013');
  assert(Object.values(c.staff).filter((s) => s.teamId === porsche.id).length === 8, 'funcionários contratados');
  assert(porsche.drivers.every((d) => c.drivers[d].teamId === porsche.id), 'pilotos anunciados correm pela equipe');
  if (fenix.debut === 2013) assert(c.teams[fenix.id], 'independente no grid de 2013');
  checkSeason(c, '2013 estreias');
  t.balance = 90; // caixa para o investimento inicial do motor próprio (requisito normal do projeto)
  playSeason(c);
  checkSeason(c, '2013 temporada');
  assert(t.devGain !== 0 || t.projects.length > 0 || c.teams[porsche.id].ledger.length === 0, 'a IA desenvolve o carro da nova equipe');
  const own = engineProjects(c).find((p) => p.teamId === porsche.id);
  assert(own && own.plannedDebut === 2016, `fabricante inicia o motor próprio (fábrica nível ${t.facilities.factory})`);
  assert(contractFor(c, porsche.id, 2014), 'motor garantido para a temporada seguinte');
  nextSeason(c);
  checkSeason(c, '2014 após estreias');
}

// ---------- 4, 5, 9. grid de 20 para 22, 24, 26 e 28 pilotos ----------
{
  const c = mk(2017);
  setGridRules(c, { maxTeams: 15, frozen: true });
  assert(c.teamOrder.length * 2 === 20, '2017 começa com 20 pilotos');
  const keys = ['bmw', 'toyota', 'helix', 'kestrel'];
  for (let i = 0; i < keys.length; i++) {
    playRounds(c, 14);
    const b = bid(c, keys[i], 'expansao');
    b.score = 85; b.facilities = 80; b.finance = 90;
    approveBid(c, b, new Rng(10 + i));
    playSeason(c);
    checkSeason(c, `${c.year} (${c.teamOrder.length * 2} pilotos)`);
    nextSeason(c);
    assert(c.teamOrder.length * 2 === 22 + i * 2, `${c.year}: ${c.teamOrder.length * 2} pilotos (esperado ${22 + i * 2})`);
  }
  playSeason(c);
  checkSeason(c, '2021 com 28 pilotos');
  const street = c.results.find((r) => trackCapacity(c, r.track) === 24);
  assert(street && street.race.filter((x) => x.status === 'DNQ').length === 4, '28 carros em circuito de rua: 4 não largam');
  assert(standings(c).drivers.length === 28, 'classificação com os 28 pilotos');
  closeSeason(c);
  assert(c.phase === 'finished' && c.history[c.history.length - 1].drivers.length === 28, 'resumo final com os 28 pilotos');
}

// ---------- 6. a IA cria e administra uma nova equipe (fluxo natural) ----------
{
  let created: string | null = null;
  for (let s = 0; s < 6 && !created; s++) {
    const c = mk(2013);
    c.rng = 1000 + s * 77;
    setGridRules(c, { maxTeams: 15, minTeams: 13 });
    for (let y = 0; y < 3 && !created; y++) {
      playSeason(c);
      const e = gridState(c).entrants.find((x) => x.debut === c.year + 1);
      nextSeason(c);
      if (e && c.teams[e.id]) {
        created = e.id;
        const b = gridState(c).bids.find((x) => x.id === e.bidId)!;
        assert(b.stage === 'estreou' && (b.score ?? 0) >= 55, 'candidatura aprovada pela organização');
        assert(contractFor(c, e.id, c.year), 'motor contratado pela IA');
        assert(teamDrivers(c, e.id).length === 2, 'pilotos contratados pela IA');
        playSeason(c);
        checkSeason(c, `${c.year} estreia natural`);
        assert(c.teams[e.id].devGain !== 0 || c.teams[e.id].projects.length > 0, 'a IA desenvolve o carro');
        assert(gridState(c).registry[e.id]?.seasons.includes(c.year), 'estreante no histórico');
      }
    }
  }
  assert(created, 'uma nova equipe surgiu pelo processo natural de candidatura');
}

// ---------- processo de candidatura: interesse → candidatura → decisão ----------
{
  let approved = 0, rejected = 0, interest = 0;
  for (let s = 0; s < 25; s++) {
    const c = mk(2013);
    setGridRules(c, { maxTeams: 12, minTeams: 12 });
    const rng = new Rng(500 + s);
    spawnInterest(c, rng); submitBids(c, rng); decideBids(c, rng);
    const bids = gridState(c).bids;
    interest += bids.length;
    approved += bids.filter((b) => b.stage === 'aprovada').length;
    rejected += bids.filter((b) => b.stage === 'rejeitada').length;
    assert(bids.filter((b) => b.stage === 'aprovada').length <= 1, 'aprovações respeitam as vagas (1)');
  }
  assert(interest > 0 && approved > 0, `candidaturas ${interest}, aprovadas ${approved}, rejeitadas ${rejected}`);
  // sem vaga, ninguém entra
  const full = mk(2013);
  assert(setGridRules(full, { maxTeams: 8 }) !== null, 'máximo abaixo do mínimo é recusado');
  assert(setGridRules(full, { maxTeams: 8, minTeams: 8 }) === null, 'limites válidos aceitos');
  const rng = new Rng(9);
  spawnInterest(full, rng); submitBids(full, rng); decideBids(full, rng);
  assert(!gridState(full).bids.some((b) => b.stage === 'aprovada'), 'grid no limite não aceita novas equipes');
}

// ---------- 10. equipe abandona o campeonato sem corromper o histórico ----------
{
  const c = mk(2017);
  setGridRules(c, { maxTeams: 10 }); // sem vagas: nenhuma candidatura natural interfere
  playSeason(c);
  const before = JSON.stringify(c.history);
  const haasPts = standings(c).constructors.find((x) => x.t === 'haas')!.pts;
  gridState(c).forSale.haas = 2016; // à venda desde o ano anterior, sem comprador
  closeSeason(c);
  assert(gridState(c).exits.haas === 2017, 'Haas sai após 2017');
  assert(gridState(c).registry.haas.exit === 2017 && gridState(c).registry.haas.points === haasPts, 'histórico da equipe preservado');
  assert(JSON.stringify(c.history.slice(0, -1)) === before.slice(0, before.length) || c.history.length === 1, 'resumos anteriores intactos');
  if (c.phase === 'jobMarket') startNextSeason(c, c.jobOffers![0]); else startNextSeason(c);
  assert(!c.teams.haas && !c.teamOrder.includes('haas'), 'Haas fora do grid de 2018');
  assert(!Object.values(c.drivers).some((d) => d.teamId === 'haas' || d.reserveOf === 'haas'), 'pilotos da Haas liberados');
  assert(c.history[0].constructors.some((x) => x.t === 'haas'), 'Haas segue no resumo de 2017');
  checkSeason(c, '2018 sem a Haas');
  playSeason(c);
  checkSeason(c, '2018 temporada');
  // nova equipe criada na carreira também pode sair
  const c3 = mk(2014);
  const b = bid(c3, 'atlas', 'expansao'); b.score = 80;
  const e = approveBid(c3, b, new Rng(3));
  teamExit(c3, e.id, 2016, 'Teste de saída.');
  assert(entrantOf(c3, e.id)?.exit === 2016 && !gridFor(c3, 2017).some((t) => t.id === e.id) && gridFor(c3, 2016).some((t) => t.id === e.id), 'saída de equipe criada na carreira');
}

// ---------- 11. carreira completa com o grid dinâmico ----------
{
  const c = mk(2010);
  setGridRules(c, { maxTeams: 14 });
  for (;;) {
    checkSeason(c, `${c.year} início`);
    playSeason(c);
    checkSeason(c, `${c.year} fim`);
    const g = gridState(c);
    assert(Object.keys(g.registry).length >= c.teamOrder.length, `${c.year}: histórico com todas as equipes`);
    closeSeason(c);
    if (c.phase === 'finished') break;
    if (c.phase === 'jobMarket') startNextSeason(c, c.jobOffers![0]); else startNextSeason(c);
    assert(c.teamOrder.length <= 14, `${c.year}: grid acima do limite (${c.teamOrder.length})`);
  }
  const g = gridState(c);
  const wins = Object.values(g.registry).reduce((a, r) => a + r.wins, 0);
  const races = c.history.reduce((a, h) => a + h.winners.length, 0);
  assert(wins === races, `vitórias no histórico das equipes ${wins} = corridas ${races}`);
  assert(Object.values(g.registry).reduce((a, r) => a + r.titles, 0) === c.history.length, 'um título de construtores por temporada');
  console.log(`carreira 2010–2021: ${g.entrants.length} novas equipes (${g.entrants.map((e) => `${e.short} ${e.debut}`).join(', ') || 'nenhuma'}), ${g.bids.length} candidaturas, saídas ${JSON.stringify(g.exits)}`);
}

// ---------- 12. saves antigos ----------
{
  const c = mk(2011);
  playSeason(c);
  nextSeason(c);
  playRounds(c, 5);
  const old = JSON.parse(JSON.stringify(c)) as Career;
  delete old.grid; // save anterior ao grid dinâmico
  for (const r of old.results) for (const x of r.race) delete (x as { reason?: string }).reason;
  ensureRegistry(old);
  const g = gridState(old);
  assert(g.rules.maxTeams === 13 && g.entrants.length === 0, 'save antigo recebe as regras padrão');
  assert(g.registry.rbr?.seasons.includes(2011) && g.registry.rbr.seasons.includes(2012), 'histórico reconstruído a partir dos resumos');
  assert(g.registry[old.history[0].constructors[0].t].titles === 1, 'título de 2011 reconstruído');
  playSeason(old);
  checkSeason(old, 'save antigo 2012');
  nextSeason(old);
  checkSeason(old, 'save antigo 2013');
  assert(old.year === 2013 && old.phase === 'season', 'save antigo segue para a próxima temporada');
  assert(engineContracts(old).length > 0, 'contratos de motor do save antigo preservados');
}

console.log(failures ? `\n${failures} FALHA(S)` : '\nTESTES DO GRID DINÂMICO PASSARAM');
process.exit(failures ? 1 : 0);
