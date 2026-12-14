// Testes dos contratos de motores: assinatura numa temporada, vigência só na seguinte.
import { SEASONS } from '../src/data/seasons';
import { closeSeason, createCareer, raceFinance, startNextSeason } from '../src/engine/career';
import {
  contractEnd, contractFor, contractStatus, engineContracts, engineQuote, ensureEngineContracts, nextFreeYear,
  rescindEngineContract, signEngineContract,
} from '../src/engine/engines';
import { simulateWeekend } from '../src/engine/flow';
import type { Career } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };
const PT = 'faenza'; // Toro Rosso: Ferrari em 2010
const mk = (year = 2010, teamId = PT) => createCareer({ name: 't', year, teamId, difficulty: 'facil', simMode: 'rapido', slot: 't' });
const seasonRuns = (c: Career) => { let g = 0; while (c.phase === 'season' && g++ < 30) { const e = simulateWeekend(c); if (e) { assert(false, e); break; } } };
const engines = (c: Career) => Object.fromEntries(Object.values(c.teams).map((t) => [t.id, t.engine]));
const noOverlap = (c: Career) => {
  for (const id of Object.keys(c.teams)) {
    const ks = engineContracts(c).filter((k) => k.teamId === id && contractEnd(k) >= k.startYear).sort((a, b) => a.startYear - b.startYear);
    for (let i = 1; i < ks.length; i++) if (ks[i].startYear <= contractEnd(ks[i - 1])) return `${id}: ${ks[i - 1].supplier} x ${ks[i].supplier}`;
  }
  return null;
};

// ---------- exemplo obrigatório: Ferrari em 2010, Renault fechada em 2010 para 2011–2013 ----------
{
  const c = mk();
  assert(contractFor(c, PT, 2010)?.supplier === 'ferrari', 'contrato histórico com a Ferrari em 2010');
  const q = engineQuote(c, PT, 'renault', 3);
  assert(q.ok && q.startYear === 2011 && q.endYear === 2013, `proposta da Renault para 2011–2013 (${q.note})`);
  const r = signEngineContract(c, PT, 'renault', 3, 'jogador');
  const k = r.contract!;
  assert(r.ok && k.signedYear === 2010 && k.startYear === 2011 && k.years === 3, `assinado em 2010, vigência 2011, 3 temporadas (${r.msg})`);
  assert(c.teams[PT].engine === 'ferrari', 'motor de 2010 não muda ao assinar');
  assert(contractStatus(c, k) === 'confirmado', 'situação: confirmado para a próxima temporada');
  assert(c.news.some((n) => n.type === 'engine' && n.text.includes('Renault')), 'notícia do contrato fechado');
  assert(nextFreeYear(c, PT) === 2014 && engineQuote(c, PT, 'mercedes', 1).startYear === 2014, 'novo contrato só depois de 2013');

  const before = engines(c);
  seasonRuns(c);
  assert(c.results.every((ev) => ev.race.length > 0), 'temporada 2010 disputada');
  assert(c.teams[PT].engine === 'ferrari', 'Toro Rosso usou Ferrari até o fim de 2010');
  assert(JSON.stringify(engines(c)) === JSON.stringify(before), 'nenhuma equipe trocou de motor durante 2010');
  // a IA fechou com antecedência o motor de 2011
  for (const t of SEASONS[2011].teams) {
    if (t.id === PT) continue;
    const ak = contractFor(c, t.id, 2011);
    assert(ak && ak.signedYear === 2010 && ak.startYear === 2011, `${t.id}: contrato de 2011 assinado em 2010`);
  }
  assert(!noOverlap(c), `sem contratos sobrepostos (${noOverlap(c)})`);

  closeSeason(c);
  const hist = JSON.stringify(c.history[0]);
  assert(c.history[0].engines?.[PT] === 'ferrari', 'histórico de 2010 registra Ferrari');
  startNextSeason(c);
  assert(c.year === 2011 && c.teams[PT].engine === 'renault' && c.teams[PT].engineLabel.includes('Renault'), 'Renault a partir de 2011');
  assert(!c.teams[PT].works, 'cliente da Renault');
  assert(JSON.stringify(c.history[0]) === hist, 'histórico de 2010 intacto após a virada');
  assert(contractStatus(c, k) === 'vigente' && contractFor(c, PT, 2013)?.id === k.id, 'contrato vigente até 2013');
  assert(c.news.some((n) => n.type === 'engine' && n.text.startsWith('Início da vigência') && n.text.includes('Toro Rosso')), 'notícia da troca na virada');
  const f = raceFinance(c, c.teams[PT]);
  assert(Math.abs(f.items.engine - Math.round((k.cost / c.calendar.length) * 10) / 10) < 0.11, 'finanças cobram o custo do contrato');

  // conflito: o próximo contrato começa depois de 2013
  const q2 = engineQuote(c, PT, 'ferrari', 1);
  assert(q2.startYear === 2014, `novo contrato só em 2014 (${q2.startYear})`);
  const s2 = signEngineContract(c, PT, 'ferrari', 1, 'jogador');
  assert(s2.ok && s2.contract!.startYear === 2014, `Ferrari confirmada para 2014 (${s2.msg})`);
  assert(!noOverlap(c), 'ainda sem sobreposição');
  // rescisão do futuro: cancelado
  const bal = c.teams[PT].balance;
  assert(rescindEngineContract(c, s2.contract!.id).ok && contractStatus(c, s2.contract!) === 'cancelado', 'contrato futuro cancelado');
  assert(c.teams[PT].balance < bal, 'multa de rescisão cobrada');
  // rescisão do vigente: vale até o fim de 2011 e libera 2012
  assert(rescindEngineContract(c, k.id).ok && contractEnd(k) === 2011 && c.teams[PT].engine === 'renault', 'rescisão não muda o motor de 2011');
  assert(nextFreeYear(c, PT) === 2012, 'após a rescisão, o próximo contrato pode começar em 2012');
}

