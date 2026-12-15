import { DRIVERS } from '../data/drivers';
import { getRegs } from '../data/regulations';
import { DRY_ORDER, SOFTNESS } from '../data/tyres';
import { getTrack } from '../data/tracks';
import { computeAttrs, staffRating, trackScore } from './car';
import { ratingsOf } from './people';
import { applySwap, defendFactor, defendLapCost, emptyOrders, holdBlocks, resolvePitPriority, swapLapCost, teammateRadio, tickDefend, tidyOrders, type PitCall } from './teamOrders';
import { contractPitPriority } from './contracts';
import { OWN_ENGINE_REASONS, logOwnEngineFailure, ownEngineEfficiencyGain, ownEngineFailure, ownEngineRisk } from './powerunit';
import { Rng, clamp, round1 } from './rng';
import { careerEventRegs, eventRegs, isDryCompound, nearestAllowed, roleOf } from './tyres';
import type { CarRun, Career, Compound, DryCompound, DriveMode, PracticeState, RaceEntryResult, RaceEvent, RaceState, Regulations, TrackDef } from './types';

// ---------- Modelo de pneus ----------
// Papéis do GP (macio / médio / duro) com a mesma base de antes; cada composto ainda recebe o
// ajuste de maciez (tyreShift) do seu lugar na gama histórica: mais macio = mais rápido, desgasta
// mais e dura menos. Compostos fora da seleção (saves antigos) usam o papel mais próximo.
const SHIFT_RATE = 1.2, SHIFT_CLIFF = 1.2, SHIFT_PACE = 0.3;
export function tyreModel(regs: Regulations, track: TrackDef) {
  const wear = regs.degMult * track.tyreWear;
  const sel = regs.dryCompounds as DryCompound[];
  const two = sel.length === 2;
  const f = Math.pow(wear, 0.8);
  const role = {
    soft: { rate: 0.075, cliff: two ? 19 : 17, min: 7, off: 0 },
    medium: { rate: 0.05, cliff: 27, min: 10, off: 0.55 },
    hard: { rate: 0.032, cliff: two ? 34 : 38, min: 14, off: two ? 0.85 : 1.0 },
  };
  const rate = { I: 0.05, W: 0.04 } as Record<Compound, number>;
  const cliff = { I: 40, W: 40 } as Record<Compound, number>;
  const offset = { I: 0, W: 0 } as Record<Compound, number>;
  for (const c of DRY_ORDER) {
    let r = roleOf(sel, c);
    let sh = regs.tyreShift?.[c] ?? 0;
    if (!r) {
      // fora da seleção: posição relativa ao composto mais próximo do GP
      const near = sel.reduce((b, o) => (Math.abs(SOFTNESS[o] - SOFTNESS[c]) < Math.abs(SOFTNESS[b] - SOFTNESS[c]) ? o : b), sel[0]);
      r = roleOf(sel, near)!;
      sh = (regs.tyreShift?.[near] ?? 0) + (SOFTNESS[c] - SOFTNESS[near]);
    }
    sh = clamp(sh, -2.5, 2.5);
    const b = role[r];
    rate[c] = b.rate * wear * Math.pow(SHIFT_RATE, sh);
    cliff[c] = Math.max(4, Math.max(b.min, b.cliff / f) / Math.pow(SHIFT_CLIFF, sh));
    offset[c] = b.off - SHIFT_PACE * sh;
  }
  return { rate, cliff, offset };
}

export function tyreDeg(tm: ReturnType<typeof tyreModel>, c: Compound, age: number, mult: number) {
  const cl = tm.cliff[c];
  return tm.rate[c] * mult * age + (age > cl ? 0.1 * Math.pow(age - cl, 1.5) : 0);
}

export function tyreWearPct(tm: ReturnType<typeof tyreModel>, c: Compound, age: number) {
  return clamp(Math.round((age / tm.cliff[c]) * 72), 0, 100);
}

function weatherPenalty(c: Compound, w: number) {
  if (c === 'I') return w < 0.5 ? 2.8 * (1 - w / 0.5) : w > 0.75 ? (w - 0.75) * 16 : 0;
  if (c === 'W') return w < 0.85 ? 5.5 * (1 - w / 0.85) : 0;
  return w <= 0.12 ? 0 : (w - 0.12) * 45;
}

const isDry = isDryCompound;

// ---------- Estratégia ----------
interface Plan { stops: number[]; tyres: Compound[]; cost: number }

