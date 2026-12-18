// Testes do paddock: notícias, portais, rumores, entrevistas, reputação, rivalidades, política e saves.
import { DRIVERS } from '../src/data/drivers';
import { ENTRANT_PROFILES } from '../src/data/entrants';
import { PORTALS } from '../src/data/portals';
import { SUPPLIER_NAME } from '../src/data/regulations';
import { closeSeason, createCareer, promoteReserve, standings, startNextSeason } from '../src/engine/career';
import { SUPPLIERS, signEngineContract, supplierAvailable } from '../src/engine/engines';
import { simulateWeekend } from '../src/engine/flow';
import { approveBid, gridState, openSlots } from '../src/engine/grid';
import { openDecisions, paddock, paddockAfterRace, paddockSync, playerDriver, voteDecision } from '../src/engine/paddock';
import { raceEvents } from '../src/engine/paddock/detect';
import { answerQuestion, openConference } from '../src/engine/paddock/interviews';
import { rep } from '../src/engine/paddock/reputation';
import { findRivalry } from '../src/engine/paddock/rivalries';
import { resolveRumor, settleRumors, startRumor } from '../src/engine/paddock/rumors';
import { allArticles, prng, surname } from '../src/engine/paddock/state';
import { teamDrivers } from '../src/engine/people';
import type { Article, Career, PressConference, TeamBid, WeekendState } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };
const mk = (year = 2012, teamId = 'williams', extra: Partial<Parameters<typeof createCareer>[0]> = {}) =>
  createCareer({ name: 'Paddock', year, teamId, difficulty: 'realista', simMode: 'rapido', slot: 'p1', ...extra });
const playRounds = (c: Career, until: number) => { let g = 0; while (c.phase === 'season' && c.round < until && g++ < 40) { const e = simulateWeekend(c); if (e) { assert(false, e); break; } } };
const playSeason = (c: Career) => playRounds(c, 99);
const nextSeason = (c: Career) => { closeSeason(c); if (c.phase === 'jobMarket') startNextSeason(c, c.jobOffers![0]); else if (c.phase !== 'finished') startNextSeason(c); };
const newsSince = (c: Career, seq: number): Article[] => allArticles(c).filter((a) => Number(a.id.split('-')[1]) > seq);
const lastSeq = (c: Career) => paddock(c).seq;
const HUMOR = /acorde|recado|extintor|vento|brita|planilha|pizza|sofrimento|expressão facial|dois segundos|enganam|agora vai|lados opostos|torcer o nariz|crachá|café|fotografa|motorhome|controle/i;

// ---------- 1, 12, 13. vitória: várias coberturas, ângulos diferentes, humor e fatos corretos ----------
{
  const c = mk();
  const before = lastSeq(c);
  playRounds(c, 1);
  const res = c.results[0];
  const win = res.race.find((r) => r.pos === 1)!;
  const arts = newsSince(c, before).filter((a) => a.drivers.includes(win.d) && a.category === 'corridas' && a.headline.includes(surname(win.d)));
  assert(arts.length >= 2, `1. vitória gera matérias (${arts.length})`);
  const event = arts[0]?.event;
  const same = allArticles(c).filter((a) => a.event === event);
  assert(new Set(same.map((a) => a.portal)).size === same.length && same.length >= 3, `12. três ou mais portais diferentes cobrem a vitória (${same.length})`);
  assert(new Set(same.map((a) => a.headline)).size === same.length, '12. manchetes não se repetem entre portais');
  assert(new Set(same.map((a) => a.kind)).size >= 2, '12. tipos de publicação diferentes (notícia, análise, comunicado)');
  const ge = same.find((a) => a.portal === 'ge');
  const grid = win.grid === 1 ? 'largando da pole' : `largando em ${win.grid}º`;
  assert(ge && ge.body.includes(DRIVERS[win.d].name) && ge.body.includes(res.gp) && ge.body.includes(grid) && ge.body.includes(c.teams[win.t].name), '13. texto traz piloto, equipe, GP e posição de largada corretos');
  assert(ge && ge.body.includes(`${win.stops} parada`), '13. número de paradas correto');
  const official = same.find((a) => a.kind === 'comunicado');
  assert(!official || PORTALS[official.portal].credibility >= 90, '13. comunicado oficial só em portal oficial');
  assert(same.every((a) => !/undefined|NaN/.test(a.headline + a.body)), '13. sem textos quebrados');
}

