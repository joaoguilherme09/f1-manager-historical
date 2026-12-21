import { useEffect, useRef } from 'react';
import {
  type ArcadeSession, type HudConfig, type HudWidget, type Severity, COMPONENTS, SEVERITY_NAME, damageSummary, fmtDelta, fmtLap,
  idealLap, integrity, kmh, recent, tyreGripOf, widgetMode, worstSeverity,
} from '../../engine/arcade';
import { Tyre } from '../components/ui';
import { drawMinimap } from './render';

export const SEV_COLOR: Record<Severity, string> = { ok: '#30d158', leve: '#a3e635', moderada: '#ffd60a', grave: '#ff9f0a', critica: '#ff453a' };
const FLAG: Record<ArcadeSession['flag'], [string, string]> = {
  green: ['#30d158', 'Pista livre'], yellow: ['#ffd60a', 'Bandeira amarela'], red: ['#ff453a', 'Bandeira vermelha'],
  chequered: ['#f5f5f5', 'Bandeira quadriculada'], blackOrange: ['#ff9f0a', 'Preta e laranja: box obrigatório'],
};
