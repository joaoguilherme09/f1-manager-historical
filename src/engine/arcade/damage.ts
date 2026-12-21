// Danos e desgaste por componente. Cada peça tem integridade própria (100% = nova e intacta),
// separando o desgaste natural (uso) dos danos de acidente (batidas, brita, zebras).
import { Rng, clamp } from '../rng';

export type ComponentId =
  | 'frontWing' | 'rearWing' | 'suspension' | 'wheels' | 'tyres' | 'brakes'
  | 'bodywork' | 'floor' | 'engine' | 'gearbox' | 'cooling';

export const COMPONENTS: { id: ComponentId; name: string; essential: boolean }[] = [
  { id: 'frontWing', name: 'Asa dianteira', essential: false },
  { id: 'rearWing', name: 'Asa traseira', essential: false },
  { id: 'suspension', name: 'Suspensão', essential: true },
  { id: 'wheels', name: 'Rodas', essential: true },
  { id: 'tyres', name: 'Pneus', essential: true },
  { id: 'brakes', name: 'Freios', essential: true },
  { id: 'bodywork', name: 'Carroceria e laterais', essential: false },
  { id: 'floor', name: 'Assoalho', essential: false },
  { id: 'engine', name: 'Motor', essential: true },
  { id: 'gearbox', name: 'Câmbio', essential: true },
  { id: 'cooling', name: 'Refrigeração', essential: false },
];
export const COMPONENT_NAME = Object.fromEntries(COMPONENTS.map((c) => [c.id, c.name])) as Record<ComponentId, string>;

export interface ComponentState {
  /** Desgaste natural acumulado (pontos percentuais). */
  wear: number;
  /** Danos de acidente acumulados (pontos percentuais). */
  damage: number;
  /** Falha mecânica já ocorrida (peça inutilizada até ser trocada). */
  failed?: boolean;
}

export type DamageState = Record<ComponentId, ComponentState>;

export type Severity = 'ok' | 'leve' | 'moderada' | 'grave' | 'critica';
export const SEVERITY_NAME: Record<Severity, string> = { ok: 'Sem danos', leve: 'Leve', moderada: 'Moderada', grave: 'Grave', critica: 'Crítica' };

export function freshDamage(): DamageState {
  return Object.fromEntries(COMPONENTS.map((c) => [c.id, { wear: 0, damage: 0 }])) as DamageState;
}

/** Integridade (0–100%). */
export function integrity(st: ComponentState) {
  if (st.failed) return 0;
  return clamp(100 - st.wear - st.damage, 0, 100);
}

export function severityOf(int: number): Severity {
  if (int >= 85) return 'ok';
  if (int >= 65) return 'leve';
  if (int >= 40) return 'moderada';
  if (int >= 15) return 'grave';
  return 'critica';
}

/** Pior gravidade entre os componentes (o pneu gasto não conta como dano). */
export function worstSeverity(dm: DamageState): Severity {
  const order: Severity[] = ['ok', 'leve', 'moderada', 'grave', 'critica'];
  let w = 0;
  for (const c of COMPONENTS) {
    const st = dm[c.id];
    const v = c.id === 'tyres' ? 100 - st.damage : integrity(st);
    w = Math.max(w, order.indexOf(severityOf(st.failed ? 0 : v)));
  }
  return order[w];
}

/** Fração 0..1 da integridade de um componente. */
export const frac = (dm: DamageState, id: ComponentId) => integrity(dm[id]) / 100;

/** Efeitos dos danos e do desgaste no desempenho (multiplicadores aplicados na física). */
export interface Effects {
  frontGrip: number;
  rearGrip: number;
  downforce: number;
  drag: number;
  power: number;
  brake: number;
  /** Puxão na direção (−1..1, positivo = lado da normal) e vibração. */
  pull: number;
  shake: number;
  /** Tempo extra de troca de marcha e marchas perdidas no topo. */
  shiftExtra: number;
  lostGears: number;
  /** Aquecimento do motor (0 = normal, 1 = superaquecido). */
  heat: number;
}

