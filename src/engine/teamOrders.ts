import { DRIVERS } from '../data/drivers';
import { ratingsOf } from './people';
import { Rng, clamp } from './rng';
import type { CarRun, Career, RaceState, TeamOrders } from './types';

// Ordens de equipe do jogador. Todas são opcionais e nenhuma é garantida:
// o piloto pode desobedecer conforme a moral, o ritmo e o momento da corrida.

export const SWAP_LAPS = 4;
export const DEFEND_LAPS = 6;

const last = (d: string) => DRIVERS[d]?.name.split(' ').slice(-1)[0] ?? d;
const first = (d: string) => DRIVERS[d]?.name.split(' ')[0] ?? d;

export function radio(race: RaceState, text: string) {
  race.events.push({ lap: race.lap, type: 'radio', text, player: true });
  if (race.events.length > 250) race.events.splice(0, race.events.length - 250);
}

export function emptyOrders(): TeamOrders {
  return { fight: 'free', swap: null, pitPriority: null, defend: null };
}

export function ordersOf(race: RaceState): TeamOrders {
  if (!race.orders) race.orders = emptyOrders();
  return race.orders;
}

/** Os dois carros do jogador, na ordem atual de corrida. */
export function playerCars(race: RaceState): CarRun[] {
  return race.order.map((d) => race.cars.find((c) => c.d === d)!).filter((c) => c.k.player);
}

export function mateOf(race: RaceState, d: string): CarRun | undefined {
  const c = race.cars.find((x) => x.d === d);
  return race.cars.find((x) => x.k.player && x.t === c?.t && x.d !== d);
}

const running = (race: RaceState, d: string) => race.cars.find((c) => c.d === d)?.status === 'run';

/** Ordens só fazem sentido com os dois carros do jogador na pista. */
export function ordersAvailable(race: RaceState) {
  const mine = playerCars(race);
  return !race.finished && mine.length === 2 && mine.every((c) => c.status === 'run');
}

/**
 * Chance de o piloto obedecer a uma ordem que o prejudica.
 * Moral alta e companheiro melhor ajudam; ser mais rápido, mais talentoso
 * ou estar brigando pela vitória no fim da prova reduzem a disposição.
 */
export function obeyChance(career: Career, race: RaceState, d: string, mate: string) {
  const st = career.drivers[d];
  let p = 0.9 + ((st?.morale ?? 60) - 60) * 0.004;
  const me = race.cars.find((c) => c.d === d), other = race.cars.find((c) => c.d === mate);
  if (me && other && me.lastLap > 0 && other.lastLap > 0 && me.lastLap < other.lastLap - 0.3) p -= 0.15;
  const gap = ratingsOf(career, d).overall - ratingsOf(career, mate).overall;
  if (gap > 3) p -= Math.min(0.15, (gap - 3) * 0.03);
  const pos = race.order.indexOf(d) + 1;
  if (race.totalLaps - race.lap <= 5 && pos <= 2) p -= 0.08;
  return clamp(p, 0.45, 0.97);
}

// ---------- Ordens (chamadas pela interface) ----------
export function setHold(race: RaceState, hold: boolean): string | null {
  if (!ordersAvailable(race)) return 'Ordens exigem os dois carros na pista.';
  const o = ordersOf(race);
  if ((o.fight === 'hold') === hold) return null;
  o.fight = hold ? 'hold' : 'free';
  o.rebel = null;
  const [a, b] = playerCars(race);
  radio(race, hold
    ? `📻 Para ${first(a.d)} e ${first(b.d)}: "Mantenham as posições. Nada de disputa entre vocês."`
    : `📻 Para ${first(a.d)} e ${first(b.d)}: "Estão liberados para disputar posição. Com respeito."`);
  return null;
}