// ---------- 2. sequência de resultados ruins ----------
{
  const c = mk(2012, 'hrt');
  playRounds(c, 6);
  const slump = allArticles(c).filter((a) => a.teams.includes('hrt') && /sem pontos|recado|Ritmo, sorte/i.test(a.headline));
  assert(slump.length >= 1, `2. sequência sem pontos da HRT vira notícia (${slump.length})`);
  const body = slump.find((a) => /não pontua há/.test(a.body));
  assert(!body || /não pontua há (3|6) GPs/.test(body.body), '2. número de GPs sem pontos correto');
}

// ---------- 3, 16. entrevista após a corrida (Team Management) ----------
{
  const c = mk();
  playRounds(c, 2);
  const conf = openConference(c, 'pos-corrida', 'chefe', 'chefe')!;
  assert(conf && conf.questions.length >= 2 && conf.role === 'chefe', '3. coletiva pós-corrida com perguntas para o chefe');
  const meters = { ...paddock(c).meters };
  const n0 = paddock(c).interviews.length;
  const before = lastSeq(c);
  conf.questions.forEach((q, i) => { const r = answerQuestion(c, i, 0); assert(r.ok, `3. resposta ${i} aceita`); });
  assert(paddock(c).conference === null, '3. coletiva fecha quando todas são respondidas');
  assert(paddock(c).interviews.length === n0 + 1 && !paddock(c).interviews[0].ai, '16. entrevista do chefe registrada no histórico');
  assert(newsSince(c, before).some((a) => a.category === 'entrevistas'), '3. entrevista vira matéria');
  const m = paddock(c).meters;
  assert(Object.keys(m).some((k) => m[k as keyof typeof m] !== meters[k as keyof typeof meters]), '16. respostas mexem nos indicadores do jogador');
}

// ---------- 4. declaração que afeta a moral de um piloto (efeito gradual) ----------
{
  const c = mk();
  playRounds(c, 1);
  const [d1] = teamDrivers(c, c.playerTeamId);
  const mkConf = (): PressConference => ({
    id: 'teste', year: c.year, round: 0, moment: 'resultado-ruim', role: 'chefe', subject: 'chefe', teamId: c.playerTeamId, context: '',
    questions: [{ id: 'q1', portal: 'sai', journalist: 'X', topic: 'pilotos', text: '?', driver: d1, options: [{ tone: 'critica-piloto', text: 'Cobro mais.' }, { tone: 'defender-piloto', text: 'Apoio total.' }] }],
    answers: [null],
  });
  c.drivers[d1].morale = 60;
  paddock(c).conference = mkConf();
  answerQuestion(c, 0, 0);
  const afterCritic = c.drivers[d1].morale;
  assert(afterCritic < 60 && afterCritic >= 50, `4. crítica pública reduz a moral de forma moderada (${afterCritic})`);
  paddock(c).conference = mkConf();
  answerQuestion(c, 0, 1);
  assert(c.drivers[d1].morale > afterCritic, '4. defender o piloto recupera a moral');
}

// ---------- 5, 6. rumores confirmados e desmentidos ----------
{
  const c = mk();
  playRounds(c, 3);
  const rng = prng(c);
  const st = Object.values(c.drivers).find((d) => d.teamId && d.teamId !== 'ferrari' && d.teamId !== c.playerTeamId)!;
  const r1 = startRumor(c, { topic: 'transferencia', level: 3, key: `tr:${st.id}:ferrari:${c.year}`, deadline: c.year, drivers: [st.id], teams: ['ferrari'], headline: 'teste', text: `a Ferrari conversa com ${DRIVERS[st.id].name}.` }, rng)!;
  assert(r1 && r1.status === 'ativo' && allArticles(c).some((a) => a.rumor === r1.id && a.kind === 'rumor'), '5. rumor publicado como rumor (não como fato)');
  const rumorArticle = allArticles(c).find((a) => a.rumor === r1.id)!;
  assert(/não foi confirmada/.test(rumorArticle.body), '5. matéria avisa que o rumor não está confirmado');
  st.nextTeamId = 'ferrari'; st.nextSalary = 5; st.nextContractEnd = c.year + 2;
  settleRumors(c, 'gp');
  assert(r1.status === 'confirmado' && r1.level === 6, '5. rumor de transferência confirmado pelo pré-contrato');
  assert(allArticles(c).some((a) => a.rumor === r1.id && a.headline.startsWith('Confirmado')), '5. confirmação publicada');
  const other = Object.values(c.drivers).find((d) => d.teamId && d.id !== st.id && !d.nextTeamId && d.teamId !== 'mclaren')!;
  const r2 = startRumor(c, { topic: 'transferencia', level: 2, key: `tr:${other.id}:mclaren:${c.year}`, deadline: c.year, drivers: [other.id], teams: ['mclaren'], headline: 'teste', text: 'teste.' }, rng)!;
  other.nextTeamId = 'rbr';
  settleRumors(c, 'gp');
  assert(r2.status === 'desmentido', '6. rumor desmentido quando o piloto fecha com outra equipe');
  assert(allArticles(c).some((a) => a.rumor === r2.id && a.headline.startsWith('Não se confirma')), '6. desmentido publicado');
  other.nextTeamId = undefined;
  const r3 = startRumor(c, { topic: 'motor', level: 2, key: 'teste:x', deadline: c.year, drivers: [], teams: [], headline: 't', text: 't.' }, rng)!;
  resolveRumor(c, r3, 'adiado', 'decisão adiada');
  assert(r3.status === 'adiado', '6. rumor pode ser adiado');
}

