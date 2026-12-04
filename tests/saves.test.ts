// Testes da personalização de equipes e dos saves paralelos.
import { DRIVERS } from '../src/data/drivers';
import { SEASONS } from '../src/data/seasons';
import { closeSeason, createCareer, startNextSeason } from '../src/engine/career';
import { simulateWeekend } from '../src/engine/flow';
import { lineupLock, lineupPool, replaceSeat, swapStarters, validateLineups } from '../src/engine/lineups';
import { teamDrivers } from '../src/engine/people';
import { cloneCareer, renameCareer, saveKind } from '../src/engine/saves';
import type { Career } from '../src/engine/types';

let failures = 0;
const assert = (cond: unknown, msg: string) => { if (!cond) { failures++; console.error('FALHA:', msg); } };
const mk = (alt = false, year = 2010, teamId = 'williams') =>
  createCareer({ name: 'Original', year, teamId, difficulty: 'realista', simMode: 'rapido', slot: 'slot1', alt });
const seasonRuns = (c: Career) => { let g = 0; while (c.phase === 'season' && g++ < 30) { const e = simulateWeekend(c); if (e) { assert(false, e); break; } } };

// ---------- tipo do save ----------
{
  const main = mk();
  assert(saveKind(main) === 'main' && saveKind(mk(true)) === 'alt', 'nova carreira principal / alternativa');
  const legacy = mk(); delete legacy.save;
  assert(saveKind(legacy) === 'main', 'save antigo sem identificação é tratado como principal');
  assert(lineupLock(main), 'save principal não permite personalizar equipes');
  const err = replaceSeat(main, 'ferrari', teamDrivers(main, 'ferrari')[0], 'hamilton');
  assert(!err.ok && main.drivers.hamilton.teamId === 'mclaren', 'save principal recusa a troca');
}

// ---------- personalização de equipes ----------
{
  const c = mk(true);
  assert(!lineupLock(c), 'liberado antes do primeiro GP');
  const [fa] = teamDrivers(c, 'ferrari');
  const [mb] = teamDrivers(c, 'mercedes');
  // troca entre equipes
  let r = swapStarters(c, fa, 'hamilton');
  assert(r.ok && c.drivers.hamilton.teamId === 'ferrari' && c.drivers[fa].teamId === 'mclaren', `troca Ferrari x McLaren: ${r.msg}`);
  // do banco para a equipe: o titular vai para o banco
  const free = lineupPool(c).find((d) => !c.drivers[d].reserveOf)!;
  r = replaceSeat(c, 'mercedes', mb, free);
  assert(r.ok && c.drivers[free].teamId === 'mercedes' && !c.drivers[mb].teamId, 'piloto do banco assume a vaga');
  assert(lineupPool(c).includes(mb), 'piloto substituído fica disponível no banco');
  // reserva promovido em outra equipe deixa de ser reserva
  const res = Object.values(c.drivers).find((d) => d.reserveOf)?.id;
  if (res) { replaceSeat(c, 'hrt', teamDrivers(c, 'hrt')[0], res); assert(c.drivers[res].teamId === 'hrt' && !c.drivers[res].reserveOf, 'reserva vira titular'); }
  // a dupla da própria equipe do jogador também pode mudar
  r = replaceSeat(c, 'williams', teamDrivers(c, 'williams')[0], 'alonso');
  assert(r.ok && teamDrivers(c, 'williams').includes('alonso'), 'jogador escala Alonso na Williams');
  // pilotos de outras épocas, só no modo livre
  const old = Object.keys(DRIVERS).find((d) => !lineupPool(c).includes(d) && lineupPool(c, true).includes(d));
  if (old) assert(replaceSeat(c, 'caterham', teamDrivers(c, 'caterham')[0], old).ok, 'piloto de outra época entra no modo livre');
  // nenhum piloto em duas equipes e todas com dois titulares
  assert(validateLineups(c).length === 0, `escalações válidas: ${validateLineups(c).join('; ')}`);
  const seen = new Set<string>();
  for (const t of c.teamOrder) for (const d of teamDrivers(c, t)) { assert(!seen.has(d), `${d} em duas equipes`); seen.add(d); }
  assert(!replaceSeat(c, 'ferrari', 'vettel', 'massa').ok, 'recusa substituir quem não é titular da equipe');
  assert(c.save?.edits && c.save.edits >= 4, 'contagem de alterações');
  // a temporada roda com as novas duplas e depois trava a edição
  assert(!simulateWeekend(c), 'GP com escalações personalizadas');
  assert(c.results[0].race.some((x) => x.d === 'alonso' && x.t === 'williams'), 'Alonso correu pela Williams');
  assert(c.results[0].race.some((x) => x.d === 'hamilton' && x.t === 'ferrari'), 'Hamilton correu pela Ferrari');
  assert(lineupLock(c), 'edição travada depois do primeiro GP');
  seasonRuns(c);
  closeSeason(c);
  startNextSeason(c);
  assert(validateLineups(c).length === 0, `${c.year}: escalações válidas após a virada`);
  assert(c.drivers.hamilton.teamId === 'mclaren', 'sem "manter duplas", a IA volta à escalação histórica');
}
// manter as duplas nas próximas temporadas
{
  const c = mk(true);
  c.save!.keepLineups = true;
  swapStarters(c, teamDrivers(c, 'ferrari')[0], 'hamilton');
  swapStarters(c, teamDrivers(c, 'rbr')[0], 'button');
  seasonRuns(c); closeSeason(c); startNextSeason(c);
  assert(c.drivers.hamilton.teamId === 'ferrari' && c.drivers.button.teamId === 'rbr', `${c.year}: duplas personalizadas mantidas`);
  assert(validateLineups(c).length === 0, `${c.year}: escalações válidas com duplas mantidas: ${validateLineups(c).join('; ')}`);
  assert(!lineupLock(c), 'nova temporada libera a edição de novo');
}