export function orderSwap(race: RaceState, yielder: string | null): string | null {
  const o = ordersOf(race);
  if (!yielder) { if (o.swap) radio(race, `📻 Para ${first(o.swap.yield)}: "Esqueça a troca, mantenha a posição."`); o.swap = null; return null; }
  if (!ordersAvailable(race)) return 'Ordens exigem os dois carros na pista.';
  const mate = mateOf(race, yielder)!;
  if (race.order.indexOf(yielder) > race.order.indexOf(mate.d)) return `${last(yielder)} já está atrás de ${last(mate.d)}.`;
  o.swap = { yield: yielder, lapsLeft: SWAP_LAPS, refusals: 0 };
  const between = race.order.indexOf(mate.d) - race.order.indexOf(yielder) - 1;
  radio(race, `📻 Para ${first(yielder)}: "${first(mate.d)} está mais rápido, deixe-o passar."${between > 0 ? ` (${between} carro${between > 1 ? 's' : ''} entre eles)` : ''}`);
  return null;
}

export function setPitPriority(race: RaceState, d: string | null): string | null {
  const o = ordersOf(race);
  if (d && !running(race, d)) return 'Piloto fora da prova.';
  o.pitPriority = d;
  if (d) radio(race, `📻 Box: "Prioridade de parada para ${first(d)}. ${first(mateOf(race, d)!.d)} espera se as paradas coincidirem."`);
  else radio(race, '📻 Box: "Sem prioridade de parada — cada um segue o próprio plano."');
  return null;
}

export function orderDefend(race: RaceState, helper: string | null): string | null {
  const o = ordersOf(race);
  if (!helper) { if (o.defend) radio(race, `📻 Para ${first(o.defend.helper)}: "Pode correr o seu ritmo de novo."`); o.defend = null; return null; }
  if (!ordersAvailable(race)) return 'Ordens exigem os dois carros na pista.';
  const mate = mateOf(race, helper)!;
  if (race.order.indexOf(helper) < race.order.indexOf(mate.d)) return `${last(helper)} precisa estar atrás de ${last(mate.d)} para protegê-lo.`;
  o.defend = { helper, lapsLeft: DEFEND_LAPS };
  radio(race, `📻 Para ${first(helper)}: "Segure quem vem atrás, proteja a posição do ${first(mate.d)}."`);
  return null;
}

// ---------- Efeitos na simulação (chamados por stepLap) ----------
/** Encerra ordens que dependem dos dois carros quando um deles abandona. */
export function tidyOrders(race: RaceState) {
  const o = race.orders;
  if (!o) return;
  const mine = playerCars(race);
  if (mine.every((c) => c.status === 'run')) return;
  if (o.swap || o.defend) radio(race, '📻 Engenheiro: "Ordens de equipe canceladas — só temos um carro na pista."');
  o.swap = null; o.defend = null; o.fight = 'free';
}

function morale(career: Career, d: string, delta: number) {
  const st = career.drivers[d];
  if (st) st.morale = clamp(Math.round(st.morale + delta), 20, 95);
}

/**
 * Manter posições: decide se o piloto x (mais rápido nesta volta) desiste de
 * atacar o companheiro a. A rebeldia é rara a cada volta, mas cresce se ele
 * ficar preso atrás por muito tempo; depois de desobedecer, corre livre.
 */
export function holdBlocks(career: Career, race: RaceState, x: CarRun, a: CarRun, rng: Rng): boolean {
  const o = race.orders;
  if (!o || o.fight !== 'hold' || !x.k.player || x.t !== a.t) return false;
  if (o.swap?.yield === a.d || o.rebel === x.d) return false;
  const pDisobey = (1 - obeyChance(career, race, x.d, a.d)) * 0.25;
  if (!rng.chance(pDisobey)) return true;
  o.rebel = x.d;
  radio(race, `📻 ${first(x.d)}: "Ele está lento demais, eu vou passar!" — ${last(x.d)} ignora a ordem de manter posição.`);
  morale(career, x.d, -2);
  morale(career, a.d, -3);
  return false;
}