// ---------- 7. rivalidade criada após um incidente ----------
{
  const c = mk();
  playRounds(c, 2);
  const table = standings(c).drivers;
  const a = table[2], b = table[3];
  const fakeW = (lap: number) => ({ race: { events: [
    { lap, type: 'crash', text: `Toque entre ${surname(a.d)} e ${surname(b.d)} — ${surname(b.d)} com asa danificada.` },
    { lap, type: 'penalty', text: `${surname(a.d)} punido com +5s por causar colisão.` },
  ], cars: [], orders: undefined } } as unknown as WeekendState);
  const evs = raceEvents(c, c.results[c.results.length - 1], fakeW(10));
  assert(evs.some((e) => e.k === 'incidente' && e.a === a.d && e.b === b.d && e.penalized === a.d), '7. toque detectado com o punido correto');
  const before = lastSeq(c);
  paddockAfterRace(c, fakeW(10));
  const r = findRivalry(c, a.d, b.d);
  assert(r && r.active && r.events.length >= 1, `7. toque entre adversários diretos cria rivalidade (${r?.intensity})`);
  assert(newsSince(c, before).some((x) => x.category === 'rivalidades' && x.drivers.includes(a.d)), '7. rivalidade vira notícia');
}

// ---------- 8. notícia sobre nova equipe ----------
{
  const c = mk(2012);
  playRounds(c, 4);
  paddockSync(c);
  const p = ENTRANT_PROFILES.find((x) => !x.supplier) ?? ENTRANT_PROFILES[0];
  const b: TeamBid = {
    id: 'bid-teste', profile: p.key, company: p.company, teamName: p.team, short: p.short, kind: p.kind, nat: p.nat, owners: p.owners, path: 'expansao',
    targetTeamId: null, year: c.year, round: c.round, stage: 'candidatura', finance: p.finance[1], experience: p.experience[1], facilities: p.facilities[1],
    commercial: p.commercial[1], funds: p.funds[1], engine: p.supplier ?? 'mercedes', debutYear: c.year + 1, color: p.color, color2: p.color2,
  };
  gridState(c).bids.push(b);
  const before = lastSeq(c);
  paddockSync(c);
  approveBid(c, b, prng(c));
  paddockSync(c);
  const arts = newsSince(c, before).filter((a) => a.category === 'equipes');
  assert(arts.some((a) => a.headline.includes(p.company) || a.headline.includes(p.team)), `8. candidatura/aprovação da nova equipe publicada (${arts.length})`);
  assert(arts.some((a) => a.kind === 'comunicado' && a.portal === 'umbral'), '8. comunicado oficial da organização');
}

// ---------- 9. mudança de fornecedor de motores ----------
{
  const c = mk(2012);
  playRounds(c, 3);
  paddockSync(c);
  const cur = c.teams[c.playerTeamId].engine;
  const other = SUPPLIERS.find((s) => s !== cur && supplierAvailable(s, c.year + 1))!;
  c.teams[c.playerTeamId].balance = 200;
  const r = signEngineContract(c, c.playerTeamId, other, 2, 'jogador');
  assert(r.ok, `9. contrato assinado (${r.msg})`);
  const before = lastSeq(c);
  paddockSync(c);
  const arts = newsSince(c, before).filter((a) => a.category === 'motores');
  assert(arts.some((a) => a.headline.includes(SUPPLIER_NAME[other]) && a.body.includes(SUPPLIER_NAME[cur])), '9. troca de fornecedor publicada com os dois fabricantes');
}