export function effects(dm: DamageState, pullSide: number): Effects {
  const fw = frac(dm, 'frontWing'), rw = frac(dm, 'rearWing'), su = frac(dm, 'suspension'), wh = frac(dm, 'wheels');
  const br = frac(dm, 'brakes'), bo = frac(dm, 'bodywork'), fl = frac(dm, 'floor'), en = frac(dm, 'engine');
  const gb = frac(dm, 'gearbox'), co = frac(dm, 'cooling');
  const loss = (f: number, k: number, p = 1) => 1 - k * Math.pow(1 - f, p);
  return {
    frontGrip: loss(fw, 0.3) * loss(su, 0.18) * loss(wh, 0.25, 1.5),
    rearGrip: loss(rw, 0.3) * loss(su, 0.18) * loss(wh, 0.25, 1.5),
    downforce: loss(fl, 0.35) * loss(fw, 0.12) * loss(rw, 0.12),
    drag: 1 + 0.18 * (1 - bo) + 0.06 * (1 - fw),
    power: en <= 0 ? 0 : loss(en, 0.45, 1.3) * (co < 0.2 ? 0.85 : 1),
    brake: br <= 0 ? 0.25 : loss(br, 0.55, 1.2),
    pull: pullSide * (0.09 * (1 - su) + 0.12 * Math.pow(1 - wh, 1.5)),
    shake: Math.max(1 - wh, (1 - su) * 0.6),
    shiftExtra: (1 - gb) * 0.25,
    lostGears: gb < 0.25 ? 2 : gb < 0.45 ? 1 : 0,
    heat: clamp((0.75 - co) / 0.6, 0, 1),
  };
}

/** Desgaste natural por metro (pontos percentuais), em uso normal de corrida. */
const WEAR_PER_KM: Record<Exclude<ComponentId, 'tyres'>, number> = {
  frontWing: 0.01, rearWing: 0.01, suspension: 0.03, wheels: 0.015, brakes: 0.22,
  bodywork: 0.005, floor: 0.015, engine: 0.06, gearbox: 0.045, cooling: 0.012,
};

export interface WearInput {
  meters: number;
  /** Giro relativo do motor (0..1), frenagem usada (0..1), trocas de marcha no passo. */
  rpm: number;
  braking: number;
  shifts: number;
  surface: string;
  /** Multiplicadores: sessão (treino livre = 0,6), confiabilidade do carro e superaquecimento. */
  sessionMul: number;
  carMul: number;
}

/** Aplica o desgaste natural de um passo de simulação. */
export function applyWear(dm: DamageState, w: WearInput, heat: number) {
  const km = w.meters / 1000;
  const m = w.sessionMul * w.carMul;
  const add = (id: Exclude<ComponentId, 'tyres'>, k: number) => { if (!dm[id].failed) dm[id].wear = Math.min(100, dm[id].wear + WEAR_PER_KM[id] * km * k * m); };
  add('engine', (0.5 + w.rpm * 0.8) * (1 + heat * 4));
  add('gearbox', 1 + w.shifts * 25);
  add('brakes', 0.2 + w.braking * 3.5);
  add('suspension', w.surface === 'kerb' ? 6 : w.surface === 'gravel' ? 8 : 1);
  add('floor', w.surface === 'kerb' ? 5 : w.surface === 'gravel' ? 10 : 1);
  add('cooling', w.surface === 'grass' || w.surface === 'gravel' ? 12 : 1); // radiadores entupidos de grama e brita
  add('wheels', w.surface === 'kerb' ? 3 : 1);
  add('frontWing', 1);
  add('rearWing', 1);
  add('bodywork', w.surface === 'gravel' ? 6 : 1);
}

export type ImpactZone = 'front' | 'side' | 'rear';

export interface ImpactResult {
  zone: ImpactZone;
  /** Velocidade de impacto (km/h, componente contra a barreira). */
  kmh: number;
  hits: { id: ComponentId; amount: number }[];
  puncture: boolean;
}

/**
 * Batida numa barreira. `vn` é a velocidade (m/s) na direção da barreira e `zone` a parte do
 * carro que bateu. Impactos abaixo de ~10 km/h só arranham. A distribuição usa o rng da sessão
 * (determinístico): nada é sorteado sem uma batida que o justifique.
 */
