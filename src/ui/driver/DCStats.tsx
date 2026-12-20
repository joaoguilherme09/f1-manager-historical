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

/** Estatísticas da carreira: total e por categoria. */
export default function DCStats() {
  const dc = useDCareer();
  const cats = (Object.keys(dc.stats.byCategory) as CategoryId[]).filter((c) => dc.stats.byCategory[c]);
  return (
    <div>
      <PageTitle title="Estatísticas" sub="Carreira completa e por categoria (corridas sprint contam como corridas)" />
      <Panel pad={false}>
        <div className="px-4 py-3">
          <Scroll>
            <table className="tbl">
              <thead><tr><th></th><th className="text-right">Carreira</th>{cats.map((c) => <th key={c} className="text-right">{CAT[c]}</th>)}</tr></thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.k}>
                    <td className="font-semibold">{r.label}</td>
                    <td className="num text-right font-bold">{fmt(r.k, r.k === 'bestChampPos' ? null : dc.stats.total[r.k])}</td>
                    {cats.map((c) => <td key={c} className="num text-right">{fmt(r.k, dc.stats.byCategory[c]![r.k])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
          <p className="text-xs text-muted mt-2">A melhor posição no campeonato é mostrada por categoria (campeonatos diferentes não se comparam).</p>
        </div>
      </Panel>
    </div>
  );
}
