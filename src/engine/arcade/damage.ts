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
