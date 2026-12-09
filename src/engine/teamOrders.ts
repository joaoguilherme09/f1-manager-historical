import { DRIVERS } from '../data/drivers';
import { seatOf } from './contracts';
import { ratingsOf } from './people';
import { Rng, clamp } from './rng';
import type { CarRun, Career, Compound, RaceState, TeamOrders } from './types';

// Ordens de equipe do jogador. Todas são opcionais e nenhuma é garantida:
// o piloto pode desobedecer conforme a moral, o ritmo e o momento da corrida.

export const SWAP_LAPS = 5;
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
  // hierarquia do contrato: o piloto 1 resiste a ceder; o piloto 2 aceita o papel
  const seat = seatOf(career, d), mateSeat = seatOf(career, mate);
  if (seat === 1 && mateSeat !== 1) p -= 0.12;
  else if (seat === 2 && mateSeat === 1) p += 0.06;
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
  o.byContract = false;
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
  const pDisobey = (1 - obeyChance(career, race, x.d, a.d)) * 0.08;
  if (!rng.chance(pDisobey)) return true;
  o.rebel = x.d;
  radio(race, `📻 ${first(x.d)}: "Ele está lento demais, eu vou passar!" — ${last(x.d)} ignora a ordem de manter posição.`);
  morale(career, x.d, -2);
  morale(career, a.d, -3);
  return false;
}

/**
 * Quem deve ceder e está à frente do companheiro, mas longe dele, tira o pé
 * para deixá-lo encostar (gap medido no início da volta).
 */
export function swapLapCost(race: RaceState, c: CarRun) {
  const o = race.orders;
  if (!o?.swap || o.swap.yield !== c.d || race.sc) return 0;
  const mate = mateOf(race, c.d);
  if (!mate || mate.status !== 'run' || race.order.indexOf(mate.d) !== race.order.indexOf(c.d) + 1) return 0;
  const gap = mate.cum - c.cum;
  return gap > 2.5 ? Math.min(2, (gap - 2) * 0.6) : 0;
}

/**
 * Troca de posições: quando o piloto que deve ceder está logo à frente do
 * companheiro (até 3s), ele tira o pé e perde alguns décimos. Pode recusar;
 * após duas recusas ou o prazo acabar, a ordem é cancelada.
 * Reordena `still` (carros na pista, ordenados pelo tempo) e ajusta newCum.
 */
export function applySwap(career: Career, race: RaceState, still: CarRun[], newCum: Map<string, number>, rng: Rng, neutralized: boolean) {
  const o = race.orders;
  if (!o?.swap) return;
  const y = o.swap.yield;
  const mate = mateOf(race, y);
  const yi = still.findIndex((c) => c.d === y), bi = mate ? still.findIndex((c) => c.d === mate.d) : -1;
  if (!mate || yi < 0 || bi < 0) { o.swap = null; return; }
  if (bi < yi) {
    radio(race, `📻 ${first(mate.d)} já está à frente de ${first(y)}. Troca concluída.`);
    o.swap = null;
    return;
  }
  if (neutralized) return; // sem trocas com SC/VSC: espera a bandeira verde
  const gap = newCum.get(mate.d)! - newCum.get(y)!;
  if (bi === yi + 1 && gap < 3) {
    if (rng.chance(obeyChance(career, race, y, mate.d))) {
      const lead = newCum.get(y)!;
      newCum.set(mate.d, Math.min(newCum.get(mate.d)!, lead - 0.1));
      newCum.set(y, lead + rng.range(0.4, 0.9));
      still.sort((a, b) => newCum.get(a.d)! - newCum.get(b.d)!);
      radio(race, `📻 ${first(y)}: "Entendido." — ${last(y)} abre passagem e ${last(mate.d)} assume a posição. Equipe: "Agora mantenham as posições."`);
      morale(career, y, -3);
      morale(career, mate.d, 1);
      o.swap = null;
      o.fight = 'hold'; // quem cedeu não pode devolver a ultrapassagem
      o.rebel = null;
      return;
    }
    o.swap.refusals++;
    radio(race, o.swap.refusals >= 2
      ? `📻 ${first(y)} se recusa outra vez a ceder a posição. A equipe desiste da troca.`
      : `📻 ${first(y)}: "Por quê? Eu também estou rápido!" — ${last(y)} não abre passagem.`);
    if (o.swap.refusals >= 2) { morale(career, y, -2); morale(career, mate.d, -3); o.swap = null; return; }
  }
  o.swap.lapsLeft--;
  if (o.swap && o.swap.lapsLeft <= 0) {
    radio(race, `📻 Engenheiro: "Não deu para inverter ${last(y)} e ${last(mate.d)} — mantenham as posições."`);
    o.swap = null;
  }
}

export interface PitCall { c: CarRun; target: Compound; manual: boolean; delay?: number }

function urgentStop(race: RaceState, c: CarRun) {
  const dry = c.tyre === 'SS' || c.tyre === 'S' || c.tyre === 'M' || c.tyre === 'H';
  return c.damage >= 0.3 || (dry && race.wetness >= 0.15) || (!dry && race.wetness < 0.13);
}

/**
 * A prioridade definida em contrato não vale a qualquer custo: se o piloto prioritário
 * estiver muito atrás do companheiro ou os pneus do outro estiverem bem mais gastos,
 * a equipe não segura o carro que está à frente.
 */
