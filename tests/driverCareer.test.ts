// Testes do Driver Career (Modo Carreira de Piloto) — versão 1.0.
import { DRIVERS } from '../src/data/drivers';
import { feederFormat, feederTeams } from '../src/data/feeder';
import { createCareer, standings } from '../src/engine/career';
import { simulateWeekend } from '../src/engine/flow';
import { ratingsOf, teamDrivers } from '../src/engine/people';
import { Rng } from '../src/engine/rng';
import {
  acceptOffer, chooseTeam, endSeason, nextEvent, prepareDriverCareer, runNextSession, simulateRound, teamChoices, type DriverCareer,
} from '../src/engine/driverCareer';
import { attrsTotal, defaultAttrs, ratingsFromAttrs } from '../src/engine/driverCareer/attributes';
import { PLAYER_ID, syncPlayer, validateDriverInput, type DCDriverInput } from '../src/engine/driverCareer/driver';
import { EVOLUTION } from '../src/engine/driverCareer/evolution';
import { HELMET_COLORS, HELMET_DESIGNS } from '../src/engine/driverCareer/look';
import { f1Offers, feederOffers, seasonRecord } from '../src/engine/driverCareer/offers';
import { dcStore, type KV } from '../src/engine/driverCareer/saves';
import { nextSeries } from '../src/engine/driverCareer/series';
import type { DCAttrs } from '../src/engine/driverCareer/types';
import type { Career } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };

const input = (extra: Partial<DCDriverInput> = {}): DCDriverInput => ({
  first: 'Ayrton', last: 'Teste', nat: '🇧🇷', age: 18, number: 7, look: { helmet: '#ffd400', helmet2: '#00a650', design: 'faixa' }, attrs: defaultAttrs(), ...extra,
});
const mk = (year = 2017, slot = 'dc1', extra: Partial<DCDriverInput> = {}) =>
  prepareDriverCareer({ name: '', year, difficulty: 'realista', slot, driver: input(extra) });
const firstFree = (dc: DriverCareer) => teamChoices(dc).find((t) => t.free > 0)!;
const start = (year = 2017, slot = 'dc1', extra: Partial<DCDriverInput> = {}) => { const dc = mk(year, slot, extra); chooseTeam(dc, firstFree(dc).teamId); return dc; };
const playSeason = (dc: DriverCareer) => { let g = 0; while (dc.phase === 'season' && g++ < 30) { const e = simulateRound(dc); if (e) { assert(false, e); break; } } };
const strong = (v: number): DCAttrs => ({ quali: v, race: v, consistency: v, tyres: v, experience: v });
const boost = (dc: DriverCareer, v: number) => { dc.player.attrs = strong(v); dc.player.seasonStart = strong(v); syncPlayer(dc); };
const memKV = (): KV => { const m = new Map<string, unknown>(); return { get: async (k) => m.get(k) as never, set: async (k, v) => { m.set(k, v); }, del: async (k) => { m.delete(k); } }; };

// ---------- 1. criar um piloto personalizado ----------
{
  assert(validateDriverInput(input({ first: ' ' })), '1. nome vazio é recusado');
  assert(validateDriverInput(input({ age: 15 })), '1. idade fora do limite é recusada');
  assert(validateDriverInput(input({ age: 17 })) && validateDriverInput(input({ age: 31 })), '1. idade abaixo de 18 ou acima de 30 é recusada');
  assert(!validateDriverInput(input({ age: 24 })) && !validateDriverInput(input({ age: 30 })), '1. o jogador pode escolher outra idade além de 18');
  assert(mk(2017, 'dc1', { age: 25 }).player.born === 2017 - 25, '1. idade escolhida é gravada');
  assert(validateDriverInput(input({ number: 0 })), '1. número de carro inválido é recusado');
  assert(validateDriverInput(input({ attrs: strong(80) })), '1. atributos acima do total de pontos são recusados');
  assert(!validateDriverInput(input()), '1. piloto padrão é válido');
  assert(attrsTotal(defaultAttrs()) <= 340, '1. atributos padrão respeitam o orçamento');
  const dc = mk();
  assert(dc.player.first === 'Ayrton' && dc.player.last === 'Teste' && dc.player.number === 7 && dc.player.nat === '🇧🇷', '1. dados pessoais gravados');
  assert(dc.player.born === 2017 - 18 && dc.player.look.design === 'faixa', '1. idade e aparência gravadas');
  const r = ratingsOf(dc.series!, PLAYER_ID), exp = ratingsFromAttrs(dc.player.attrs);
  assert(r.pace === exp.pace && r.racecraft === exp.racecraft && r.tyre === exp.tyre, '1. atributos viram as avaliações usadas pela simulação');
  assert(DRIVERS[PLAYER_ID]?.name === 'Ayrton Teste', '1. piloto registrado na base de pilotos');
}