function bestPlans(regs: Regulations, track: TrackDef, fromLap: number, totalLaps: number, start: Compound, used: Compound[], pitLoss: number, mandatory: boolean): Plan[] {
  const tm = tyreModel(regs, track);
  const comps = regs.dryCompounds;
  const remaining = totalLaps - fromLap;
  const plans: Plan[] = [];
  const maxStints = remaining > 40 ? 4 : remaining > 18 ? 3 : 2;
  const seqs: Compound[][] = [[start]];
  for (let n = 2; n <= maxStints; n++) {
    const prev = seqs.filter((s) => s.length === n - 1);
    for (const s of prev) for (const c of comps) seqs.push([...s, c]);
  }
  for (const seq of seqs) {
    const all = new Set([...used.filter(isDry), ...seq]);
    if (mandatory && all.size < 2 && !used.some((u) => !isDry(u))) continue;
    const cl = seq.map((c) => tm.cliff[c]);
    const sum = cl.reduce((a, b) => a + b, 0);
    let lens = cl.map((c) => (remaining * c) / sum);
    if (lens.some((l, i) => l > cl[i] * 1.08)) continue;
    lens = lens.map((l) => Math.max(1, Math.round(l)));
    let cost = (seq.length - 1) * pitLoss;
    seq.forEach((c, i) => { cost += tm.offset[c] * lens[i] + (tm.rate[c] * lens[i] * lens[i]) / 2; });
    const stops: number[] = [];
    let acc = fromLap;
    for (let i = 0; i < seq.length - 1; i++) { acc += lens[i]; stops.push(acc); }
    plans.push({ stops, tyres: seq.slice(1), cost });
  }
  if (!plans.length) {
    // fallback: duas paradas com o composto mais duro
    const h = comps[comps.length - 1];
    const a = fromLap + Math.round(remaining / 3), b = fromLap + Math.round((remaining * 2) / 3);
    plans.push({ stops: [a, b], tyres: [h, h === start ? comps[0] : h], cost: 9999 });
  }
  return plans.sort((a, b) => a.cost - b.cost);
}

function chooseStartCompound(regs: Regulations, track: TrackDef, laps: number, pitLoss: number, rng: Rng, kind: 'sprint' | 'race'): Compound {
  const dry = regs.dryCompounds;
  if (kind === 'sprint') return rng.chance(0.6) && dry.length >= 3 ? dry[1] : dry[0];
  let best: { c: Compound; cost: number } | null = null;
  for (const c of regs.dryCompounds) {
    const p = bestPlans(regs, track, 0, laps, c, [], pitLoss, true)[0];
    const cost = p.cost + rng.range(0, 4);
    if (!best || cost < best.cost) best = { c, cost };
  }
  return best!.c;
}

// ---------- Inicialização ----------
export interface RaceInit {
  grid: string[];
  kind: 'sprint' | 'race';
  laps: number;
  rainChance: number;
  seed: number;
  practice?: PracticeState;
  startTyres?: Record<string, Compound>;
}

export function initRace(career: Career, round: number, init: RaceInit): RaceState {
  const ev = career.calendar[round];
  const track = getTrack(ev.track);
  const regs = eventRegs(career.year, round);
  const rng = new Rng(init.seed);
  const baseLap = track.baseLap * regs.lapFactor;
  const pitLoss = track.pitLoss;

  // Plano de chuva
  let rainPlan: RaceState['rainPlan'] = null;
  if (rng.chance(init.rainChance)) {
    const start = rng.chance(0.3) ? 0 : rng.int(2, Math.floor(init.laps * 0.8));
    rainPlan = { start, end: start + rng.int(Math.min(8, init.laps), Math.max(10, Math.floor(init.laps * 0.6))), peak: rng.range(0.3, 1) };
  }
  const startRain = rainPlan && rainPlan.start === 0 ? rainPlan.peak : 0;
  const wetness = startRain ? clamp(startRain * 0.9, 0, 1) : 0;

  const pitEra = clamp(3.7 - (career.year - 2010) * 0.11, 2.3, 4);
  const cars: CarRun[] = init.grid.map((d, i) => {
    const st = career.drivers[d];
    const team = career.teams[st.teamId!];
    const attrs = computeAttrs(team, career.year);
    const score = trackScore(attrs, track);
    const r = ratingsOf(career, d);
    const eng = staffRating(career, team.id, 'engineer');
    const setup = init.practice?.setup[d] ?? 0.5;
    const drv = 0.65 * r.pace + 0.2 * r.racecraft + 0.15 * r.consistency + (st.morale - 60) * 0.03;
    let pace = baseLap * (0.0013 * (100 - score) + 0.0007 * (100 - drv)) - baseLap * 0.0045 * setup - (eng - 60) * 0.004 + rng.normal(0, 0.22);
    pace -= ownEngineEfficiencyGain(career, team); // eficiência do motor próprio
    if (team.id !== career.playerTeamId) pace += career.difficulty === 'facil' ? 0.15 : career.difficulty === 'dificil' ? -0.1 : 0;
    const tyreMult = clamp(1.25 - attrs.tyreCare / 400 - r.tyre / 400 - (init.practice?.tyreKnow[d] ?? 0.4) * 0.08, 0.7, 1.3);
    const player = team.id === career.playerTeamId;
    return {
      d, t: team.id, grid: i + 1, cum: i * 0.22, lap: 0, lastLap: 0, bestLap: 9999, tyre: regs.dryCompounds[0], tyreAge: 0, usedCompounds: [],
      fuel: regs.fuelKg * (init.kind === 'sprint' ? init.laps / track.laps + 0.05 : 1), mode: 'normal', stops: 0, status: 'run',
      penalty: 0, damage: 0, pitRequest: null, plan: [], planTyres: [], auto: true, pace, inPitThisLap: false, posHistory: [i + 1],
      k: { rel: attrs.reliability, cons: r.consistency, wet: r.wet, tyre: tyreMult, rc: r.racecraft, pit: pitEra + (100 - staffRating(career, team.id, 'pit')) * 0.015, player, eng: ownEngineRisk(career, team, track.id) || undefined },
    };
  });

  const race: RaceState = {
    kind: init.kind, track: track.id, totalLaps: init.laps, lap: 0, cars, order: cars.map((c) => c.d), rng: rng.state,
    sc: null, scCount: 0, vscCount: 0, wetness, rain: startRain, rainTrend: 0, events: [], finished: false, pausedFor: null,
    fastest: null, baseLap, leaderLapTime: baseLap, pitLoss, rainPlan,
  };
  // prioridade nos boxes definida em contrato já vale desde a largada
  const prio = contractPitPriority(career, career.playerTeamId);
  if (prio && cars.some((c) => c.d === prio)) race.orders = { ...emptyOrders(), pitPriority: prio, byContract: true };

  // Pneus de largada e plano
  for (const c of cars) {
    let start: Compound;
    if (wetness >= 0.7) start = 'W';
    else if (wetness >= 0.16) start = 'I';
    else start = init.startTyres?.[c.d] ? nearestAllowed(regs, init.startTyres[c.d]) : chooseStartCompound(regs, track, init.laps, pitLoss, rng, init.kind);
    c.tyre = start;
    c.usedCompounds = [start];
    planFor(race, c, regs, track, rng);
  }
  if (wetness >= 0.65) {
    race.sc = { type: 'SC', lapsLeft: rng.int(2, 4) };
    race.scCount++;
    pushEv(race, 0, 'sc', 'Pista encharcada: largada atrás do Safety Car.');
  } else if (wetness > 0) pushEv(race, 0, 'weather', 'Pista molhada na largada.');
  pushEv(race, 0, 'info', `${init.kind === 'sprint' ? 'Sprint' : 'Corrida'}: ${init.laps} voltas. Luzes apagadas em breve!`);
  race.rng = rng.state;
  return race;
}