// ---------- 10. atualização técnica ----------
{
  const c = mk(2012);
  playRounds(c, 2);
  const t = c.teams.mclaren;
  t.parts.floor = Math.min(100, t.parts.floor + 5);
  t.parts.frontWing = Math.min(100, t.parts.frontWing + 2);
  const before = lastSeq(c);
  playRounds(c, 3);
  const arts = newsSince(c, before).filter((a) => a.category === 'tecnica' && a.teams.includes('mclaren'));
  assert(arts.length >= 1, '10. atualização técnica da McLaren publicada');
  assert(arts.some((a) => /\+\d/.test(a.body)), '10. ganho real informado no texto');
}

// ---------- 11. decisão administrativa que afeta uma temporada futura ----------
{
  let approvedOnce = false, tries = 0;
  while (!approvedOnce && tries++ < 8) {
    const c = mk(2012);
    const n = c.calendar.length;
    playRounds(c, Math.ceil(n * 0.5) - 1); // candidaturas chegam logo antes da reunião
    for (let i = 0; i < 6; i++) {
      const p = ENTRANT_PROFILES[i % ENTRANT_PROFILES.length];
      gridState(c).bids.push({
        id: `bid-dec-${i}`, profile: p.key, company: `${p.company} ${i}`, teamName: p.team, short: p.short, kind: p.kind, nat: p.nat, owners: p.owners, path: 'expansao',
        targetTeamId: null, year: c.year, round: c.round, stage: 'candidatura', finance: 70, experience: 60, facilities: 60, commercial: 60, funds: 150, engine: 'mercedes', debutYear: c.year + 1, color: '#fff', color2: '#000',
      });
    }
    for (const t of Object.values(c.teams)) t.balance = -20; // todo mundo precisa de dinheiro novo
    playRounds(c, Math.ceil(n * 0.5));
    const open = openDecisions(c);
    assert(open.length === 1 && open[0].kind === 'grid' && open[0].effectYear === c.year + 1, '11. votação da expansão aberta para a temporada seguinte');
    if (!open.length) break;
    assert(voteDecision(c, open[0].id, 'sim') === null, '11. jogador vota');
    const maxBefore = gridState(c).rules.maxTeams, slotsBefore = openSlots(c);
    playRounds(c, Math.ceil(n * 0.6));
    const d = paddock(c).decisions.find((x) => x.id === open[0].id)!;
    assert(d.status !== 'discussao' && d.votes && d.votes.yes + d.votes.no === c.teamOrder.length, '11. votação concluída com todas as equipes');
    if (d.status === 'aprovada') {
      approvedOnce = true;
      assert(gridState(c).rules.maxTeams === maxBefore + 1, '11. limite de equipes sobe');
      assert(openSlots(c) >= slotsBefore, '11. vaga extra vale para a temporada seguinte');
    } else assert(gridState(c).rules.maxTeams === maxBefore, '11. rejeitada não muda o grid');
    const hist = paddock(c).decisions.find((x) => x.historical);
    assert(hist && hist.effectYear === c.year + 1 && hist.status === 'aprovada', '11. regulamento histórico do ano seguinte registrado');
  }
  assert(approvedOnce, '11. ao menos uma votação aprovada em algumas carreiras');
}

