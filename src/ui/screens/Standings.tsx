import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { standings } from '../../engine/career';
import { useCareer } from '../App';
import { LineChart, type Series } from '../components/Charts';
import { PageTitle, Panel, Tabs, TeamDot } from '../components/ui';

export default function Standings() {
  const c = useCareer();
  const [tab, setTab] = useState<'drivers' | 'teams'>('drivers');
  const st = standings(c);
  const labels = c.results.map((r) => `E${r.round + 1}`);
  // pontos acumulados por etapa
  const cum = (pred: (row: { d: string; t: string }) => boolean) => {
    let acc = 0;
    return c.results.map((r) => { acc += [...r.race, ...(r.sprint ?? [])].filter(pred).reduce((a, x) => a + x.pts, 0); return acc; });
  };
  const seenTeam = new Set<string>();
  const dSeries: Series[] = st.drivers.slice(0, 6).map((d) => {
    const team = c.teams[d.t];
    const dashed = seenTeam.has(d.t); seenTeam.add(d.t);
    return { name: DRIVERS[d.d].code, color: team?.color === '#ffffff' || team?.color === '#f2f2f2' || team?.color === '#f4f4f4' ? team.color2 : team?.color ?? '#888', values: cum((x) => x.d === d.d), dashed };
  });
  const tSeries: Series[] = st.constructors.slice(0, 6).map((t) => {
    const team = c.teams[t.t];
    return { name: team.short, color: ['#ffffff', '#f2f2f2', '#f4f4f4'].includes(team.color) ? team.color2 : team.color, values: cum((x) => x.t === t.t) };
  });
  return (
    <div className="space-y-4">
      <PageTitle title={`Campeonatos ${c.year}`} sub={`${c.results.length}/${c.calendar.length} etapas disputadas · ${c.teamOrder.length} equipes · ${st.drivers.length} pilotos classificados`} right={<Tabs value={tab} onChange={setTab} tabs={[{ id: 'drivers', label: 'Pilotos' }, { id: 'teams', label: 'Construtores' }]} />} />
      <div className="grid xl:grid-cols-[1fr_1fr] gap-4">
        <Panel title={tab === 'drivers' ? 'Mundial de Pilotos' : 'Mundial de Construtores'} pad={false}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Pos</th><th>{tab === 'drivers' ? 'Piloto' : 'Equipe'}</th>{tab === 'drivers' && <th className="hidden sm:table-cell">Equipe</th>}<th className="text-center">Vit.</th><th className="text-center">Pód.</th><th className="text-right">Pts</th></tr></thead>
              <tbody>
                {tab === 'drivers' ? st.drivers.map((d, i) => (
                  <tr key={d.d} className={c.drivers[d.d]?.teamId === c.playerTeamId ? 'bg-accent/10' : ''}>
                    <td className="num font-bold">{i + 1}</td>
                    <td>{DRIVERS[d.d].nat} {DRIVERS[d.d].name}</td>
                    <td className="hidden sm:table-cell"><span className="inline-flex items-center gap-1.5"><TeamDot color={c.teams[d.t]?.color ?? '#555'} />{c.teams[d.t]?.short}</span></td>
                    <td className="num text-center">{d.wins}</td><td className="num text-center">{d.podiums}</td><td className="num text-right font-bold">{d.pts}</td>
                  </tr>
                )) : st.constructors.map((t, i) => (
                  <tr key={t.t} className={t.t === c.playerTeamId ? 'bg-accent/10' : ''}>
                    <td className="num font-bold">{i + 1}</td>
                    <td><span className="inline-flex items-center gap-2"><TeamDot color={c.teams[t.t].color} color2={c.teams[t.t].color2} />{c.teams[t.t].name}</span></td>
                    <td className="num text-center">{t.wins}</td><td className="num text-center">{t.podiums}</td><td className="num text-right font-bold">{t.pts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="Evolução dos pontos (top 6)">
          {c.results.length ? <LineChart series={tab === 'drivers' ? dSeries : tSeries} labels={labels} unit="pts" /> : <p className="text-muted text-sm py-6">O gráfico aparece após a primeira corrida.</p>}
          {tab === 'drivers' && c.results.length > 0 && <p className="text-[11px] text-muted mt-2">Cores das equipes; linha tracejada = segundo piloto da mesma equipe.</p>}
        </Panel>
      </div>
    </div>
  );
}