function planFor(race: RaceState, c: CarRun, regs: Regulations, track: TrackDef, rng: Rng) {
  if (race.kind === 'sprint' || !isDry(c.tyre)) { c.plan = []; c.planTyres = []; return; }
  const plans = bestPlans(regs, track, race.lap, race.totalLaps, c.tyre, c.usedCompounds, race.pitLoss, true);
  // pequena variação: às vezes a 2ª melhor estratégia
  const alt = plans.length > 1 && race.lap === 0 && !c.k.player && plans[1].cost - plans[0].cost < 6 && rng.chance(0.3);
  const pick = alt ? plans[1] : plans[0];
  const remainingAge = c.tyreAge;
  c.plan = pick.stops.map((s, i) => Math.max(race.lap + 1, s - (i === 0 ? Math.round(remainingAge * 0.5) : 0) + (c.k.player ? 0 : rng.int(-2, 2))));
  c.planTyres = [...pick.tyres];
}

function pushEv(race: RaceState, lap: number, type: RaceEvent['type'], text: string, player = false) {
  race.events.push({ lap, type, text, player });
  if (race.events.length > 250) race.events.splice(0, race.events.length - 250);
}

const name = (d: string) => DRIVERS[d]?.name.split(' ').slice(-1)[0] ?? d;

function mechReason(year: number, rng: Rng) {
  const v8 = ['Motor', 'Câmbio', 'Hidráulica', 'Freios', 'Suspensão', 'Elétrica', 'Superaquecimento', ...(year >= 2011 ? ['KERS'] : [])];
  const hy = ['Unidade de potência', 'MGU-K', 'MGU-H', 'Turbo', 'Câmbio', 'Hidráulica', 'Freios', 'Elétrica', 'Superaquecimento'];
  return rng.pick(year >= 2014 ? hy : v8);
}
export const ENGINE_REASONS = ['Motor', 'Unidade de potência', 'MGU-K', 'MGU-H', 'Turbo'];

function twoCompoundOk(c: CarRun) {
  if (c.usedCompounds.some((u) => !isDry(u))) return true;
  return new Set(c.usedCompounds).size >= 2;
}

function chooseDryCompound(regs: Regulations, track: TrackDef, c: CarRun, remaining: number): Compound {
  const tm = tyreModel(regs, track);
  const opts = [...regs.dryCompounds].reverse(); // do mais duro ao mais macio
  const needDiff = !twoCompoundOk(c) && race_isDryUsed(c);
  let pick: Compound = opts[0];
  for (const o of [...opts].reverse()) { // do mais macio ao mais duro
    if (tm.cliff[o] * 1.05 >= remaining && (!needDiff || !c.usedCompounds.includes(o))) { pick = o; break; }
  }
  if (needDiff && c.usedCompounds.includes(pick)) pick = opts.find((o) => !c.usedCompounds.includes(o)) ?? pick;
  return pick;
}
function race_isDryUsed(c: CarRun) { return c.usedCompounds.every(isDry); }