// ---------- saves paralelos ----------
{
  const orig = mk();
  seasonRuns(orig); // avança um pouco a carreira original
  const before = JSON.stringify(orig);
  const copy = cloneCareer(orig, 'slot2', 'Universo B');
  assert(copy.id !== orig.id && copy.slot === 'slot2' && copy.name === 'Universo B', 'cópia com id, espaço e nome próprios');
  assert(saveKind(copy) === 'alt' && copy.save?.parentId === orig.id && copy.save.parentName === 'Original', 'cópia é alternativa ligada à origem');
  assert(copy.results.length === orig.results.length && copy.history.length === orig.history.length, 'cópia mantém resultados e histórico');
  // alterações na cópia não tocam o original
  closeSeason(copy); startNextSeason(copy);
  swapStarters(copy, teamDrivers(copy, 'ferrari')[0], teamDrivers(copy, 'williams')[0]);
  seasonRuns(copy);
  copy.teams[copy.playerTeamId].balance += 999;
  copy.drivers.vettel.contractEnd = 2099;
  renameCareer(copy, 'Universo B2');
  assert(JSON.stringify(orig) === before, 'o save original não foi modificado pela cópia');
  // duas cópias também são independentes entre si
  const c2 = cloneCareer(orig, 'slot3');
  const c3 = cloneCareer(orig, 'slot4');
  c2.drivers.alonso.morale = 1;
  assert(c3.drivers.alonso.morale !== 1 && orig.drivers.alonso.morale !== 1, 'cópias não compartilham dados');
  assert(c2.name === 'Original (alternativa)', 'nome padrão da cópia');
  // a cópia de uma alternativa aponta para ela
  const c4 = cloneCareer(copy, 'slot5');
  assert(c4.save?.parentId === copy.id && c4.save.parentName === 'Universo B2', 'cópia de cópia');
  assert(renameCareer(copy, '   ') && copy.name === 'Universo B2', 'nome vazio é recusado');
}
// todas as temporadas aceitam carreira alternativa
for (const y of Object.keys(SEASONS).map(Number)) {
  const c = mk(true, y, SEASONS[y].teams[0].id);
  const [t1, t2] = c.teamOrder;
  assert(swapStarters(c, teamDrivers(c, t1)[0], teamDrivers(c, t2)[1]).ok && validateLineups(c).length === 0, `${y}: troca válida`);
}

console.log(failures ? `${failures} FALHA(S)` : 'TESTES DE ESCALAÇÕES E SAVES PARALELOS PASSARAM');
process.exit(failures ? 1 : 0);
