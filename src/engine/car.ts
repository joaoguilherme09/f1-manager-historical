import { ENGINES, getRegs } from '../data/regulations';
import type { AttrId, Career, DevProject, EngineSupplier, PartId, SeasonTeamDef, TeamState, TrackDef } from './types';
import { Rng, clamp, round1 } from './rng';

export const PARTS: { id: PartId; name: string; group: 'aero' | 'chassis' | 'power'; cost: number; desc: string }[] = [
  { id: 'frontWing', name: 'Asa dianteira', group: 'aero', cost: 2.2, desc: 'Downforce dianteiro, entrada em curva e gerenciamento do fluxo para o resto do carro.' },
  { id: 'rearWing', name: 'Asa traseira', group: 'aero', cost: 1.8, desc: 'Equilíbrio entre downforce traseiro e arrasto (velocidade de reta).' },
  { id: 'nose', name: 'Bico', group: 'aero', cost: 1.4, desc: 'Condiciona o ar para o assoalho; afeta eficiência aerodinâmica.' },
  { id: 'sidepods', name: 'Sidepods', group: 'aero', cost: 2.0, desc: 'Arrasto, refrigeração e fluxo para a traseira.' },
  { id: 'floor', name: 'Assoalho', group: 'aero', cost: 2.8, desc: 'Principal fonte de downforce de efeito-solo; impacta pneus.' },
  { id: 'diffuser', name: 'Difusor', group: 'aero', cost: 2.4, desc: 'Extração de ar sob o carro; downforce traseiro e estabilidade.' },
  { id: 'suspension', name: 'Suspensão', group: 'chassis', cost: 2.0, desc: 'Plataforma aerodinâmica, tração, curvas lentas e cuidado com pneus.' },
  { id: 'brakes', name: 'Freios', group: 'chassis', cost: 1.2, desc: 'Frenagem, estabilidade e confiabilidade.' },
  { id: 'engine', name: 'Motor / Unidade de potência', group: 'power', cost: 4.5, desc: 'Potência: velocidade máxima e aceleração. Clientes só desenvolvem integração e mapeamento.' },
  { id: 'gearbox', name: 'Câmbio', group: 'power', cost: 1.6, desc: 'Aceleração, estabilidade nas trocas e confiabilidade.' },
  { id: 'cooling', name: 'Refrigeração', group: 'power', cost: 1.3, desc: 'Confiabilidade e permite carenagens mais justas.' },
];
export const PART_NAME = Object.fromEntries(PARTS.map((p) => [p.id, p.name])) as Record<PartId, string>;
export const AERO_PARTS: PartId[] = ['frontWing', 'rearWing', 'nose', 'sidepods', 'floor', 'diffuser'];

export const ATTRS: { id: AttrId; name: string; short: string }[] = [
  { id: 'topSpeed', name: 'Velocidade máxima', short: 'VEL' },
  { id: 'acceleration', name: 'Aceleração', short: 'ACE' },
  { id: 'downforce', name: 'Downforce', short: 'DWF' },
  { id: 'aeroEff', name: 'Eficiência aerodinâmica', short: 'EFI' },
  { id: 'cornering', name: 'Desempenho em curvas', short: 'CUR' },
  { id: 'stability', name: 'Estabilidade', short: 'EST' },
  { id: 'reliability', name: 'Confiabilidade', short: 'CON' },
  { id: 'tyreCare', name: 'Cuidado com pneus', short: 'PNE' },
];

