import { DRIVERS } from '../data/drivers';
import { FIRST, FLAGS, LAST } from '../data/names';
import { computeAttrs, overallScore } from './car';
import { Rng, clamp, round1 } from './rng';
import type { Career, DriverDef, DriverRatings, DriverState, StaffMember, StaffRole, TeamState } from './types';
import { bossOfferFactor, driverImageBonus } from './paddock/reputation';

// ---------- Pilotos ----------
// Evolução do piloto criado: cresce até o potencial por volta dos 28 anos (mínimo de 3 temporadas)
// e, depois dos 33, perde ritmo como os demais.
function customOverall(def: DriverDef, year: number) {
  const { startYear, overall, potential } = def.custom!;
  const startAge = startYear - def.born;
  const t = clamp((year - startYear) / Math.max(3, 28 - startAge), 0, 1);
  const decline = Math.max(0, year - def.born - Math.max(33, startAge)) * 1.1;
  return overall + (potential - overall) * (1 - Math.pow(1 - t, 1.5)) - decline;
}

export function driverRatings(def: DriverDef, year: number, form = 0): DriverRatings {
  if (def.dc) {
    // Driver Career: atributos próprios (evoluem pelos resultados, não pela idade)
    const f = (v: number) => round1(clamp(v + form, 40, 99));
    const r = def.dc.ratings;
    return { overall: f(r.overall), pace: f(r.pace), racecraft: f(r.racecraft), consistency: f(r.consistency), wet: f(r.wet), tyre: f(r.tyre) };
  }
  const age = year - def.born;
  let o = def.custom ? customOverall(def, year) : def.peak;
  if (!def.custom) {
    if (age < 23) o -= (23 - age) * 1.5;
    if (age > 33) o -= (age - 33) * 1.1;
    const first = def.avail[0][0];
    const exp = year - first;
    if (exp <= 0) o -= 3; else if (exp === 1) o -= 1.5;
  }
  o += def.yearAdj?.[year] ?? 0;
  o += form;
  if (def.custom) o = Math.min(o, def.custom.potential);
  const c = (v: number) => round1(clamp(v, 40, 99));
  return {
    overall: c(o),
    pace: c(o + (def.q ?? 0)),
    racecraft: c(o + (def.r ?? 0)),
    consistency: c(o + (def.c ?? 0)),
    wet: c(o + (def.w ?? 0)),
    tyre: c(o + (def.t ?? 0)),
  };
}

export function ratingsOf(career: Career, id: string) {
  return driverRatings(DRIVERS[id], career.year, career.drivers[id]?.form ?? 0);
}

export function salaryFor(overall: number) {
  return round1(clamp(Math.pow(Math.max(0, overall - 74) / 21, 3) * 40, 0.4, 45));
}

export function driverAge(id: string, year: number) { return year - DRIVERS[id].born; }

export function isEligible(def: DriverDef, year: number) {
  const age = year - def.born;
  if (age < 18 || age > 43) return false;
  return def.avail.some(([a, b]) => year >= a - 1 && year <= b + 1);
}

// Atratividade da equipe para pilotos (0-100)
export function teamAttractiveness(career: Career, team: TeamState) {
  const scores = Object.values(career.teams).map((t) => overallScore(computeAttrs(t, career.year)));
  const max = Math.max(...scores), min = Math.min(...scores);
  const s = overallScore(computeAttrs(team, career.year));
  const carPct = max === min ? 50 : ((s - min) / (max - min)) * 100;
  return round1(team.prestige * 0.5 + carPct * 0.5);
}

export function driverAsk(career: Career, id: string) {
  const r = ratingsOf(career, id);
  const def = DRIVERS[id];
  let ask = salaryFor(r.overall);
  if (def.pay) ask = Math.max(0.3, ask - def.pay * 0.4);
  return round1(ask);
}

/** Salário de reserva: uma fração do que pediria como titular. */
export function reserveAsk(career: Career, id: string) {
  return round1(Math.max(0.3, driverAsk(career, id) * 0.35));
}

/** Reputação (0-100): nível técnico, títulos, vitórias e pódios na carreira. */
export function reputation(career: Career, id: string) {
  const c = career.drivers[id]?.career;
  const talent = (clamp(ratingsOf(career, id).overall - 60, 0, 35) / 35) * 80;
  const glory = c ? Math.min(12, c.titles * 4 + c.wins * 0.3) + Math.min(8, c.podiums * 0.1) : 0;
  return round1(clamp(talent + glory + driverImageBonus(career, id), 0, 100));
}

export interface OfferResult { ok: boolean; msg: string; needed?: number }