// ---------- 14, 17. IA participa e o paddock continua por várias temporadas ----------
{
  const c = mk(2012, 'williams');
  for (let s = 0; s < 3; s++) { playSeason(c); nextSeason(c); }
  playRounds(c, 4);
  const p = paddock(c);
  const ai = p.interviews.filter((i) => i.ai);
  assert(ai.length >= 5, `14. equipes da IA dão entrevistas (${ai.length})`);
  assert(ai.some((i) => i.teamId !== c.playerTeamId), '14. declarações de outras equipes');
  assert(allArticles(c).filter((a) => !a.teams.includes(c.playerTeamId)).length > 50, '14. notícias sobre equipes da IA');
  const years = new Set(allArticles(c).map((a) => a.year));
  assert(years.has(2012) && years.has(2015), `17. arquivo preserva temporadas antigas (${[...years].join(',')})`);
  assert(p.archive.some((a) => a.category === 'corridas' && a.year === 2012 && /campeão/.test(a.headline)), '17. campeão de 2012 no arquivo');
  assert(p.rumors.filter((r) => r.status === 'confirmado').length >= 3 && p.rumors.some((r) => r.status === 'desmentido' || r.status === 'abandonado'), '17. rumores seguem sendo resolvidos');
  assert(p.decisions.filter((d) => d.historical).length >= 3, '17. decisões de cada temporada registradas');
  assert(allArticles(c).some((a) => HUMOR.test(a.headline)), '13. manchetes com humor ao longo das temporadas');
  const kinds = new Set(allArticles(c).map((a) => a.kind));
  assert(['noticia', 'analise', 'comunicado', 'rumor', 'opiniao', 'reportagem'].every((k) => kinds.has(k as Article['kind'])), `3/13. tipos de publicação variados (${[...kinds].join(',')})`);
  const portals = new Set(allArticles(c).map((a) => a.portal));
  assert(portals.size === Object.keys(PORTALS).length, `todos os portais publicam (${portals.size})`);
  const size = JSON.stringify(p).length / 1024;
  assert(size < 600, `17. paddock cabe no save (${size.toFixed(0)} KB)`);
  console.log(`paddock após 3 temporadas: ${allArticles(c).length} publicações, ${p.rumors.length} rumores, ${p.interviews.length} entrevistas, ${p.rivalries.filter((r) => r.active).length} rivalidades ativas, ${size.toFixed(0)} KB`);
}

// ---------- 15. Driver Career: o piloto criado dá entrevistas e constrói a imagem ----------
{
  const c = mk(2012, 'williams', { customDriver: { name: 'Teste Piloto', nat: '🇧🇷', age: 22, overall: 80, potential: 90, teamId: 'williams' } });
  const starter = teamDrivers(c, 'williams')[1];
  const pr = promoteReserve(c, starter);
  assert(pr.ok, `15. piloto criado vira titular (${pr.msg})`);
  const me = playerDriver(c)!;
  assert(me === 'custom1', '15. piloto do jogador identificado');
  let got: PressConference | null = null, g = 0;
  while (!got && g++ < 12) { playRounds(c, c.round + 1); const conf = paddock(c).conference; if (conf?.role === 'piloto') got = conf; }
  assert(got && got.subject === me, '15. coletiva do piloto criado após um GP');
  if (got) {
    const before = rep(c, `d:${me}`);
    const seq = lastSeq(c);
    got.questions.forEach((q, i) => { const k = q.options.findIndex((o) => o.tone === 'ambicao' || o.tone === 'confianca'); answerQuestion(c, i, Math.max(0, k)); });
    assert(rep(c, `d:${me}`) !== before, '15. respostas mudam a imagem pública do piloto');
    assert(paddock(c).interviews[0].role === 'piloto' && newsSince(c, seq).some((a) => a.drivers.includes(me)), '15. entrevista do piloto publicada');
  }
}

// ---------- 18. salvar e carregar; saves antigos ----------
{
  const c = mk(2012);
  playRounds(c, 5);
  openConference(c, 'pos-corrida');
  const json = JSON.stringify(c);
  const loaded = JSON.parse(json) as Career;
  assert(JSON.stringify(loaded.paddock) === JSON.stringify(c.paddock), '18. notícias, rumores e entrevistas preservados no save');
  assert(loaded.paddock!.conference !== null, '18. coletiva pendente preservada');
  playRounds(loaded, 7);
  assert(loaded.results.length === 7 && paddock(loaded).articles.length > c.paddock!.articles.length, '18. carreira carregada continua gerando notícias');
  const legacy = JSON.parse(json) as Career;
  delete legacy.paddock;
  playRounds(legacy, 7);
  assert(legacy.paddock && legacy.results.length === 7, '18. save antigo sem paddock continua funcionando');
  // o paddock usa gerador próprio: publicar notícias não consome a aleatoriedade da simulação
  const x = JSON.parse(json) as Career;
  const rngBefore = x.rng;
  paddockAfterRace(x, null);
  paddockSync(x);
  assert(x.rng === rngBefore, '18. imprensa não consome o gerador aleatório da simulação');
}

if (failures) { console.error(`${failures} FALHA(S) NOS TESTES DO PADDOCK`); process.exit(1); }
console.log('TESTES DO PADDOCK PASSARAM');
