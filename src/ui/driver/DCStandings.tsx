import { useState } from 'react';
import { seriesName } from '../../data/feeder';
import { standings } from '../../engine/career';
import { PageTitle, Panel, Tabs } from '../components/ui';
import { DriverTable, TeamTable, champOf, useDCareer } from './components';

/** Classificação do campeonato do piloto (e, na categoria de base, a F1 do universo compartilhado). */
export default function DCStandings() {
  const dc = useDCareer();
  const [tab, setTab] = useState<'drivers' | 'teams' | 'f1'>('drivers');
  const c = tab === 'f1' ? dc.world : champOf(dc);
  const tabs = [
    { id: 'drivers' as const, label: 'Pilotos' },
    { id: 'teams' as const, label: 'Equipes' },
    ...(dc.category !== 'F1' ? [{ id: 'f1' as const, label: `F1 ${dc.world.year}` }] : []),
  ];
  const leader = standings(c).drivers[0];
  return (
    <div>
      <PageTitle title="Classificação" sub={tab === 'f1' ? `Fórmula 1 ${dc.world.year} · etapa ${dc.world.round}/${dc.world.calendar.length} (universo compartilhado)` : `${dc.category === 'F1' ? 'Fórmula 1' : seriesName(dc.year)} ${dc.year}`} right={<Tabs tabs={tabs} value={tab} onChange={setTab} />} />
      <Panel pad={false}>
        <div className="px-4 py-3">
          {tab === 'teams' ? <TeamTable c={c} mine={dc.contract?.teamId} /> : <DriverTable c={c} />}
          {!leader && <p className="text-sm text-muted">Sem pontos ainda.</p>}
        </div>
      </Panel>
    </div>
  );
}
