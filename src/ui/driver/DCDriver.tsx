import { playerOverall } from '../../engine/driverCareer';
import { NATIONS, PLAYER_ID, fullName, playerAge } from '../../engine/driverCareer/driver';
import { ratingsOf } from '../../engine/people';
import { PageTitle, Panel, Rating, Stat } from '../components/ui';
import { AttrList, Helmet, champOf, useDCareer } from './components';

/** Meu Piloto: perfil, atributos e como a simulação o enxerga. */
export default function DCDriver() {
  const dc = useDCareer();
  const p = dc.player;
  const nation = NATIONS.find((n) => n.flag === p.nat)?.name ?? '';
  const r = ratingsOf(champOf(dc), PLAYER_ID);
  return (
    <div>
      <PageTitle title="Meu piloto" sub={`${p.nat} ${nation}`} />
      <div className="grid lg:grid-cols-[1fr_1.3fr] gap-4">
        <Panel>
          <div className="flex items-center gap-4 pt-4">
            <Helmet look={p.look} size={96} />
            <div className="min-w-0">
              <div className="text-3xl font-black leading-tight truncate">{fullName(p)}</div>
              <div className="text-muted text-sm">#{p.number} · {playerAge(dc)} anos · {dc.contract?.teamName ?? 'sem equipe'}</div>
              <div className="mt-2 text-sm">Geral <Rating v={playerOverall(dc)} /></div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-4">
            <Stat label="Corridas" value={dc.stats.total.races} />
            <Stat label="Vitórias" value={dc.stats.total.wins} />
            <Stat label="Pódios" value={dc.stats.total.podiums} />
          </div>
        </Panel>
        <Panel title="Atributos" right={<span className="text-[11px] normal-case">variação na temporada</span>}>
          <AttrList attrs={p.attrs} base={p.seasonStart} />
          <p className="text-xs text-muted mt-3">Os atributos sobem aos poucos com as corridas (resultados, poles, vitórias, regularidade e experiência). Há limite por etapa e por temporada.</p>
        </Panel>
      </div>
      <Panel title="Na simulação" className="mt-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-sm">
          {[['Volta lançada', r.pace], ['Corrida', r.racecraft], ['Consistência', r.consistency], ['Pneus', r.tyre], ['Chuva', r.wet]].map(([l, v]) => (
            <div key={l as string} className="bg-panel2 rounded-lg p-2"><div className="text-[11px] text-muted">{l}</div><Rating v={v as number} /></div>
          ))}
        </div>
        <p className="text-xs text-muted mt-2">São as mesmas avaliações que os pilotos do Team Management usam nos treinos, na classificação e nas corridas.</p>
      </Panel>
    </div>
  );
}