// ---------- Volta ----------
export function stepLap(career: Career, race: RaceState) {
  if (race.finished) return;
  const regs = careerEventRegs(career);
  const track = getTrack(race.track);
  const tm = tyreModel(regs, track);
  const rng = new Rng(race.rng);
  race.lap += 1;
  const lap = race.lap;
  const left = race.totalLaps - lap;

  // --- clima ---
  const prevW = race.wetness;
  if (race.rainPlan) {
    const p = race.rainPlan;
    const target = lap >= p.start && lap <= p.end ? p.peak * clamp(Math.sin(((lap - p.start + 1) / (p.end - p.start + 2)) * Math.PI) + 0.4, 0.2, 1) : 0;
    race.rain = clamp(race.rain + (target - race.rain) * 0.5 + rng.normal(0, 0.04), 0, 1);
    if (race.rain < 0.05) race.rain = 0;
  }
  race.wetness = clamp(race.wetness + race.rain * 0.22 - (race.rain < 0.05 ? 0.045 : 0), 0, 1);
  if (prevW < 0.12 && race.wetness >= 0.12) { pushEv(race, lap, 'weather', 'Começou a chover! A pista está ficando escorregadia.'); trigger(career, race, 'Chuva começou — considere pneus intermediários.'); }
  if (prevW < 0.7 && race.wetness >= 0.7) pushEv(race, lap, 'weather', 'Chuva forte: condições para pneus de chuva extrema.');
  if (prevW >= 0.2 && race.wetness < 0.2) { pushEv(race, lap, 'weather', 'A pista está secando — trilho seco se formando.'); trigger(career, race, 'Pista secando — hora de voltar aos slicks?'); }

  const running = race.order.map((d) => race.cars.find((c) => c.d === d)!).filter((c) => c.status === 'run');
  const sc = race.sc;
  const gapsBefore = new Map<string, number>();
  running.forEach((c, i) => gapsBefore.set(c.d, i === 0 ? 99 : c.cum - running[i - 1].cum));

  // --- decisões de box ---
  const redRestart = !!race.red;
  // com prioridade de box definida, as paradas da volta são resolvidas juntas
  const priority = !!race.orders?.pitPriority && !redRestart;
  const calls: PitCall[] = [];
  for (const c of running) {
    c.inPitThisLap = false;
    let target: Compound | null = null;
    const manual = !!c.pitRequest;
    if (c.pitRequest) { target = nearestAllowed(regs, c.pitRequest); c.pitRequest = null; } // nunca um composto que não veio ao GP
    else if (c.auto) target = autoPit(race, c, regs, track, tm, rng, left);
    if (!target) continue;
    if (priority) calls.push({ c, target, manual });
    else doPit(career, race, c, target, regs, track, rng, sc?.type ?? null, redRestart);
  }
  for (const call of priority ? resolvePitPriority(race, calls, rng) : []) {
    doPit(career, race, call.c, call.target, regs, track, rng, sc?.type ?? null);
    if (call.delay) call.c.lastLap += call.delay;
  }
  if (redRestart) { race.red = null; pushEv(race, lap, 'sc', 'Corrida retomada: relargada atrás do Safety Car.'); }

  // --- tempos de volta ---
  const newCum = new Map<string, number>();
  const lapTimes = new Map<string, number>();
  const base = race.baseLap;
  for (const c of running) {
    let t = base + c.pace;
    t += c.fuel * 0.032;
    const degMult = c.k.tyre * (c.mode === 'push' ? 1.3 : c.mode === 'save' ? 0.75 : 1) * (isDry(c.tyre) ? 1 : race.wetness < 0.2 ? 3 : 1);
    t += tyreModel(regs, track).offset[c.tyre] + tyreDeg(tm, c.tyre, c.tyreAge, degMult);
    t += weatherPenalty(c.tyre, race.wetness);
    t += base * 0.1 * race.wetness - (c.k.wet - 85) * 0.012 * race.wetness * (base / 90);
    t += c.mode === 'push' ? -0.22 : c.mode === 'save' ? 0.35 : 0;
    t += c.damage;
    t += defendLapCost(race, c) + swapLapCost(race, c);
    if (lap === 1) t += base * 0.04 + rng.normal(0, 0.35) - (c.k.rc - 85) * 0.02;
    t += rng.normal(0, 0.12 + (100 - c.k.cons) * 0.01);
    // combustível
    const burnBase = (regs.fuelKg * (race.kind === 'sprint' ? race.totalLaps / track.laps + 0.05 : 1)) / race.totalLaps * 0.985;
    let burn = burnBase * (c.mode === 'push' ? 1.05 : c.mode === 'save' ? 0.92 : 1);
    if (c.fuel < burnBase * (left + 1) * 0.97 && regs.engineType === 'V6H') { t += 0.4; burn *= 0.9; }
    c.fuel = Math.max(0, c.fuel - burn);
    // ar sujo
    const g = gapsBefore.get(c.d)!;
    if (!sc && g < 1.0) t += 0.12 * regs.dirtyAir * (1 - g);
    if (sc) t = sc.type === 'SC' ? base * 1.45 + rng.range(0, 0.3) : t * 1.38;
    if (c.inPitThisLap) t += c.lastLap; // lastLap guarda o tempo de box (temporário)
    lapTimes.set(c.d, t);
    newCum.set(c.d, c.cum + t);
  }

  // --- incidentes ---
  for (const c of running) {
    if (c.status !== 'run') continue;
    const wrongTyre = weatherPenalty(c.tyre, race.wetness) > 2 ? 3 : 1;
    const pCrash = 0.00035 * (1 + (90 - c.k.cons) * 0.06) * (1 + race.wetness * 4) * (c.mode === 'push' ? 1.4 : 1) * (lap === 1 ? 6 : 1) * (track.street ? 1.4 : 1) * wrongTyre * (sc ? 0.2 : 1);
    const pMech = Math.pow(Math.max(1, 100 - c.k.rel), 1.6) * 0.000017 * (c.mode === 'push' ? 1.15 : 1);
    if (rng.chance(pCrash)) {
      if (rng.chance(0.55)) retire(career, race, c, 'Acidente', lap, rng, 'crash');
      else {
        const loss = rng.range(3, 12);
        newCum.set(c.d, newCum.get(c.d)! + loss);
        const dmg = rng.chance(0.4);
        if (dmg) c.damage = round1(rng.range(0.2, 0.8));
        pushEv(race, lap, 'crash', `${name(c.d)} rodou e perdeu ${loss.toFixed(1)}s${dmg ? ' — carro danificado' : ''}.`, c.k.player);
        if (c.k.player && dmg) trigger(career, race, `${name(c.d)} está com o carro danificado.`);
      }
    } else if (rng.chance(pMech)) {
      retire(career, race, c, mechReason(career.year, rng), lap, rng, 'mech');
    } else if (c.k.eng && !sc && rng.chance(c.k.eng * (c.mode === 'push' ? 1.25 : c.mode === 'save' ? 0.85 : 1))) {
      // motor próprio nas primeiras temporadas: abandono ou perda de potência
      const f = ownEngineFailure(rng, career.year);
      logOwnEngineFailure(career, c.t, c.d, 'corrida', f.reason, f.dnf);
      if (f.dnf) retire(career, race, c, f.reason, lap, rng, 'mech');
      else {
        c.damage = round1(c.damage + rng.range(0.3, 0.9));
        pushEv(race, lap, 'radio', `${name(c.d)}: perda de potência no motor.`, c.k.player);
        if (c.k.player) trigger(career, race, `${name(c.d)} está com perda de potência no motor.`);
      }
    } else if (rng.chance(0.0006)) {
      const pen = career.year >= 2014 ? 5 : 0;
      if (pen) { c.penalty += pen; pushEv(race, lap, 'penalty', `${name(c.d)}: +5s por exceder os limites da pista.`, c.k.player); }
    }
  }

  // --- posições / ultrapassagens ---
  const alive = running.filter((c) => c.status === 'run');
  const resolved: CarRun[] = [];
  for (const x of alive) {
    let idx = resolved.length;
    let passes = 0;
    while (idx > 0) {
      const a = resolved[idx - 1];
      const xc = newCum.get(x.d)!, ac = newCum.get(a.d)!;
      if (xc >= ac) break;
      if (a.inPitThisLap && !x.inPitThisLap) { idx--; continue; }
      if (sc || (x.inPitThisLap && a.inPitThisLap)) { newCum.set(x.d, ac + (sc ? 0.4 : 0.3)); break; }
      if (passes >= 2) { newCum.set(x.d, ac + rng.range(0.2, 0.5)); break; }
      if (holdBlocks(career, race, x, a, rng)) { newCum.set(x.d, ac + rng.range(0.3, 0.6)); break; }
      const delta = ac - xc;
      let p = (0.12 + delta * 0.55) * (0.35 + track.overtaking * 1.1) * regs.overtakeMult;
      if (regs.drs && lap > 2 && (gapsBefore.get(x.d) ?? 9) < 1.0) p += 0.18 * track.overtaking + 0.06;
      if (regs.kers || regs.ers) p += 0.03;
      p += (x.k.rc - a.k.rc) * 0.008;
      p *= race.wetness > 0.3 ? 0.9 : 1;
      p *= defendFactor(race, x, a);
      p = clamp(p, 0.02, 0.92);
      if (rng.chance(p)) {
        // risco de colisão
        if (rng.chance(0.012 * (1 + (90 - x.k.rc) * 0.03) * (1 + race.wetness))) collision(career, race, x, a, lap, rng, newCum);
        if (x.status !== 'run') break;
        if (a.status !== 'run') { idx--; continue; }
        newCum.set(a.d, Math.max(ac, newCum.get(x.d)! + 0.15));
        if (x.k.player || a.k.player || idx <= 3) pushEv(race, lap, 'overtake', `${name(x.d)} ultrapassa ${name(a.d)} pela ${idx}ª posição.`, x.k.player || a.k.player);
        idx--; passes++;
      } else {
        newCum.set(x.d, ac + rng.range(0.25, 0.7));
        break;
      }
    }
    resolved.splice(idx, 0, x);
  }
  const still = resolved.filter((c) => c.status === 'run');
  still.sort((a, b) => newCum.get(a.d)! - newCum.get(b.d)!);
  applySwap(career, race, still, newCum, rng, !!sc);

  // Safety car comprime o pelotão
  if (sc && sc.type === 'SC') {
    for (let i = 1; i < still.length; i++) newCum.set(still[i].d, newCum.get(still[i - 1].d)! + 0.9);
  }

  // aplica
  for (const c of still) {
    const t = newCum.get(c.d)! - c.cum;
    c.cum = newCum.get(c.d)!;
    c.lap = lap;
    c.lastLap = round1(t * 1000) / 1000;
    if (!c.inPitThisLap && !sc && lap > 1 && t < c.bestLap) c.bestLap = t;
    if (!c.inPitThisLap && !sc && lap > 1 && (!race.fastest || t < race.fastest.time)) race.fastest = { d: c.d, time: t };
    c.tyreAge += 1;
    if (c.k.player && isDry(c.tyre) && c.tyreAge === Math.round(tm.cliff[c.tyre]) + 2 && left > 3) trigger(career, race, `Pneus de ${name(c.d)} passaram do limite — o ritmo vai despencar.`);
    if (c.k.player && race.kind === 'race' && left === 10 && !twoCompoundOk(c) && race.wetness < 0.15) trigger(career, race, `${name(c.d)} ainda não usou dois compostos secos — obrigatório pela regra!`);
  }
  if (still.length) race.leaderLapTime = lapTimes.get(still[0].d) ?? race.leaderLapTime;
  const dnfs = race.cars.filter((c) => c.status !== 'run').map((c) => c.d);
  race.order = [...still.map((c) => c.d), ...race.order.filter((d) => dnfs.includes(d))];
  still.forEach((c, i) => c.posHistory.push(i + 1));
  tickDefend(race);

  // --- safety car ---
  if (race.sc) {
    race.sc.lapsLeft -= 1;
    if (race.sc.lapsLeft <= 0) {
      pushEv(race, lap, race.sc.type === 'SC' ? 'sc' : 'vsc', race.sc.type === 'SC' ? 'Safety Car entra nos boxes nesta volta — relargada!' : 'VSC encerrado — bandeira verde.');
      race.sc = null;
    }
  }

  // --- bandeira vermelha (casos extremos) ---
  if (!redRestart && still.length && left > 2 && (race.redCount ?? 0) < 2) {
    const crashOuts = race.cars.filter((c) => c.retiredLap === lap && (c.reason === 'Acidente' || c.reason === 'Colisão')).length;
    const pCrashRed = crashOuts >= 3 ? 1 : crashOuts > 0 ? 0.03 * crashOuts * (lap === 1 ? 2 : 1) * (track.street ? 1.6 : 1) * (1 + race.wetness) : 0;
    if (race.wetness >= 0.95 && race.rain > 0.65 && !race.events.some((e) => e.type === 'red' && e.text.includes('Chuva')) && rng.chance(0.25)) redFlag(career, race, still, 'rain', regs, track, rng, left);
    else if (pCrashRed && rng.chance(pCrashRed)) redFlag(career, race, still, 'crash', regs, track, rng, left);
  }

  tidyOrders(race);
  teammateRadio(career, race, !!race.sc || !!race.red);

  if (lap >= race.totalLaps || still.length === 0) {
    race.finished = true;
    pushEv(race, lap, 'flag', 'Bandeira quadriculada!');
  }
  race.rng = rng.state;
}

