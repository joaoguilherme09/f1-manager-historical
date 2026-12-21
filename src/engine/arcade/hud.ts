// Configuração do HUD: indicadores podem ser ligados, desligados e reordenados. Os indicadores
// críticos de segurança (bandeiras, danos graves e penalidades) nunca somem por completo:
// desligados, aparecem em versão compacta quando há algo a mostrar.
import type { CarSpec } from './spec';

export type HudWidget =
  | 'speed' | 'timing' | 'lap' | 'tyres' | 'fuel' | 'hybrid' | 'drs'
  | 'components' | 'damage' | 'penalties' | 'flags' | 'minimap' | 'messages';

export const HUD_WIDGETS: { id: HudWidget; name: string; critical?: boolean }[] = [
  { id: 'speed', name: 'Velocidade e marcha' },
  { id: 'timing', name: 'Tempos (atual, melhor, setores)' },
  { id: 'lap', name: 'Volta e tempo de sessão' },
  { id: 'tyres', name: 'Pneus' },
  { id: 'fuel', name: 'Combustível' },
  { id: 'hybrid', name: 'KERS / ERS' },
  { id: 'drs', name: 'DRS' },
  { id: 'components', name: 'Integridade dos componentes' },
  { id: 'damage', name: 'Alertas de danos', critical: true },
  { id: 'penalties', name: 'Penalidades', critical: true },
  { id: 'flags', name: 'Bandeiras', critical: true },
  { id: 'minimap', name: 'Mapa do circuito' },
  { id: 'messages', name: 'Mensagens da equipe' },
];

export interface HudConfig {
  order: HudWidget[];
  hidden: HudWidget[];
}

export const defaultHud = (): HudConfig => ({ order: HUD_WIDGETS.map((w) => w.id), hidden: [] });

export const isCritical = (id: HudWidget) => !!HUD_WIDGETS.find((w) => w.id === id)?.critical;

/** Corrige uma configuração salva (versões antigas, itens desconhecidos ou faltando). */
export function sanitizeHud(cfg?: Partial<HudConfig> | null): HudConfig {
  const known = new Set(HUD_WIDGETS.map((w) => w.id));
  const order = (cfg?.order ?? []).filter((id): id is HudWidget => known.has(id as HudWidget));
  for (const w of HUD_WIDGETS) if (!order.includes(w.id)) order.push(w.id);
  const hidden = [...new Set((cfg?.hidden ?? []).filter((id): id is HudWidget => known.has(id as HudWidget)))];
  return { order: [...new Set(order)], hidden };
}

/** O recurso existe no regulamento da temporada? (ERS/KERS/DRS só quando existirem). */
export function applicable(spec: Pick<CarSpec, 'hybrid' | 'drs'>, id: HudWidget) {
  if (id === 'hybrid') return spec.hybrid !== 'none';
  if (id === 'drs') return spec.drs;
  return true;
}

export type WidgetMode = 'full' | 'compact' | 'off';

/** Como mostrar o indicador: os críticos desligados ficam compactos, nunca somem. */
export function widgetMode(cfg: HudConfig, spec: Pick<CarSpec, 'hybrid' | 'drs'>, id: HudWidget): WidgetMode {
  if (!applicable(spec, id)) return 'off';
  if (!cfg.hidden.includes(id)) return 'full';
  return isCritical(id) ? 'compact' : 'off';
}

export function toggleWidget(cfg: HudConfig, id: HudWidget): HudConfig {
  const hidden = cfg.hidden.includes(id) ? cfg.hidden.filter((h) => h !== id) : [...cfg.hidden, id];
  return { ...cfg, hidden };
}

export function moveWidget(cfg: HudConfig, id: HudWidget, dir: -1 | 1): HudConfig {
  const order = [...cfg.order];
  const i = order.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return cfg;
  [order[i], order[j]] = [order[j], order[i]];
  return { ...cfg, order };
}