// ---------- 1b. capacete: desenhos e cores prontas ----------
{
  assert(HELMET_DESIGNS.length >= 12 && new Set(HELMET_DESIGNS.map((d) => d.id)).size === HELMET_DESIGNS.length, '1b. há vários desenhos de capacete, sem repetição');
  assert(HELMET_COLORS.length >= 12 && HELMET_COLORS.every((c) => /^#[0-9a-f]{6}$/.test(c.hex)), '1b. paleta de cores prontas válida');
  assert(HELMET_DESIGNS.every((d) => !validateDriverInput(input({ look: { helmet: HELMET_COLORS[0].hex, helmet2: HELMET_COLORS[1].hex, design: d.id } }))), '1b. todos os desenhos são aceitos');
  assert(validateDriverInput(input({ look: { helmet: '#123456', helmet2: '#00a650', design: 'faixa' } })), '1b. cor principal fora da paleta é recusada');
  assert(validateDriverInput(input({ look: { helmet: '#ffd400', helmet2: '#123456', design: 'faixa' } })), '1b. cor secundária fora da paleta é recusada');
  assert(validateDriverInput(input({ look: { helmet: '#ffd400', helmet2: '#00a650', design: 'nada' as never } })), '1b. desenho desconhecido é recusado');
}

// ---------- 2. escolher uma equipe da F2 ----------
{
  const dc = mk();
  const s = dc.series!;
  const teams = teamChoices(dc);
  assert(teams.length === feederTeams(2017).length, `2. todas as equipes da temporada aparecem (${teams.length})`);
  assert(teams.every((t) => t.name && t.competitiveness >= 0 && t.expected >= 1 && t.drivers.length === 2 - t.free), '2. cada equipe mostra nome, pilotos, desempenho e competitividade');
  const free = teams.filter((t) => t.free > 0);
  assert(free.length >= 3, `2. há vagas livres em equipes diferentes (${free.length})`);
  const full = teams.find((t) => t.free === 0)!;
  const before = Object.values(s.drivers).filter((d) => d.teamId).map((d) => `${d.id}|${d.teamId}`);
  assert(chooseTeam(dc, full.teamId) !== null && dc.phase === 'setup', '2. equipe sem vaga é recusada');
  assert(chooseTeam(dc, free[0].teamId) === null, '2. equipe com vaga aceita o piloto');
  assert(s.drivers[PLAYER_ID].teamId === free[0].teamId && dc.contract?.teamId === free[0].teamId, '2. piloto ocupa a vaga e recebe contrato');
  assert(before.every((k) => { const [d, t] = k.split('|'); return s.drivers[d].teamId === t; }), '2. nenhum piloto com contrato perdeu a vaga');
  assert(s.teamOrder.every((t) => teamDrivers(s, t).length === 2), '2. grid completo, dois pilotos por equipe');
}

// ---------- 3–10. temporada, classificação, corrida, resultados, campeonato, atributos, fim e virada de temporada ----------
{
  const dc = start();
  const s = dc.series!;
  assert(dc.phase === 'season' && s.round === 0 && dc.world.year === 2017, '3. temporada iniciada no mesmo ano do universo da F1');
  const ev = nextEvent(dc);
  assert(ev && ev.round === 0 && ev.total >= 8 && ev.total <= 12 && ev.date instanceof Date, `3. próxima etapa com data (${ev?.total} etapas)`);
  runNextSession(dc); // treino
  assert(dc.weekend?.base.practice.done, '4. treino livre disputado');
  runNextSession(dc); // classificação
  const w = dc.weekend!;
  assert(w.qualiDone && w.grid.length === s.teamOrder.length * 2 && w.grid.includes(PLAYER_ID), '4. classificação com todos os pilotos, inclusive o jogador');
  assert(w.quali.every((q, i) => i === 0 || q.time >= w.quali[i - 1].time), '4. grid ordenado pelos tempos');
  const attrsBefore = { ...dc.player.attrs };
  let g = 0, done = false;
  while (!done && g++ < 5) done = runNextSession(dc).done;
  assert(done && !dc.weekend && s.round === 1, '5. corridas do fim de semana disputadas');
  const res = s.results[0];
  const fmt = feederFormat(2017);
  assert(res.race.some((r) => r.d === PLAYER_ID) && (res.sprint?.length ?? 0) === res.race.length * (fmt.races.length - 1), '5. corrida principal e sprint com o jogador');
  assert(res.race.filter((r) => r.status === 'FIN').every((r) => r.stops >= 1), '5. corrida principal com parada obrigatória');
  const sprintGrid = res.sprint!.slice().sort((a, b) => a.grid - b.grid).map((r) => r.d);
  const featureOrder = res.race.map((r) => r.d);
  assert(sprintGrid.slice(0, 8).join() === featureOrder.slice(0, 8).reverse().join(), '5. sprint larga com os 8 primeiros invertidos');
  const rec = dc.rounds[0];
  assert(rec && rec.sessions.length === 1 + fmt.races.length && rec.qualiPos === w.grid.indexOf(PLAYER_ID) + 1, '6. etapa registrada com classificação e corridas');
  assert(dc.stats.total.races === 2 && dc.stats.byCategory.F2?.races === 2, '6. corridas disputadas contadas');
  const st = standings(s);
  const me = st.drivers.find((d) => d.d === PLAYER_ID)!;
  assert(me.pts === dc.stats.total.points && me.pts === rec.points, `6. pontos do jogador batem (${me.pts} / ${dc.stats.total.points})`);
  const pole = res.race.find((r) => r.d === res.pole)!;
  const tbl = fmt.races[0].points;
  assert(pole.pts >= fmt.pole + (pole.pos && pole.pos <= tbl.length ? tbl[pole.pos - 1] : 0) - 0.001, '6. pole soma os pontos da categoria');
  assert(st.drivers.every((d, i) => i === 0 || d.pts <= st.drivers[i - 1].pts), '7. classificação de pilotos ordenada');
  assert(rec.champPos === st.drivers.findIndex((d) => d.d === PLAYER_ID) + 1, '7. posição no campeonato atualizada');
  assert(st.constructors.length === s.teamOrder.length, '7. classificação de equipes');
  const gained = Object.keys(attrsBefore).map((k) => dc.player.attrs[k as keyof DCAttrs] - attrsBefore[k as keyof DCAttrs]);
  assert(gained.every((d) => d >= 0 && d <= EVOLUTION.perRound + 0.001) && gained.some((d) => d > 0), `8. atributos evoluem pouco por etapa (${gained.join(', ')})`);
  assert(ratingsOf(s, PLAYER_ID).pace === ratingsFromAttrs(dc.player.attrs).pace, '8. evolução vale na simulação');
  assert(dc.world.round > 0, '3. o universo da F1 avança junto');

  // ---------- 9. encerrar a temporada ----------
  playSeason(dc);
  assert(dc.phase === 'seasonEnd' && s.round === s.calendar.length, '9. todas as etapas disputadas');
  assert(endSeason(dc) === null && dc.seasons.length === 1, '9. temporada encerrada com resumo');
  const sum = dc.seasons[0];
  assert(sum.champPos >= 1 && sum.table.length === s.teamOrder.length * 2 && sum.teammate, '9. resumo com posição, classificação e companheiro');
  assert(Object.keys(sum.attrsEnd).every((k) => sum.attrsEnd[k as keyof DCAttrs] - sum.attrsStart[k as keyof DCAttrs] <= EVOLUTION.perSeason + 0.001), '9. evolução da temporada dentro do limite');
  assert(dc.world.history.some((h) => h.year === 2017), '9. a F1 do universo também fechou a temporada');
  assert(dc.offers.length >= 1, `9. há pelo menos uma oportunidade (${dc.offers.length})`);
  assert(dc.stats.total.seasons === 1 && dc.stats.byCategory.F2?.bestChampPos === sum.champPos, '9. temporadas e melhor posição registradas');

  // ---------- 10. avançar para a temporada seguinte ----------
  const f2 = dc.offers.find((o) => o.category === 'F2')!;
  assert(f2, '10. sempre existe um caminho na categoria');
  const attrs = { ...dc.player.attrs };
  assert(acceptOffer(dc, f2.id) === null, '10. proposta aceita');
  assert(dc.year === 2018 && dc.world.year === 2018 && dc.series?.year === 2018 && dc.phase === 'season' && dc.series.round === 0, '10. nova temporada no mesmo ano do universo');
  assert(dc.series!.drivers[PLAYER_ID].teamId === f2.teamId && dc.contract?.startYear !== undefined, '10. piloto na equipe escolhida');
  assert(dc.series!.teamOrder.every((t) => teamDrivers(dc.series!, t).length === 2), '10. grid completo na nova temporada');
  assert(JSON.stringify(dc.player.attrs) === JSON.stringify(attrs) && JSON.stringify(dc.player.seasonStart) === JSON.stringify(attrs), '10. atributos preservados entre temporadas');
  assert(Object.values(dc.series!.drivers).every((d) => !d.teamId || d.id === PLAYER_ID || !dc.world.drivers[d.id]?.teamId), '10. ninguém corre nas duas categorias');
  simulateRound(dc);
  assert(dc.rounds.length === 1 && dc.rounds[0].year === 2018, '10. a nova temporada roda normalmente');
}

// ---------- 11. proposta de outra equipe ----------
{
  // o mercado depende das vagas reais: tenta algumas temporadas até haver vaga em outra equipe
  let dc = start(2016), next: Career = dc.series!, offers: ReturnType<typeof feederOffers> = [];
  for (let i = 0; i < 3 && !offers.some((o) => o.kind === 'equipe-f2'); i++) {
    dc = start(2016);
    playSeason(dc);
    endSeason(dc);
    boost(dc, 78);
    const rec = { ...seasonRecord(dc, dc.series!), champPos: 2 };
    next = nextSeries(dc.series, 2017, 'realista', dc.world, new Rng(5 + i), dc.contract!.teamId);
    offers = feederOffers(dc, rec, next, new Rng(9));
  }
  assert(offers.some((o) => o.kind === 'equipe-f2' && o.teamId !== dc.contract!.teamId), `11. bom desempenho atrai outra equipe da F2 (${offers.map((o) => o.kind).join(',')})`);
  assert(offers.every((o) => next.teams[o.teamId] && 2 - teamDrivers(next, o.teamId).length > 0), '11. só equipes com vaga real fazem proposta');
  assert(offers.every((o) => o.teamName && o.seat && o.status && o.startYear === 2017), '11. proposta com equipe, vaga, situação e temporada');
}

// ---------- 12. ingresso na F1 ----------
{
  const weak = start(2016);
  playSeason(weak);
  endSeason(weak);
  boost(weak, 60);
  const champWeak = { ...seasonRecord(weak, weak.series!), champPos: 1 };
  assert(f1Offers(weak, champWeak, new Rng(3)).length === 0, '12. título sozinho não garante vaga na F1');

  let dc: DriverCareer | null = null;
  let offer = null as DriverCareer['offers'][number] | null;
  for (let i = 0; i < 4 && !offer; i++) {
    dc = start(2016, 'dc1');
    boost(dc, 92);
    playSeason(dc);
    endSeason(dc);
    offer = dc.offers.find((o) => o.category === 'F1') ?? null;
  }
  assert(offer, '12. piloto dominante recebe proposta da F1 quando há vaga');
  if (dc && offer) {
    assert(offer.teamName && offer.seat && offer.status && offer.salary > 0 && offer.years >= 1 && offer.startYear === 2017, '12. proposta da F1 completa (equipe, vaga, situação, contrato, início)');
    assert(acceptOffer(dc, offer.id) === null && dc.category === 'F1' && dc.series === null, '12. piloto chega à F1');
    const w = dc.world;
    assert(w.year === 2017 && w.drivers[PLAYER_ID].teamId === offer.teamId && w.playerTeamId === offer.teamId, '12. contratado pela equipe no universo compartilhado');
    assert(w.teamOrder.every((t) => teamDrivers(w, t).length === 2), '12. grid da F1 com dois pilotos por equipe');
    assert(!offer.replaces || w.drivers[offer.replaces].teamId !== offer.teamId, '12. o piloto substituído deixou a vaga');
    assert(w.universe?.mode === 'driver', '12. a F1 do modo carreira é o universo observado (sem chefe de equipe)');
    simulateRound(dc);
    assert(w.results.length === 1 && w.results[0].race.some((r) => r.d === PLAYER_ID) && dc.stats.byCategory.F1?.races, '12. disputa o GP na F1 com a simulação existente');
  }
}

// ---------- 13–15. salvar e carregar, duas carreiras independentes e Team Management intacto ----------
{
  const store = dcStore(memKV());
  const a = start(2015, 'dc1');
  simulateRound(a);
  void (async () => {
    await store.save(a);
    const b = start(2019, 'dc2', { first: 'Bruna', last: 'Outra', number: 22 });
    await store.save(b);
    const la = await store.load('dc1');
    assert(la.id === a.id && la.player.first === 'Ayrton' && la.rounds.length === 1 && la.series!.round === 1, '13. carreira carregada com resultados');
    assert(JSON.stringify(la.player.attrs) === JSON.stringify(a.player.attrs) && la.stats.total.races === a.stats.total.races, '13. atributos e estatísticas preservados');
    assert(DRIVERS[PLAYER_ID].name === 'Ayrton Teste', '13. carregar registra o piloto da carreira');
    assert(simulateRound(la) === null && la.rounds.length === 2, '13. a carreira carregada continua');
    const lb = await store.load('dc2');
    assert(lb.year === 2019 && lb.player.first === 'Bruna' && DRIVERS[PLAYER_ID].name === 'Bruna Outra', '14. segunda carreira independente');
    let blocked = false;
    try { await store.save({ ...lb, slot: 'dc1' }); } catch { blocked = true; }
    assert(blocked, '14. uma carreira não sobrescreve o espaço de outra');
    const metas = await store.list();
    assert(metas.length === 2 && metas.some((m) => m.slot === 'dc1' && m.driver === 'Ayrton Teste') && metas.some((m) => m.slot === 'dc2' && m.driver === 'Bruna Outra'), '14. os dois saves aparecem separados');
    assert((await store.freeSlot()) === 'dc3', '14. nova carreira vai para um espaço livre');
    const again = await store.load('dc1');
    assert(again.rounds.length === 1, '14. a outra carreira não foi alterada');

    // ---------- 15. Team Management continua funcionando ----------
    const tm: Career = createCareer({ name: 'TM', year: 2012, teamId: 'williams', difficulty: 'realista', simMode: 'rapido', slot: 'slot1' });
    assert(!tm.universe && !DRIVERS[PLAYER_ID] && Object.values(DRIVERS).every((d) => !d.dc), '15. criar um save do Team Management limpa os pilotos do Driver Career');
    assert(!Object.keys(tm.drivers).some((d) => d === PLAYER_ID || d.startsWith('f2_')), '15. o Team Management não recebe pilotos da categoria de base');
    let g = 0;
    while (tm.phase === 'season' && g++ < 30) { const e = simulateWeekend(tm); if (e) { assert(false, e); break; } }
    assert(tm.phase === 'seasonEnd' && tm.results.length === tm.calendar.length, '15. temporada do Team Management completa');
    assert(tm.stats.races === tm.calendar.length, '15. estatísticas do Team Management normais');

    console.log(failures ? `\n${failures} falha(s) nos testes do Driver Career.` : '\nDriver Career: todos os testes passaram.');
    if (failures) process.exit(1);
  })();
}