function trigger(career: Career, race: RaceState, msg: string) {
  if (career.autoPause && !race.finished) race.pausedFor = msg;
}

function autoPit(race: RaceState, c: CarRun, regs: Regulations, track: TrackDef, tm: ReturnType<typeof tyreModel>, rng: Rng, left: number): Compound | null {
  if (left <= 0) return null;
  const w = race.wetness;
  const dry = isDry(c.tyre);
  // clima
  if (dry && w >= 0.15 + rng.range(-0.02, 0.03)) return w >= 0.75 ? 'W' : 'I';
  if (c.tyre === 'I' && w >= 0.8) return 'W';
  if (c.tyre === 'W' && w < 0.7) return 'I';
  if (c.tyre === 'I' && w < 0.13 && left > 2) return chooseDryCompound(regs, track, c, left);
  if (!dry) return null;
  if (race.kind === 'sprint') return null;
  // dano
  if (c.damage >= 0.3 && left > 3) return c.planTyres[0] ?? chooseDryCompound(regs, track, c, left);
  // regra dos dois compostos
  if (left <= 2 && !twoCompoundOk(c) && w < 0.12) return chooseDryCompound(regs, track, c, left);
  // oportunidade com SC/VSC
  if (race.sc && c.plan.length && c.plan[0] - race.lap <= 10 && left > 6) return c.planTyres[0] ?? chooseDryCompound(regs, track, c, left);
  if (race.sc && !c.plan.length && c.tyreAge > tm.cliff[c.tyre] * 0.6 && left > 8 && left < tm.cliff[regs.dryCompounds[regs.dryCompounds.length - 1]]) return chooseDryCompound(regs, track, c, left);
  // plano
  if (c.plan.length && race.lap >= c.plan[0]) return c.planTyres[0] ?? chooseDryCompound(regs, track, c, left);
  // emergência
  if (c.tyreAge > tm.cliff[c.tyre] + 4 && left > 5) return chooseDryCompound(regs, track, c, left);
  return null;
}

