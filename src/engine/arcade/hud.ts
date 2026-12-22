// Configuração do HUD: indicadores podem ser ligados, desligados, reordenados e mudados de região da
// tela. Os indicadores críticos de segurança (bandeiras, danos graves e penalidades) nunca somem por
// completo: desligados, aparecem em versão compacta quando há algo a mostrar.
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

/** Regiões da tela: as informações ficam distribuídas em volta da pista, não num canto só. */
export type HudZone = 'top' | 'alerts' | 'left' | 'right' | 'bottom' | 'radio';

export const HUD_ZONES: { id: HudZone; name: string }[] = [
  { id: 'top', name: 'Topo (volta e tempos)' },
  { id: 'alerts', name: 'Canto superior direito (bandeiras e alertas)' },
  { id: 'left', name: 'Lateral esquerda (pneus e combustível)' },
  { id: 'right', name: 'Lateral direita (danos e componentes)' },
  { id: 'bottom', name: 'Centro inferior (velocidade e marcha)' },
  { id: 'radio', name: 'Rádio da equipe' },
];

export const DEFAULT_ZONE: Record<HudWidget, HudZone> = {
  lap: 'top', timing: 'top',
  flags: 'alerts', penalties: 'alerts',
  speed: 'bottom', drs: 'bottom', hybrid: 'bottom',
  tyres: 'left', fuel: 'left', minimap: 'left',
  damage: 'right', components: 'right',
  messages: 'radio',
};

/** Ordem padrão: agrupada pelas regiões (dentro de cada região, de cima para baixo / da esquerda para a direita). */
export const DEFAULT_ORDER: HudWidget[] = ['lap', 'timing', 'flags', 'penalties', 'drs', 'speed', 'hybrid', 'tyres', 'fuel', 'minimap', 'damage', 'components', 'messages'];

export interface HudConfig {
  order: HudWidget[];
  hidden: HudWidget[];
  /** Região escolhida pelo jogador (o que não estiver aqui usa a região padrão). */
  zones: Partial<Record<HudWidget, HudZone>>;
}

export const defaultHud = (): HudConfig => ({ order: [...DEFAULT_ORDER], hidden: [], zones: {} });

export const zoneOf = (cfg: HudConfig, id: HudWidget): HudZone => cfg.zones?.[id] ?? DEFAULT_ZONE[id];

export function setZone(cfg: HudConfig, id: HudWidget, zone: HudZone): HudConfig {
  const zones = { ...cfg.zones };
  if (zone === DEFAULT_ZONE[id]) delete zones[id]; else zones[id] = zone;
  return { ...cfg, zones };
}

/** Indicadores de uma região, na ordem configurada. */
export const widgetsIn = (cfg: HudConfig, zone: HudZone) => cfg.order.filter((id) => zoneOf(cfg, id) === zone);

export const isCritical = (id: HudWidget) => !!HUD_WIDGETS.find((w) => w.id === id)?.critical;

/** Corrige uma configuração salva (versões antigas, itens desconhecidos ou faltando). Configurações
 * da versão 1.0 (sem regiões e com a ordem antiga de coluna única) passam a usar a nova distribuição,
 * mantendo o que o jogador desligou. */
export function sanitizeHud(cfg?: Partial<HudConfig> | null): HudConfig {
  const known = new Set(HUD_WIDGETS.map((w) => w.id));
  const legacy = !cfg?.zones;
  const order = legacy ? [...DEFAULT_ORDER] : (cfg?.order ?? []).filter((id): id is HudWidget => known.has(id as HudWidget));
  for (const id of DEFAULT_ORDER) if (!order.includes(id)) order.push(id);
  const hidden = [...new Set((cfg?.hidden ?? []).filter((id): id is HudWidget => known.has(id as HudWidget)))];
  const zoneIds = new Set(HUD_ZONES.map((z) => z.id));
  const zones: Partial<Record<HudWidget, HudZone>> = {};
  for (const [id, z] of Object.entries(cfg?.zones ?? {})) if (known.has(id as HudWidget) && zoneIds.has(z as HudZone) && z !== DEFAULT_ZONE[id as HudWidget]) zones[id as HudWidget] = z as HudZone;
  return { order: [...new Set(order)], hidden, zones };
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

/** Sobe/desce o indicador dentro da sua região (troca de lugar com o vizinho da mesma região). */
export function moveWidget(cfg: HudConfig, id: HudWidget, dir: -1 | 1): HudConfig {
  const order = [...cfg.order];
  const zone = zoneOf(cfg, id);
  const i = order.indexOf(id);
  if (i < 0) return cfg;
  let j = i + dir;
  while (j >= 0 && j < order.length && zoneOf(cfg, order[j]) !== zone) j += dir;
  if (j < 0 || j >= order.length) return cfg;
  [order[i], order[j]] = [order[j], order[i]];
  return { ...cfg, order };
}
