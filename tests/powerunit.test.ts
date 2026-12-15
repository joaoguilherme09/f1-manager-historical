// Testes do motor próprio: três temporadas de desenvolvimento e duas de baixa confiabilidade.
import { closeSeason, createCareer, raceFinance, startNextSeason } from '../src/engine/career';
import { contractFor, engineQuote, signEngineContract } from '../src/engine/engines';
import { simulateWeekend } from '../src/engine/flow';
import {
  abandonOwnEngine, activeProject, engineProjects, estimateFromResearch, ownEngineEffectiveRel, ownEnginePenalty, ownEnginePreview,
  ownEngineReport, ownEngineRisk, setOwnEngineFunding, startOwnEngine, startOwnEngineUpgrade,
} from '../src/engine/powerunit';
import { ENGINE_REASONS } from '../src/engine/race';
import type { Career, OwnEngineProject } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };
const PT = 'rbr'; // Red Bull: cliente da Renault em 2010
const mk = (year = 2010, teamId = PT) => {
  const c = createCareer({ name: 't', year, teamId, difficulty: 'facil', simMode: 'rapido', slot: 't' });
  c.teams[teamId].facilities.factory = 4;
  c.teams[teamId].balance = 300;
  return c;
};
const seasonRuns = (c: Career) => { let g = 0; while (c.phase === 'season' && g++ < 30) { const e = simulateWeekend(c); if (e) { assert(false, e); break; } } };
const nextSeason = (c: Career) => { seasonRuns(c); closeSeason(c); startNextSeason(c, c.phase === 'jobMarket' ? PT : undefined); c.teams[PT].balance = Math.max(c.teams[PT].balance, 300); };
const raceDnfs = (p: OwnEngineProject, y: number) => p.failures.filter((f) => f.year === y && f.session === 'corrida' && f.dnf).length;

// ---------- pré-visualização e requisitos ----------
{
  const c = mk();
  const pv = ownEnginePreview(c, PT);
  assert(pv.ok && pv.plannedDebut === 2013 && pv.initial > 0 && pv.seasonCost.padrao > 0, 'pré-visualização: estreia 2013, custos');
  assert(pv.staff.required > 0 && pv.factory.required > 0, 'mostra a necessidade de especialistas e estrutura');
  assert(!ownEnginePreview(c, 'ferrari').ok, 'equipe de fábrica não precisa de motor próprio');
  const poor = mk(); poor.teams[PT].facilities.factory = 1;
  assert(!ownEnginePreview(poor, PT).ok, 'estrutura técnica insuficiente bloqueia');
  assert(!ownEnginePreview(mk(2019), PT).ok, 'sem tempo de estrear na era histórica');
}

// ---------- potência e confiabilidade independentes ----------
{
  const fast = estimateFromResearch({ power: 100, reliability: 10, efficiency: 50 }, 2013);
  const safe = estimateFromResearch({ power: 20, reliability: 100, efficiency: 50 }, 2013);
  assert(fast.power > safe.power && fast.reliability < safe.reliability, 'potência alta não implica confiabilidade alta');
}

