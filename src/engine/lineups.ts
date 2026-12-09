import { DRIVERS } from '../data/drivers';
import { news, seatDriver } from './career';
import { contractTeam, ensureDriverState, isEligible, ratingsOf, teamDrivers } from './people';
import type { Career } from './types';

// Personalização de equipes: o jogador define livremente as duplas de pilotos
// de todas as escuderias — apenas em carreiras alternativas e antes do início
// de uma temporada, para nunca mexer no save principal nem numa temporada em curso.

export const isAltSave = (c: Career) => c.save?.kind === 'alt';

/** Motivo pelo qual as escalações não podem ser editadas agora (null = pode). */
export function lineupLock(c: Career): string | null {
  if (!isAltSave(c)) return 'A personalização de equipes é exclusiva das carreiras alternativas. Duplique este save para criar uma.';
  if (c.phase !== 'season' || c.round > 0 || c.weekend) return 'As escalações só podem ser alteradas antes do primeiro GP da temporada.';
  return null;
}

/** Faixa de idade aceita para pilotos de fora da época (modo livre). */
const anyEraOk = (id: string, year: number) => { const age = year - DRIVERS[id].born; return age >= 18 && age <= 45; };

/** Pilotos disponíveis no banco (não titulares). Com allEras, inclui pilotos fora da época. */
export function lineupPool(c: Career, allEras = false): string[] {
  return Object.keys(DRIVERS)
    .filter((id) => !c.drivers[id]?.teamId)
    .filter((id) => isEligible(DRIVERS[id], c.year) || (allEras && anyEraOk(id, c.year)))
    .sort((a, b) => ratingsOf(c, b).overall - ratingsOf(c, a).overall);
}

function bump(c: Career) {
  c.save = { kind: 'alt', ...c.save, edits: (c.save?.edits ?? 0) + 1 };
}

/** Desfaz vínculos que deixariam de fazer sentido após a mudança de equipe. */
function detach(c: Career, id: string) {
  const st = c.drivers[id];
  st.nextTeamId = undefined; st.nextSalary = undefined; st.nextContractEnd = undefined;
  if (c.talks) delete c.talks[id];
}

/**
 * Coloca `inId` no lugar de `outId` (titular de `teamId`).
 * - Se `inId` for titular de outra equipe, os dois trocam de equipe.
 * - Se vier do banco (livre ou reserva), `outId` vai para o banco de pilotos.
 */
export function replaceSeat(c: Career, teamId: string, outId: string, inId: string): { ok: boolean; msg: string } {
  const lock = lineupLock(c);
  if (lock) return { ok: false, msg: lock };
  const team = c.teams[teamId];
  if (!team) return { ok: false, msg: 'Equipe inexistente.' };
  if (!DRIVERS[inId]) return { ok: false, msg: 'Piloto inexistente.' };
  if (c.drivers[outId]?.teamId !== teamId) return { ok: false, msg: 'O piloto substituído não é titular desta equipe.' };
  if (inId === outId) return { ok: true, msg: 'Nada mudou.' };
  const st = ensureDriverState(c, inId);
  if (!st.teamId && !isEligible(DRIVERS[inId], c.year) && !anyEraOk(inId, c.year)) return { ok: false, msg: 'Piloto fora da faixa de idade permitida.' };
  const from = st.teamId;
  const engineUses = team.engineUses[outId], penalty = team.enginePenaltyPending[outId];
  detach(c, inId); detach(c, outId);
  if (from) {
    // troca entre equipes: cada um assume o carro (e os motores) do outro
    const other = c.teams[from];
    const otherUses = other.engineUses[inId], otherPen = other.enginePenaltyPending[inId];
    seatDriver(c, inId, teamId, Math.max(c.year, st.contractEnd));
    seatDriver(c, outId, from, Math.max(c.year, c.drivers[outId].contractEnd));
    if (otherUses !== undefined) other.engineUses[outId] = otherUses;
    if (otherPen !== undefined) other.enginePenaltyPending[outId] = otherPen;
  } else {
    seatDriver(c, inId, teamId, c.year);
    const out = c.drivers[outId];
    out.teamId = null; out.reserveOf = null; out.terms = undefined;
  }
  if (engineUses !== undefined) team.engineUses[inId] = engineUses;
  if (penalty !== undefined) team.enginePenaltyPending[inId] = penalty;
  bump(c);
  const msg = from
    ? `${DRIVERS[inId].name} (${c.teams[from].short}) e ${DRIVERS[outId].name} (${team.short}) trocam de equipe.`
    : `${DRIVERS[inId].name} assume o carro da ${team.name}; ${DRIVERS[outId].name} vai para o banco de pilotos.`;
  news(c, 'market', `Escalação personalizada: ${msg}`);
  return { ok: true, msg };
}

/** Troca de lugar dois titulares quaisquer (mesmo de equipes diferentes). */
export function swapStarters(c: Career, a: string, b: string) {
  const ta = c.drivers[a]?.teamId;
  if (!ta) return { ok: false, msg: 'O primeiro piloto não é titular.' };
  return replaceSeat(c, ta, a, b);
}

/** Problemas de consistência nas escalações (lista vazia = tudo certo). */
export function validateLineups(c: Career): string[] {
  const errs: string[] = [];
  for (const t of c.teamOrder) {
    const ds = teamDrivers(c, t);
    if (ds.length !== 2) errs.push(`${c.teams[t]?.name ?? t} tem ${ds.length} titular(es).`);
  }
  for (const st of Object.values(c.drivers)) {
    if (st.teamId && !c.teams[st.teamId]) errs.push(`${DRIVERS[st.id]?.name ?? st.id} está numa equipe inexistente.`);
    if (st.teamId && st.reserveOf) errs.push(`${DRIVERS[st.id]?.name ?? st.id} é titular e reserva ao mesmo tempo.`);
    if (contractTeam(st) && !DRIVERS[st.id]) errs.push(`Piloto desconhecido no grid: ${st.id}.`);
  }
  return errs;
}
