import { standings } from '../../engine/career';
import { computeAttrs, overallScore } from '../../engine/car';
import { PLAYER_ID } from '../../engine/driverCareer/driver';
import { carCompetitiveness } from '../../engine/driverCareer/series';
import { ratingsOf, teamDrivers } from '../../engine/people';
import { Meter, PageTitle, Panel, Stat, TeamDot } from '../components/ui';
import { DriverLine, champOf, useDCareer } from './components';

/** Minha Equipe: carro, companheiro, posição no campeonato e contrato. */
export default function DCTeam() {
  const dc = useDCareer();
  const c = champOf(dc);
  const tid = dc.contract?.teamId ?? '';
  const team = c.teams[tid];
  if (!team) return <PageTitle title="Minha equipe" sub="Sem equipe no momento." />;
  const pos = standings(c).constructors.findIndex((x) => x.t === tid) + 1;
  const pts = standings(c).constructors.find((x) => x.t === tid)?.pts ?? 0;
  const comp = dc.category === 'F1'
    ? (() => { const all = c.teamOrder.map((t) => overallScore(computeAttrs(c.teams[t], c.year))); const s = overallScore(computeAttrs(team, c.year)); const mx = Math.max(...all), mn = Math.min(...all); return mx === mn ? 50 : Math.round(25 + ((s - mn) / (mx - mn)) * 75); })()
    : carCompetitiveness(c, tid);
  const k = dc.contract!;
  return (
    <div>
      <PageTitle title="Minha equipe" sub={dc.category === 'F1' ? 'Fórmula 1' : 'Categoria de base'} />
      <Panel>
        <div className="flex items-center gap-3 pt-4">
          <TeamDot color={team.color} color2={team.color2} size={28} />
          <div className="min-w-0">
            <div className="text-2xl font-black truncate">{team.name}</div>
            <div className="text-sm text-muted">{team.chassis}{dc.category === 'F1' ? ` · ${team.engineLabel}` : ''}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          <Stat label="Equipes" value={`${pos}º`} sub={`${pts} pontos`} />
          <Stat label="Temporada anterior" value={team.lastConstructorPos ? `${team.lastConstructorPos}º` : '—'} sub={team.lastConstructorPos ? 'entre as equipes' : 'sem dado cadastrado'} />
          <Stat label="Contrato" value={`até ${k.endYear}`} sub={`desde ${k.startYear}`} />
          <Stat label="Salário" value={k.salary ? `US$ ${k.salary.toFixed(1)} mi` : '—'} sub={k.salary ? 'por temporada' : 'custos cobertos pelos patrocinadores'} />
        </div>
        <div className="mt-4"><Meter label="Competitividade do carro" value={comp} color={team.color === '#f2f2f2' ? '#9aa0a6' : team.color} /></div>
      </Panel>
      <Panel title="Pilotos" className="mt-4">
        <div className="space-y-1.5">
          {teamDrivers(c, tid).map((d) => <DriverLine key={d} id={d} rating={ratingsOf(c, d).overall} me={d === PLAYER_ID} />)}
        </div>
      </Panel>
    </div>
  );
}