// ---------- linha do tempo completa: 2010 → estreia 2013 ----------
{
  const c = mk();
  const before = c.teams[PT].balance;
  const r = startOwnEngine(c, PT, { name: 'RB-PU', focus: 'potencia', funding: 'intenso' });
  const p = r.project!;
  assert(r.ok && p.stage === 1 && p.plannedDebut === 2013, `projeto iniciado (${r.msg})`);
  assert(c.teams[PT].balance < before, 'investimento inicial cobrado');
  assert(c.teams[PT].engine === 'renault', 'segue com a Renault durante o desenvolvimento');
  assert(!startOwnEngine(c, PT, { focus: 'equilibrio', funding: 'padrao' }).ok, 'um projeto por vez');
  // contratos: o externo não pode invadir 2013
  assert(engineQuote(c, PT, 'renault', 3).status === 'motor-proprio', 'contrato externo até 2013 bloqueado');
  const ok2 = engineQuote(c, PT, 'renault', 2);
  assert(ok2.ok && ok2.endYear === 2012, 'contrato externo até 2012 permitido');
  signEngineContract(c, PT, 'renault', 2, 'jogador');

  seasonRuns(c);
  assert(c.teams[PT].engine === 'renault' && p.stage === 1 && p.stageProgress >= 99.5, `2010: etapa 1 concluída sem pular etapa (${p.stageProgress}%)`);
  assert(raceFinance(c, c.teams[PT]).items.ownEngine > 0, 'finanças cobram o desenvolvimento');
  closeSeason(c); startNextSeason(c);
  assert(c.year === 2011 && p.stage === 2 && c.teams[PT].engine === 'renault', '2011: construção e engenharia, motor Renault');
  nextSeason(c);
  assert(c.year === 2012 && p.stage === 3 && c.teams[PT].engine === 'renault', '2012: testes e homologação, motor Renault');
  assert(p.log.some((l) => l.kind === 'teste') && p.log.some((l) => l.kind === 'problema'), 'histórico de testes e problemas');
  assert(!contractFor(c, PT, 2013), 'sem contrato externo para 2013');
  nextSeason(c);
  assert(c.year === 2013 && p.stage === 4 && p.debutYear === 2013, '2013: motor homologado e estreando');
  assert(c.teams[PT].engine === 'proprio' && c.teams[PT].works && c.teams[PT].engineLabel === 'RB-PU', 'Red Bull usa o motor próprio');
  assert(p.debutYear! - p.startYear >= 3, 'pelo menos três temporadas de desenvolvimento');
  assert(p.power >= 85, `potência competitiva já na estreia (${p.power})`);

  // estreia: baixa confiabilidade e abandonos regulares
  const pen13 = ownEnginePenalty(c, p, 2013);
  assert(pen13 >= 24 * 0.65 && Math.abs(c.teams[PT].engineRel! - ownEngineEffectiveRel(c, p)) < 0.15, `penalidade na estreia (${pen13}; ${c.teams[PT].engineRel} x ${ownEngineEffectiveRel(c, p)})`);
  assert(ownEngineRisk(c, c.teams[PT], 'monza') > 0, 'risco extra de falha em corrida');
  assert(startOwnEngineUpgrade(c, PT, 'confiabilidade').ok, 'atualização de confiabilidade iniciada');
  seasonRuns(c);
  const races = c.results.length;
  const dnf13 = raceDnfs(p, 2013);
  const others = c.results.reduce((a, ev) => a + ev.race.filter((x) => x.t !== PT && x.status === 'DNF' && ENGINE_REASONS.includes(x.reason ?? '')).length, 0) / ((c.teamOrder.length - 1) * 2);
  const events13 = p.failures.filter((f) => f.year === 2013 && f.session === 'corrida').length;
  assert(dnf13 >= 2 && events13 >= 5 && dnf13 < races * 2 * 0.7, `2013: falhas e abandonos regulares, mas não em todas as corridas (${events13} falhas, ${dnf13} abandonos em ${races} GPs)`);
  assert(dnf13 / 2 > others * 2, `muito mais quebras que os fabricantes estabelecidos (${dnf13 / 2} x ${others.toFixed(2)} por carro)`);
  assert(p.failures.some((f) => f.session === 'treino'), 'quebras nos treinos');
  assert((p.done.confiabilidade ?? 0) >= 1 && ownEnginePenalty(c, p, 2013) >= 24 * 0.65, 'atualização não elimina a penalidade inicial');
  closeSeason(c); startNextSeason(c);
  const pen14 = ownEnginePenalty(c, p, 2014);
  assert(c.year === 2014 && c.teams[PT].engine === 'proprio' && p.engineType === 'V6H', '2014: unidade adaptada ao regulamento híbrido');
  assert(pen14 >= 15 * 0.65 && pen14 < pen13, `2014: confiabilidade ainda limitada (${pen14})`);
  nextSeason(c);
  const pen15 = ownEnginePenalty(c, p, 2015);
  assert(pen15 <= 8 && ownEngineEffectiveRel(c, p) > ownEngineEffectiveRel(c, p, 2013), `2015: confiabilidade evolui (${pen15})`);
  const rep = ownEngineReport(c, p);
  assert(rep.length === 3 && rep[0].dnfs === dnf13 && rep[0].race === events13 && rep[0].year === 2013, 'relatório por temporada de uso');
}

// ---------- orçamento reduzido: atraso; nunca sem fornecedor ----------
{
  const c = mk();
  const p = startOwnEngine(c, PT, { focus: 'equilibrio', funding: 'minimo' }).project!;
  c.teams[PT].balance = -50; // sem caixa, o trabalho desacelera
  seasonRuns(c);
  c.teams[PT].balance = -50;
  closeSeason(c); startNextSeason(c);
  assert(p.stage === 1 && p.plannedDebut === 2014, `etapa incompleta adia a estreia (${p.stageProgress}%, ${p.plannedDebut})`);
  assert(c.teams[PT].engine === 'renault', 'segue com fornecedor externo');
  assert(setOwnEngineFunding(c, PT, 'intenso') === null && p.funding === 'intenso', 'investimento ajustável');
  assert(abandonOwnEngine(c, PT) === null && !activeProject(c, PT), 'projeto abandonado');
}

// ---------- IA: mesmas regras ----------
{
  const c = mk(2010, 'williams');
  c.teams.mclaren.facilities.factory = 4;
  const r = startOwnEngine(c, 'mclaren', { focus: 'equilibrio', funding: 'padrao' });
  assert(r.ok, `IA inicia projeto (${r.msg})`);
  nextSeason(c);
  assert(c.teams.mclaren.engine === 'mercedes', 'IA não usa o motor antes da conclusão');
  nextSeason(c); nextSeason(c);
  const p = activeProject(c, 'mclaren')!;
  assert(c.year === 2013 && p.debutYear === 2013 && c.teams.mclaren.engine === 'proprio', 'IA estreia em 2013');
  assert(ownEnginePenalty(c, p, 2013) >= 24 * 0.65, 'IA também sofre a penalidade inicial');
}

// ---------- saves ----------
{
  const c = mk();
  startOwnEngine(c, PT, { focus: 'confiabilidade', funding: 'padrao' });
  const copy = JSON.parse(JSON.stringify(c)) as Career;
  assert(engineProjects(copy).length === 1 && activeProject(copy, PT)?.focus === 'confiabilidade', 'projeto preservado no save');
  const legacy = mk(); delete legacy.engineProjects;
  assert(engineProjects(legacy).length === 0 && !simulateWeekend(legacy), 'save antigo sem projetos funciona');
}

if (failures) { console.error(`${failures} falha(s) nos testes do motor próprio.`); process.exit(1); }
console.log('TESTES DO MOTOR PRÓPRIO PASSARAM');