const W: Record<Exclude<AttrId, 'reliability'>, Partial<Record<PartId, number>>> = {
  topSpeed: { engine: 0.45, rearWing: 0.2, sidepods: 0.15, floor: 0.1, cooling: 0.1 },
  acceleration: { engine: 0.5, gearbox: 0.3, suspension: 0.1, floor: 0.1 },
  downforce: { frontWing: 0.22, rearWing: 0.18, floor: 0.3, diffuser: 0.22, nose: 0.08 },
  aeroEff: { frontWing: 0.15, rearWing: 0.2, nose: 0.2, sidepods: 0.25, floor: 0.2 },
  cornering: { frontWing: 0.2, floor: 0.15, diffuser: 0.15, suspension: 0.3, nose: 0.1, brakes: 0.1 },
  stability: { suspension: 0.35, brakes: 0.35, diffuser: 0.15, gearbox: 0.15 },
  tyreCare: { suspension: 0.4, floor: 0.2, diffuser: 0.15, cooling: 0.1, frontWing: 0.15 },
};

// Quais atributos cada peça influencia (para a UI)
export function partInfluence(part: PartId): AttrId[] {
  const out: AttrId[] = [];
  (Object.keys(W) as (keyof typeof W)[]).forEach((a) => { if (W[a][part]) out.push(a); });
  if (['cooling', 'gearbox', 'brakes', 'engine'].includes(part)) out.push('reliability');
  return out;
}

export function engineSpec(year: number, supplier: EngineSupplier): [number, number] {
  return ENGINES[year]?.[supplier] ?? [85, 85];
}

export function computeAttrs(team: TeamState, year: number): Record<AttrId, number> {
  const p = team.parts;
  const res = {} as Record<AttrId, number>;
  (Object.keys(W) as (keyof typeof W)[]).forEach((a) => {
    let v = 0;
    for (const [part, w] of Object.entries(W[a])) v += p[part as PartId] * (w as number);
    res[a] = v;
  });
  const b = team.aeroBias;
  res.downforce += 3 * b; res.cornering += 1.5 * b; res.topSpeed -= 3 * b; res.aeroEff -= 0.5 * Math.abs(b);
  const engRel = team.engineRel ?? engineSpec(year, team.engine)[1]; // motor próprio: confiabilidade efetiva da temporada
  res.reliability = 0.45 * team.reliabilityBase + 0.25 * engRel + 0.3 * (0.4 * p.cooling + 0.35 * p.gearbox + 0.25 * p.brakes) + (team.facilities.factory - 3) * 0.6;
  (Object.keys(res) as AttrId[]).forEach((k) => (res[k] = round1(clamp(res[k], 20, 100))));
  return res;
}

// Nota de desempenho do carro (0-100) num circuito específico
export function trackScore(attrs: Record<AttrId, number>, track: TrackDef): number {
  const wP = track.power, wD = track.downforce;
  const s = attrs.topSpeed * 0.55 * wP + attrs.acceleration * 0.45 * wP + attrs.downforce * 0.55 * wD + attrs.cornering * 0.45 * wD + attrs.aeroEff * 0.25 + attrs.stability * 0.2;
  return s / (wP + wD + 0.45);
}

export function overallScore(attrs: Record<AttrId, number>) {
  return (attrs.topSpeed + attrs.acceleration + attrs.downforce * 1.3 + attrs.aeroEff + attrs.cornering * 1.2 + attrs.stability * 0.8) / 6.3;
}

export function initialParts(def: SeasonTeamDef, year: number, rng: Rng): Record<PartId, number> {
  const c = def.chassisRating;
  const eng = def.engineOverride ?? engineSpec(year, def.engine)[0];
  const j = () => rng.range(-1.5, 1.5);
  return {
    frontWing: c + j(), rearWing: c + j(), nose: c - 1 + j(), sidepods: c + j(), floor: c + 1 + j(), diffuser: c + j(),
    suspension: c + j(), brakes: c - 1 + j(), engine: eng + (def.works ? 0.5 : 0), gearbox: c - 2 + j(), cooling: c - 1 + j(),
  };
}

// Nível de motor disponível para clientes de um fornecedor
export function supplierLevel(career: Career, supplier: EngineSupplier): number {
  const works = Object.values(career.teams).filter((t) => t.engine === supplier && t.works);
  const base = engineSpec(career.year, supplier)[0] + career.round * 0.12;
  if (!works.length) return base;
  return Math.max(base, ...works.map((t) => t.parts.engine));
}