function doPit(career: Career, race: RaceState, c: CarRun, target: Compound, regs: Regulations, track: TrackDef, rng: Rng, scType: 'SC' | 'VSC' | null, free = false) {
  if (free) {
    // bandeira vermelha: troca no pit lane com a corrida parada — sem perda de tempo e não conta como parada
    c.tyre = target;
    c.tyreAge = 0;
    c.damage = 0;
    if (!c.usedCompounds.includes(target)) c.usedCompounds.push(target);
    if (c.plan.length && race.lap >= c.plan[0] - 10) { c.plan.shift(); c.planTyres.shift(); }
    planFor(race, c, regs, track, rng);
    pushEv(race, race.lap, 'pit', `${name(c.d)} troca para ${regs.compoundNames[target]} durante a bandeira vermelha.`, c.k.player);
    return;
  }
  let stat = c.k.pit + rng.normal(0, 0.3);
  let slow = false;
  if (rng.chance(0.03 * (1 + (c.k.pit - 2.3) / 1.5))) { stat += rng.range(3, 9); slow = true; }
  const loss = race.pitLoss * (scType === 'SC' ? 0.5 : scType === 'VSC' ? 0.62 : 1) + Math.max(1.8, stat) + (c.damage > 0 ? 6 : 0);
  c.inPitThisLap = true;
  c.lastLap = loss; // usado na soma do tempo da volta
  c.tyre = target;
  c.tyreAge = 0;
  c.damage = 0;
  c.stops += 1;
  if (!c.usedCompounds.includes(target)) c.usedCompounds.push(target);
  if (c.plan.length && race.lap >= c.plan[0] - 10) { c.plan.shift(); c.planTyres.shift(); }
  planFor(race, c, regs, track, rng);
  const names = regs.compoundNames;
  pushEv(race, race.lap, 'pit', `${name(c.d)} para nos boxes: ${names[target]} (${Math.max(1.8, stat).toFixed(1)}s parado)${slow ? ' — parada lenta!' : ''}.`, c.k.player);
  if (rng.chance(0.008)) {
    if (career.year >= 2014) { c.penalty += 5; pushEv(race, race.lap, 'penalty', `${name(c.d)}: +5s por liberação insegura.`, c.k.player); }
    else { c.lastLap += 20; pushEv(race, race.lap, 'penalty', `${name(c.d)}: drive-through por liberação insegura.`, c.k.player); }
  }
}

