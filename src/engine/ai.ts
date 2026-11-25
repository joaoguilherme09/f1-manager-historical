import { getRegs } from '../data/regulations';
import { AERO_PARTS, PARTS, capRemaining, computeAttrs, facilityUpgradeCost, projectQuote, projectSlots, startFacilityUpgrade, startProject } from './car';
import { generateStaffPool, makeStaff, staffAsk } from './people';
import { Rng } from './rng';
import type { Career, FacilityId, PartId, StaffRole, TeamState } from './types';

// ===== Inteligência artificial das equipes rivais =====
// Cada equipe decide sozinha onde investir, de acordo com orçamento, fraquezas do carro,
// estado financeiro e o desempenho relativo ao jogador.

function aggressiveness(career: Career, team: TeamState) {
  // reage ao jogador: se o jogador está à frente no campeonato, a IA acelera o desenvolvimento
  const order = career.teamOrder;
  const me = order.indexOf(team.id), pl = order.indexOf(career.playerTeamId);
  let a = 0.75;
  if (pl >= 0 && pl < me && me - pl <= 3) a += 0.15;
  if (career.difficulty === 'dificil') a += 0.1;
  if (career.difficulty === 'facil') a -= 0.15;
  return a;
}

export function aiDevelop(career: Career, team: TeamState, rng: Rng) {
  const regs = getRegs(career.year);
  const races = career.calendar.length;
  const reserve = team.budget * 0.04;
  const roundsLeft = races - career.round;
  if (roundsLeft <= 1) return;
  const aggr = aggressiveness(career, team);
  const attrs = computeAttrs(team, career.year);
  // pesos: priorizar peças que melhoram os atributos mais fracos e peças com mais margem
  const weak = (Object.keys(attrs) as (keyof typeof attrs)[]).sort((a, b) => attrs[a] - attrs[b]).slice(0, 3);
  let guard = 0;
  while (team.projects.length < projectSlots(team) && guard++ < 5) {
    const cands = PARTS.map((p) => {
      const q = projectQuote(career, team, p.id, 'normal');
      let value = q.expected / Math.max(0.5, q.cost);
      if (AERO_PARTS.includes(p.id)) value *= 1.15;
      if (weak.includes('downforce') && ['floor', 'diffuser', 'frontWing'].includes(p.id)) value *= 1.2;
      if (weak.includes('topSpeed') && ['engine', 'rearWing', 'sidepods'].includes(p.id)) value *= 1.2;
      if (weak.includes('reliability') && ['cooling', 'gearbox'].includes(p.id)) value *= 1.3;
      return { part: p.id as PartId, q, value: value * rng.range(0.8, 1.2) };
    }).filter((c) => c.q.expected > 0.1 && !team.projects.some((p) => p.part === c.part))
      .sort((a, b) => b.value - a.value);
    if (!cands.length) break;
    const c = cands[0];
    const rich = team.balance > reserve + c.q.cost * 4;
    const intensity = rich && rng.chance(0.35 * aggr) && roundsLeft > 3 ? 'push' : 'normal';
    const cost = projectQuote(career, team, c.part, intensity).cost;
    if (team.balance - cost < reserve) break;
    const cap = capRemaining(career, team);
    if (cap !== null && cap < cost + 2) break;
    if (!rng.chance(aggr + (rich ? 0.2 : 0))) break;
    if (startProject(career, team, c.part, intensity, rng)) break;
  }
  // instalações: investe quando sobra dinheiro
  if (!team.facUpgrade && team.balance > team.budget * 0.15 && rng.chance(0.12) && regs.budgetCap === null) {
    const facs = (Object.keys(team.facilities) as FacilityId[]).filter((f) => team.facilities[f] < 5)
      .sort((a, b) => team.facilities[a] - team.facilities[b]);
    if (facs.length && team.balance > facilityUpgradeCost(team.facilities[facs[0]]) * 3) startFacilityUpgrade(career, team, facs[0]);
  }
}

// Ao fim de temporada: IA renova/substitui funcionários
export function aiStaffMarket(career: Career, rng: Rng) {
  const free = () => Object.values(career.staff).filter((s) => !s.teamId);
  for (const team of Object.values(career.teams)) {
    if (team.id === career.playerTeamId) continue;
    const staff = Object.values(career.staff).filter((s) => s.teamId === team.id);
    for (const s of staff) {
      if (s.contractEnd >= career.year) continue;
      // substitui se houver alguém claramente melhor e acessível
      const better = free().filter((f) => f.role === s.role && f.rating > s.rating + 5 && staffAsk(f) < team.budget * 0.02)
        .sort((a, b) => b.rating - a.rating)[0];
      if (better && rng.chance(0.6)) {
        s.teamId = null;
        better.teamId = team.id;
        better.salary = staffAsk(better);
        better.contractEnd = career.year + rng.int(1, 3);
      } else {
        s.contractEnd = career.year + rng.int(1, 2);
      }
    }
  }
  // repõe o mercado de funcionários
  const roles: StaffRole[] = ['td', 'aero', 'design', 'power', 'engineer', 'pit', 'commercial'];
  for (const r of roles) {
    const n = free().filter((s) => s.role === r).length;
    for (let i = n; i < 3; i++) {
      const s = makeStaff(rng, r, rng.normal(62, 12), null, career.year);
      career.staff[s.id] = s;
    }
  }
  if (!free().length) generateStaffPool(career, rng);
}
