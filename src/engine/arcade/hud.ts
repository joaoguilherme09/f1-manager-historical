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