export function applyImpact(dm: DamageState, vn: number, zone: ImpactZone, rng: Rng): ImpactResult {
  const kmh = vn * 3.6;
  const e = Math.max(0, kmh - 10);
  const k = Math.pow(e, 1.35) * 0.32;
  const hits: { id: ComponentId; amount: number }[] = [];
  const hit = (id: ComponentId, share: number) => {
    const amount = k * share * rng.range(0.7, 1.3);
    if (amount < 0.05) return;
    dm[id].damage = Math.min(100, dm[id].damage + amount);
    hits.push({ id, amount });
  };
  if (zone === 'front') { hit('frontWing', 1.6); hit('suspension', 0.7); hit('wheels', 0.45); hit('bodywork', 0.4); hit('cooling', 0.35); hit('floor', 0.2); }
  else if (zone === 'side') { hit('wheels', 1.0); hit('suspension', 1.0); hit('bodywork', 0.8); hit('cooling', 0.4); hit('floor', 0.3); hit('frontWing', 0.25); }
  else { hit('rearWing', 1.6); hit('gearbox', 0.7); hit('suspension', 0.5); hit('floor', 0.45); hit('engine', 0.2); }
  const puncture = kmh > 25 && rng.chance(Math.min(0.85, (kmh - 25) / 70));
  if (puncture) dm.tyres.damage = Math.min(100, dm.tyres.damage + 70);
  return { zone, kmh, hits, puncture };
}

/** Pancadas de pequena energia (zebras altas, brita): danos leves e graduais. */
export function scrape(dm: DamageState, id: ComponentId, amount: number) {
  dm[id].damage = Math.min(100, dm[id].damage + amount);
}

export type FailureKind = 'retire' | 'mustPit' | 'degraded';

export interface Failure {
  id: ComponentId;
  kind: FailureKind;
  text: string;
}

const FAILURE_TEXT: Record<ComponentId, [FailureKind, string]> = {
  engine: ['retire', 'Falha de motor'],
  gearbox: ['retire', 'Câmbio quebrado'],
  suspension: ['mustPit', 'Suspensão danificada: direção comprometida'],
  wheels: ['mustPit', 'Roda solta'],
  tyres: ['mustPit', 'Pneu furado'],
  brakes: ['mustPit', 'Falha nos freios'],
  cooling: ['degraded', 'Superaquecimento: refrigeração danificada'],
  frontWing: ['degraded', 'Asa dianteira quebrada'],
  rearWing: ['degraded', 'Asa traseira danificada'],
  floor: ['degraded', 'Assoalho danificado'],
  bodywork: ['degraded', 'Carroceria danificada'],
};

/**
 * Risco de falha de componentes em estado crítico (integridade < 15%). A taxa cresce
 * conforme a integridade cai; peças acima do limite crítico nunca quebram sozinhas.
 * Integridade zero numa peça essencial é falha imediata.
 */
export function checkFailures(dm: DamageState, dt: number, rng: Rng): Failure[] {
  const out: Failure[] = [];
  for (const c of COMPONENTS) {
    const st = dm[c.id];
    if (st.failed) continue;
    const int = integrity(st);
    if (int >= 15) continue;
    const hazard = int <= 0 ? Infinity : 0.04 * Math.pow((15 - int) / 15, 2);
    if (hazard === Infinity || rng.chance(1 - Math.exp(-hazard * dt))) {
      const [kind, text] = FAILURE_TEXT[c.id];
      if (kind !== 'degraded' || int <= 0) st.failed = true; // peça inutilizada
      else st.damage = Math.min(100, st.damage + 10); // piora, mas o carro segue
      out.push({ id: c.id, kind, text });
    }
  }
  return out;
}

/** Resumo para o HUD e o registro da sessão. */
export function damageSummary(dm: DamageState) {
  return COMPONENTS.map((c) => {
    const st = dm[c.id];
    const int = integrity(st);
    return { id: c.id, name: c.name, integrity: Math.round(int), wear: Math.round(st.wear), damage: Math.round(st.damage), severity: severityOf(int), failed: !!st.failed };
  });
}