export function engineCap(career: Career, team: TeamState) {
  if (team.works) return 100;
  return supplierLevel(career, team.engine) + 2.5;
}

// ---------- Staff / instalações ----------
export function staffOf(career: Career, teamId: string, role: string) {
  return Object.values(career.staff).filter((s) => s.teamId === teamId && s.role === role);
}
export function staffRating(career: Career, teamId: string, role: string) {
  const list = staffOf(career, teamId, role);
  if (!list.length) return 40;
  return list.reduce((a, s) => a + s.rating, 0) / list.length;
}

export function projectSlots(team: TeamState) { return 1 + Math.ceil(team.facilities.factory / 2); }

export function devMultiplier(career: Career, team: TeamState, part: PartId) {
  const td = staffRating(career, team.id, 'td');
  let m = 0.8 + td / 250;
  const grp = PARTS.find((p) => p.id === part)!.group;
  if (grp === 'aero') {
    m *= 0.8 + staffRating(career, team.id, 'aero') / 250;
    m *= 0.86 + (team.facilities.windTunnel + team.facilities.cfd) * 0.03;
  } else if (grp === 'chassis') {
    m *= 0.8 + staffRating(career, team.id, 'design') / 250;
    m *= 0.9 + team.facilities.simulator * 0.035;
  } else {
    m *= 0.8 + staffRating(career, team.id, 'power') / 250;
    if (part === 'engine') m *= getRegs(career.year).engineDevMult;
  }
  // 2021: restrição de testes aerodinâmicos (ATR) por posição no ano anterior
  if (career.year >= 2021 && grp === 'aero') m *= 0.88 + (team.lastConstructorPos - 1) * 0.026;
  const diff = career.difficulty;
  if (team.id !== career.playerTeamId) m *= diff === 'facil' ? 0.85 : diff === 'dificil' ? 1.12 : 1;
  return m;
}

export function projectQuote(career: Career, team: TeamState, part: PartId, intensity: 'normal' | 'push') {
  const def = PARTS.find((p) => p.id === part)!;
  const level = team.parts[part];
  const push = intensity === 'push';
  const costMult = career.year >= 2014 ? 1.15 : 1;
  const cost = round1(def.cost * costMult * (1 + (level - 60) / 45) * (push ? 1.8 : 1));
  const duration = Math.max(1, (push ? 2 : 3) - (team.facilities.factory >= 5 ? 1 : 0));
  const cap = part === 'engine' ? engineCap(career, team) : 100;
  const room = Math.max(0, cap - level);
  const expected = round1(Math.min(room, 3.2 * ((101 - level) / 35) * devMultiplier(career, team, part) * (push ? 1.15 : 1)));
  const failChance = clamp(0.16 - team.facilities.cfd * 0.02 - staffRating(career, team.id, 'td') / 1000, 0.03, 0.2);
  return { cost, duration, expected, failChance, cap };
}

export function capRemaining(career: Career, team: TeamState): number | null {
  const cap = getRegs(career.year).budgetCap;
  if (!cap) return null;
  return round1(cap - team.seasonSpend);
}

export function canSpend(career: Career, team: TeamState, amount: number): string | null {
  if (team.balance < amount) return 'Saldo insuficiente.';
  const rem = capRemaining(career, team);
  if (rem !== null && rem < amount) return `Excede o teto orçamentário (restam US$ ${rem.toFixed(1)} mi).`;
  return null;
}