function waiveReason(race: RaceState, p: CarRun, other: CarRun): string | null {
  if (race.order.indexOf(p.d) > race.order.indexOf(other.d) && p.cum - other.cum > 20) return `${last(p.d)} está muito atrás de ${last(other.d)}`;
  if (other.tyreAge > p.tyreAge + 8) return `os pneus de ${last(other.d)} estão bem mais gastos`;
  return null;
}

/**
 * Prioridade de box: se os dois carros do jogador forem parar na mesma volta,
 * o piloto prioritário entra primeiro. O outro fica mais uma volta na pista;
 * se a parada dele for urgente ou pedida manualmente, ele para logo atrás e
 * espera o companheiro sair (parada dupla, alguns segundos a mais).
 */
export function resolvePitPriority(race: RaceState, calls: PitCall[], rng: Rng): PitCall[] {
  const prio = race.orders?.pitPriority;
  const p = calls.find((x) => x.c.d === prio && x.c.k.player);
  const other = p && calls.find((x) => x.c.k.player && x.c.t === p.c.t && x.c.d !== p.c.d);
  if (!p || !other) return calls;
  const waived = race.orders?.byContract ? waiveReason(race, p.c, other.c) : null;
  if (waived) {
    radio(race, `📻 Box: "Prioridade contratual de ${first(p.c.d)} suspensa nesta volta: ${waived}. Os dois seguem o próprio plano."`);
    return calls;
  }
  const rest = calls.filter((x) => x !== p && x !== other);
  if (!other.manual && !urgentStop(race, other.c)) {
    radio(race, `📻 Box: "${first(other.c.d)}, fique fora! Box para ${first(p.c.d)} primeiro."`);
    return [p, ...rest];
  }
  other.delay = rng.range(2.5, 4.5);
  radio(race, `📻 Box: "Parada dupla! ${first(p.c.d)} primeiro, ${first(other.c.d)} espera atrás."`);
  return [p, other, ...rest];
}

/** O escudeiro só protege se estiver logo atrás do companheiro (ordem do início da volta). */
export function defending(race: RaceState, d: string) {
  const o = race.orders;
  if (!o?.defend || o.defend.helper !== d) return false;
  const mate = mateOf(race, d);
  return !!mate && race.order.indexOf(d) === race.order.indexOf(mate.d) + 1;
}

/** Linhas defensivas custam tempo ao escudeiro. */
export function defendLapCost(race: RaceState, c: CarRun) {
  return defending(race, c.d) ? 0.2 : 0;
}

/** Multiplicador da chance de um rival (x) passar o carro a. */
export function defendFactor(race: RaceState, x: CarRun, a: CarRun) {
  return x.t !== a.t && defending(race, a.d) ? 0.45 : 1;
}

/** Fim da volta: conta o prazo da defesa e avisa quando acaba ou perde o efeito. */
export function tickDefend(race: RaceState) {
  const o = race.orders;
  if (!o?.defend) return;
  const h = o.defend.helper, mate = mateOf(race, h);
  o.defend.lapsLeft--;
  if (o.defend.lapsLeft <= 0) {
    radio(race, `📻 Para ${first(h)}: "Ótimo trabalho segurando o pelotão. Volte ao seu ritmo."`);
    o.defend = null;
  } else if (mate && race.order.indexOf(h) !== race.order.indexOf(mate.d) + 1 && race.order.indexOf(h) > race.order.indexOf(mate.d)) {
    if (o.defend.lapsLeft === DEFEND_LAPS - 1) radio(race, `📻 ${first(h)}: "Não estou colado no ${first(mate.d)}, vou tentar me aproximar."`);
  }
}

/**
 * Rádio contextual: quando os dois carros do jogador andam colados e o de trás
 * está mais rápido, o engenheiro (ou o próprio piloto) avisa — no máximo a
 * cada 8 voltas. Sem ordem ativa, a corrida pausa para a decisão (se a pausa
 * automática estiver ligada).
 */
export function teammateRadio(career: Career, race: RaceState, neutralized: boolean) {
  if (!ordersAvailable(race) || neutralized || race.totalLaps - race.lap <= 3 || race.lap < 3) return;
  if (race.lap - (race.radioLap ?? -99) < 8) return;
  const [a, b] = playerCars(race);
  if (race.order.indexOf(b.d) !== race.order.indexOf(a.d) + 1) return;
  const gap = b.cum - a.cum, faster = a.lastLap - b.lastLap;
  if (gap > 1.2 || faster < 0.25) return;
  const o = ordersOf(race);
  if (o.swap) return;
  race.radioLap = race.lap;
  if (o.fight === 'hold') {
    radio(race, `📻 ${first(b.d)}: "Estou ${faster.toFixed(1)}s mais rápido que o ${first(a.d)}. Me deixem passar!"`);
    return;
  }
  radio(race, `📻 Engenheiro: "${last(b.d)} está a ${gap.toFixed(1)}s do ${last(a.d)} e ${faster.toFixed(1)}s mais rápido por volta. Inverter ou deixar disputar?"`);
  if (career.autoPause) race.pausedFor = `${last(b.d)} está mais rápido e colado em ${last(a.d)} — use as ordens de equipe se quiser intervir.`;
}