export function evaluateDriverOffer(career: Career, id: string, salary: number, years: number, asReserve = career.drivers[id].reserveOf === career.playerTeamId, teamId = career.playerTeamId): OfferResult {
  const player = career.teams[teamId];
  const st = career.drivers[id];
  const r = ratingsOf(career, id);
  const ask = asReserve ? reserveAsk(career, id) : driverAsk(career, id);
  const owner = contractTeam(st);
  const mine = teamAttractiveness(career, player);
  const cur = owner ? teamAttractiveness(career, career.teams[owner]) : 25;
  const diff = owner === teamId ? 10 : mine - cur;
  let needed = ask * clamp(1 - diff * 0.012, 0.6, 1.8);
  if (r.overall >= 90 && mine < 55) needed *= 1.6;
  if (years >= 3 && driverAge(id, career.year) > 33) needed *= 1.1;
  if (!asReserve) {
    needed *= 1.04; // pilotos avaliam as propostas com mais cuidado
    needed *= 1 + clamp((reputation(career, id) - 50) / 500, 0, 0.1); // estrelas pedem mais
    // perspectiva esportiva: posição atual no Mundial de Construtores frente à equipe atual
    if (career.results.length && owner !== teamId) {
      const order = career.teamOrder;
      const gap = order.indexOf(teamId) - (owner ? order.indexOf(owner) : order.length);
      needed *= clamp(1 + gap * 0.012, 0.92, 1.12);
    }
    // companheiro muito mais forte desanima; um mais fraco abre espaço para liderar
    const mates = teamDrivers(career, teamId).filter((d) => d !== id);
    const best = Math.max(0, ...mates.map((d) => ratingsOf(career, d).overall));
    if (mates.length && best > r.overall + 4) needed *= 1 + Math.min(0.08, (best - r.overall - 4) * 0.01);
    else if (mates.length && best < r.overall - 6) needed *= 0.97;
  }
  needed *= bossOfferFactor(career, teamId); // reputação pública do chefe
  needed = round1(needed);
  if (salary + 0.05 >= needed) return { ok: true, msg: `${DRIVERS[id].name} aceitou a proposta.`, needed };
  const why = diff < -10 ? 'considera sua equipe pouco competitiva' : 'espera um salário maior';
  return { ok: false, msg: `${DRIVERS[id].name} recusou: ${why}. Pretensão estimada: US$ ${needed.toFixed(1)} mi/ano.`, needed };
}

export function teamDrivers(career: Career, teamId: string) {
  return Object.values(career.drivers).filter((d) => d.teamId === teamId).map((d) => d.id);
}

/** Equipe dona do contrato do piloto, como titular ou reserva. */
export function contractTeam(st: DriverState): string | null {
  return st.teamId ?? st.reserveOf ?? null;
}

export function reserveDriver(career: Career, teamId: string): string | null {
  return Object.values(career.drivers).find((d) => d.reserveOf === teamId)?.id ?? null;
}

export function freeAgents(career: Career) {
  return Object.values(DRIVERS)
    .filter((d) => isEligible(d, career.year) && career.drivers[d.id] && !contractTeam(career.drivers[d.id]))
    .map((d) => d.id);
}

export function ensureDriverState(career: Career, id: string) {
  if (!career.drivers[id]) {
    career.drivers[id] = { id, teamId: null, salary: 0, contractEnd: career.year, morale: 60, form: 0, career: { starts: 0, wins: 0, podiums: 0, poles: 0, points: 0, titles: 0 } };
  }
  return career.drivers[id];
}

// ---------- Funcionários ----------
export const ROLE_NAME: Record<StaffRole, string> = {
  td: 'Diretor técnico', aero: 'Chefe de aerodinâmica', design: 'Designer-chefe', power: 'Chefe de powertrain',
  engineer: 'Engenheiro de corrida', pit: 'Chefe de pit crew', commercial: 'Diretor comercial',
};
export const ROLE_DESC: Record<StaffRole, string> = {
  td: 'Multiplica o ganho de todos os projetos e reduz falhas.',
  aero: 'Ganho dos projetos de asas, bico, sidepods, assoalho e difusor.',
  design: 'Ganho dos projetos de suspensão, freios e chassi.',
  power: 'Ganho de motor, câmbio e refrigeração; confiabilidade.',
  engineer: 'Qualidade do acerto nos treinos e ritmo de corrida do piloto.',
  pit: 'Tempo e consistência dos pit stops.',
  commercial: 'Receita de patrocínio.',
};
export const TEAM_ROLES: StaffRole[] = ['td', 'aero', 'design', 'power', 'engineer', 'engineer', 'pit', 'commercial'];

export function staffSalary(rating: number) { return round1(clamp(Math.pow(rating / 100, 3) * 6, 0.2, 7)); }

export function makeStaff(rng: Rng, role: StaffRole, rating: number, teamId: string | null, year: number): StaffMember {
  const keys = Object.keys(FIRST) as (keyof typeof FIRST)[];
  const k = rng.pick(keys);
  const r = round1(clamp(rating, 30, 97));
  return {
    id: rng.id('s'), name: `${rng.pick(FIRST[k])} ${rng.pick(LAST[k])}`, nat: FLAGS[k], role, rating: r,
    salary: staffSalary(r), contractEnd: year + rng.int(0, 2), teamId, age: rng.int(30, 62),
  };
}

export function generateStaffPool(career: Career, rng: Rng) {
  const roles: StaffRole[] = ['td', 'aero', 'design', 'power', 'engineer', 'pit', 'commercial'];
  for (const role of roles) {
    for (let i = 0; i < 3; i++) {
      const s = makeStaff(rng, role, rng.normal(64, 12), null, career.year);
      career.staff[s.id] = s;
    }
  }
}

export function staffAsk(s: StaffMember) { return round1(staffSalary(s.rating) * 1.1); }