export function startProject(career: Career, team: TeamState, part: PartId, intensity: 'normal' | 'push', rng: Rng): string | null {
  if (team.projects.length >= projectSlots(team)) return 'Sem capacidade na fábrica: amplie a Fábrica ou aguarde projetos terminarem.';
  if (team.projects.some((p) => p.part === part)) return 'Já existe um projeto em andamento para essa peça.';
  const q = projectQuote(career, team, part, intensity);
  if (q.expected <= 0.05) return part === 'engine' ? 'Limite de integração do motor de cliente atingido.' : 'Peça já no limite técnico.';
  const err = canSpend(career, team, q.cost);
  if (err) return err;
  team.balance -= q.cost;
  team.seasonSpend += q.cost;
  const p: DevProject = { id: rng.id('p'), part, intensity, remaining: q.duration, total: q.duration, cost: q.cost, expected: q.expected };
  team.projects.push(p);
  return null;
}

// Avança projetos em um intervalo entre corridas. Retorna mensagens.
export function progressProjects(career: Career, team: TeamState, rng: Rng): string[] {
  const msgs: string[] = [];
  const keep: DevProject[] = [];
  for (const p of team.projects) {
    p.remaining -= 1;
    if (p.remaining > 0) { keep.push(p); continue; }
    const q = projectQuote(career, team, p.part, p.intensity);
    if (rng.chance(q.failChance)) {
      msgs.push(`${PART_NAME[p.part]}: a nova versão não correlacionou com o túnel de vento — sem ganho.`);
      continue;
    }
    const gain = round1(p.expected * rng.range(0.55, 1.3));
    const cap = p.part === 'engine' ? engineCap(career, team) : 100;
    const before = team.parts[p.part];
    team.parts[p.part] = Math.min(cap, before + gain);
    const real = round1(team.parts[p.part] - before);
    team.devGain += real;
    msgs.push(`${PART_NAME[p.part]} atualizada: +${real.toFixed(1)} (agora ${team.parts[p.part].toFixed(1)}).`);
  }
  team.projects = keep;
  // clientes recebem as atualizações do fornecedor
  if (!team.works) {
    const lvl = supplierLevel(career, team.engine) - 1;
    if (team.parts.engine < lvl) team.parts.engine = lvl;
  }
  return msgs;
}

// ---------- Instalações ----------
export const FACILITIES: { id: keyof TeamState['facilities']; name: string; desc: string }[] = [
  { id: 'windTunnel', name: 'Túnel de vento', desc: 'Aumenta o ganho dos projetos aerodinâmicos.' },
  { id: 'cfd', name: 'Cluster de CFD', desc: 'Ganho aerodinâmico e menor chance de peças que não correlacionam.' },
  { id: 'simulator', name: 'Simulador', desc: 'Melhora acertos nos treinos e projetos de chassi.' },
  { id: 'factory', name: 'Fábrica', desc: 'Mais projetos simultâneos, confiabilidade e produção mais rápida no nível 5.' },
  { id: 'marketing', name: 'Hospitalidade e marketing', desc: 'Aumenta a receita de patrocínio.' },
];

export function facilityUpgradeCost(level: number) { return round1(6 + level * 5); }
export function facilityUpkeep(team: TeamState) {
  return Object.values(team.facilities).reduce((a, l) => a + l * 0.03, 0);
}

export function startFacilityUpgrade(career: Career, team: TeamState, fac: keyof TeamState['facilities']): string | null {
  if (team.facUpgrade) return 'Já existe uma obra em andamento.';
  const lvl = team.facilities[fac];
  if (lvl >= 5) return 'Instalação já está no nível máximo.';
  const cost = facilityUpgradeCost(lvl);
  const err = canSpend(career, team, cost);
  if (err) return err;
  team.balance -= cost;
  team.seasonSpend += cost;
  team.facUpgrade = { fac, remaining: 4 };
  return null;
}

export function progressFacility(team: TeamState): string | null {
  if (!team.facUpgrade) return null;
  team.facUpgrade.remaining -= 1;
  if (team.facUpgrade.remaining > 0) return null;
  const f = team.facUpgrade.fac;
  team.facilities[f] = Math.min(5, team.facilities[f] + 1);
  team.facUpgrade = null;
  return `Obra concluída: ${FACILITIES.find((x) => x.id === f)!.name} agora nível ${team.facilities[f]}.`;
}
