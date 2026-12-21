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