function redFlag(career: Career, race: RaceState, still: CarRun[], reason: 'rain' | 'crash', regs: Regulations, track: TrackDef, rng: Rng, left: number) {
  race.red = { reason };
  race.redCount = (race.redCount ?? 0) + 1;
  pushEv(race, race.lap, 'red', reason === 'rain'
    ? 'BANDEIRA VERMELHA! Chuva torrencial — corrida interrompida, carros no pit lane.'
    : 'BANDEIRA VERMELHA! Acidente grave — corrida interrompida para reparos na barreira.');
  if (reason === 'rain') {
    // a direção de prova espera a chuva diminuir antes de relargar
    race.rain *= 0.45;
    race.wetness = Math.min(race.wetness, 0.78);
  }
  // pelotão alinhado no pit lane: posições mantidas, distâncias zeradas
  for (let i = 0; i < still.length; i++) still[i].cum = still[0].cum + i * 0.9;
  for (const c of still) {
    c.damage = 0; // reparos permitidos com a corrida parada
    if (!c.auto) continue; // pilotos do jogador em modo manual: escolha via botões de box (troca livre)
    const w = race.wetness;
    const target: Compound = w >= 0.7 ? 'W' : w >= 0.16 ? 'I' : (race.kind === 'sprint' || c.tyreAge < 6) ? c.tyre : chooseDryCompound(regs, track, c, left);
    if (target !== c.tyre || c.tyreAge >= 6) {
      c.tyre = target;
      c.tyreAge = 0;
      if (!c.usedCompounds.includes(target)) c.usedCompounds.push(target);
      if (c.plan.length && race.lap >= c.plan[0] - 10) { c.plan.shift(); c.planTyres.shift(); }
      planFor(race, c, regs, track, rng);
    }
  }
  // relargada atrás do Safety Car
  race.sc = { type: 'SC', lapsLeft: rng.int(2, 3) };
  race.scCount++;
  trigger(career, race, 'Bandeira vermelha! Troca de pneus livre e reparos permitidos — escolha os pneus antes da relargada.');
}

function retire(career: Career, race: RaceState, c: CarRun, reason: string, lap: number, rng: Rng, kind: 'crash' | 'mech') {
  c.status = 'dnf';
  c.reason = reason;
  c.retiredLap = lap;
  c.lap = lap - 1;
  pushEv(race, lap, 'dnf', `${name(c.d)} abandona: ${reason.toLowerCase()}.`, c.k.player);
  const track = getTrack(race.track);
  if (!race.sc && race.lap < race.totalLaps) {
    const regs = getRegs(career.year);
    const pDeploy = kind === 'crash' ? 0.45 + track.sc * 0.45 : 0.15 + track.sc * 0.25;
    if (rng.chance(pDeploy)) {
      const useVsc = regs.vsc && rng.chance(kind === 'crash' ? 0.4 : 0.65);
      race.sc = { type: useVsc ? 'VSC' : 'SC', lapsLeft: useVsc ? rng.int(1, 3) : rng.int(3, 5) };
      if (useVsc) race.vscCount++; else race.scCount++;
      pushEv(race, lap, useVsc ? 'vsc' : 'sc', useVsc ? 'Virtual Safety Car acionado.' : 'SAFETY CAR na pista!');
      trigger(career, race, useVsc ? 'VSC acionado — parada mais barata nos boxes.' : 'Safety Car! Oportunidade de parar perdendo menos tempo.');
    } else pushEv(race, lap, 'flag', 'Bandeira amarela no setor.');
  }
  if (c.k.player) trigger(career, race, `${name(c.d)} abandonou a prova (${reason}).`);
  if (kind === 'mech' && (ENGINE_REASONS.includes(reason) || OWN_ENGINE_REASONS.includes(reason))) {
    const team = career.teams[c.t];
    team.engineUses[c.d] = (team.engineUses[c.d] ?? 1) + 1;
  }
  if (kind === 'crash') {
    const team = career.teams[c.t];
    const cost = round1(rng.range(0.5, 2));
    team.balance -= cost;
  }
}

