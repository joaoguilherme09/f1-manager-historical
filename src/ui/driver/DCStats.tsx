import type { CategoryId, DCStatLine } from '../../engine/driverCareer/types';
import { PageTitle, Panel, Scroll } from '../components/ui';
import { useDCareer } from './components';

const ROWS: { k: keyof DCStatLine; label: string }[] = [
  { k: 'races', label: 'Corridas disputadas' }, { k: 'wins', label: 'Vitórias' }, { k: 'podiums', label: 'Pódios' },
  { k: 'poles', label: 'Pole positions' }, { k: 'fastestLaps', label: 'Voltas mais rápidas' }, { k: 'points', label: 'Pontos conquistados' },
  { k: 'dnfs', label: 'Abandonos' }, { k: 'bestFinish', label: 'Melhor posição em corrida' }, { k: 'bestChampPos', label: 'Melhor posição no campeonato' },
  { k: 'seasons', label: 'Temporadas disputadas' },
];
const fmt = (k: keyof DCStatLine, v: number | null) => (v === null ? '—' : k === 'bestFinish' || k === 'bestChampPos' ? `${v}º` : String(v));
const CAT: Record<CategoryId, string> = { F3: 'F3', F2: 'F2 / GP2', F1: 'Fórmula 1' };