// ---------- sem contrato: fornecedor histórico ----------
{
  const c = mk(2013, 'rbr');
  seasonRuns(c);
  assert(!contractFor(c, 'rbr', 2014) || contractFor(c, 'rbr', 2014)!.origin !== 'jogador', 'jogador não assinou');
  closeSeason(c); startNextSeason(c);
  assert(c.teams.rbr.engine === 'renault', 'Red Bull segue com a Renault (história) em 2014');
  assert(contractFor(c, 'rbr', 2014)?.supplier === 'renault', 'contrato registrado para a temporada');
}

// ---------- disponibilidade e fábrica ----------
{
  const c = mk(2013, 'williams');
  assert(engineQuote(c, 'williams', 'honda', 1).status === 'indisponivel', 'Honda não fornece em 2014');
  assert(engineQuote(c, 'williams', 'cosworth', 1).status === 'indisponivel', 'Cosworth não fornece em 2014');
  assert(engineQuote(c, 'ferrari', 'ferrari', 2).cost === 0, 'equipe de fábrica não paga pelo próprio motor');
  const last = mk(2021, 'williams');
  assert(engineQuote(last, 'williams', 'mercedes', 1).status === 'fim-da-era', 'sem temporada seguinte em 2021');
}

// ---------- saves ----------
{
  const c = mk();
  signEngineContract(c, PT, 'renault', 2, 'jogador');
  const copy = JSON.parse(JSON.stringify(c)) as Career;
  assert(contractFor(copy, PT, 2011)?.supplier === 'renault' && copy.teams[PT].engine === 'ferrari', 'contrato preservado no save');
  const legacy = mk();
  delete legacy.engineContracts;
  ensureEngineContracts(legacy);
  assert(Object.keys(legacy.teams).every((id) => contractFor(legacy, id, 2010)?.supplier === legacy.teams[id].engine), 'save antigo recebe os contratos da temporada');
}

if (failures) { console.error(`${failures} falha(s) nos testes de contratos de motores.`); process.exit(1); }
console.log('TESTES DE CONTRATOS DE MOTORES PASSARAM');