function collision(career: Career, race: RaceState, x: CarRun, a: CarRun, lap: number, rng: Rng, newCum: Map<string, number>) {
  const roll = rng.next();
  const victim = rng.chance(0.5) ? a : x;
  if (roll < 0.15) {
    retire(career, race, victim, 'Colisão', lap, rng, 'crash');
  } else if (roll < 0.5) {
    victim.damage = round1(rng.range(0.4, 1.0));
    newCum.set(victim.d, newCum.get(victim.d)! + rng.range(2, 6));
    pushEv(race, lap, 'crash', `Toque entre ${name(x.d)} e ${name(a.d)} — ${name(victim.d)} com asa danificada.`, x.k.player || a.k.player);
    if (victim.k.player) trigger(career, race, `${name(victim.d)} danificou o carro num toque.`);
  } else {
    newCum.set(victim.d, newCum.get(victim.d)! + rng.range(1, 4));
    pushEv(race, lap, 'crash', `Toque entre ${name(x.d)} e ${name(a.d)}; ambos seguem.`, x.k.player || a.k.player);
  }
  if (rng.chance(0.55)) {
    if (career.year >= 2014) {
      const p = rng.chance(0.6) ? 5 : 10;
      x.penalty += p;
      pushEv(race, lap, 'penalty', `${name(x.d)} punido com +${p}s por causar colisão.`, x.k.player);
    } else {
      newCum.set(x.d, newCum.get(x.d)! + 20);
      pushEv(race, lap, 'penalty', `${name(x.d)} punido com drive-through por causar colisão.`, x.k.player);
    }
  }
}

// ---------- Controle do jogador ----------
export function setMode(race: RaceState, d: string, mode: DriveMode) {
  const c = race.cars.find((x) => x.d === d);
  if (c) c.mode = mode;
}
export function requestPit(race: RaceState, d: string, compound: Compound | null) {
  const c = race.cars.find((x) => x.d === d);
  if (c && c.status === 'run') c.pitRequest = compound;
}
export function setAuto(race: RaceState, d: string, auto: boolean) {
  const c = race.cars.find((x) => x.d === d);
  if (c) c.auto = auto;
}

export function runToEnd(career: Career, race: RaceState) {
  let guard = 0;
  while (!race.finished && guard++ < 200) { race.pausedFor = null; stepLap(career, race); }
  race.pausedFor = null;
}

// ---------- Classificação final ----------
export function fmtTime(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h ? h + ':' : ''}${h ? String(m).padStart(2, '0') : m}:${sec.toFixed(3).padStart(6, '0')}`;
}
export function fmtLap(s: number) {
  if (!isFinite(s) || s > 9000) return '—';
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toFixed(3).padStart(6, '0')}`;
}

export function classify(career: Career, race: RaceState): RaceEntryResult[] {
  const regs = getRegs(career.year);
  const fin = race.cars.filter((c) => c.status === 'run');
  for (const c of fin) {
    if (race.kind === 'race' && !twoCompoundOk(c) && race.wetness < 0.12 && !c.usedCompounds.some((u) => !isDry(u))) {
      c.status = 'dsq';
      c.reason = 'Não usou dois compostos';
    }
  }
  const finishers = fin.filter((c) => c.status === 'run').sort((a, b) => (a.cum + a.penalty) - (b.cum + b.penalty));
  const leader = finishers[0];
  const lapRef = race.leaderLapTime || race.baseLap;
  const out: RaceEntryResult[] = [];
  finishers.forEach((c, i) => {
    const total = c.cum + c.penalty;
    const gap = leader ? total - (leader.cum + leader.penalty) : 0;
    const down = Math.floor(gap / (lapRef * 1.02));
    out.push({
      d: c.d, t: c.t, pos: i + 1, grid: c.grid, status: 'FIN', laps: race.totalLaps - down,
      gap: i === 0 ? fmtTime(total) : down > 0 ? `+${down} volta${down > 1 ? 's' : ''}` : `+${gap.toFixed(3)}s`,
      pts: 0, pen: c.penalty || undefined, stops: c.stops, time: total,
    });
  });
  const dnf = race.cars.filter((c) => c.status !== 'run').sort((a, b) => (b.lap - a.lap));
  for (const c of dnf) {
    const classified = c.status === 'dnf' && c.lap >= Math.floor(race.totalLaps * 0.9);
    out.push({
      d: c.d, t: c.t, pos: classified ? out.length + 1 : null, grid: c.grid, status: c.status === 'dsq' ? 'DSQ' : 'DNF', reason: c.reason,
      laps: c.lap, gap: c.status === 'dsq' ? 'DSQ' : classified ? `+${race.totalLaps - c.lap} voltas` : 'Abandono', pts: 0, stops: c.stops,
    });
  }
  // pontos
  const isLast = career.round === career.calendar.length - 1;
  const table = race.kind === 'sprint' ? [3, 2, 1] : regs.points;
  const mult = race.kind === 'race' && regs.doubleLastRace && isLast ? 2 : 1;
  out.forEach((r) => { if (r.pos && r.pos <= table.length) r.pts = table[r.pos - 1] * mult; });
  if (race.fastest && race.kind === 'race') {
    const r = out.find((x) => x.d === race.fastest!.d);
    if (r) {
      r.fl = true;
      if (regs.fastestLapPoint && r.pos && r.pos <= 10) r.pts += 1;
    }
  }
  return out;
}
