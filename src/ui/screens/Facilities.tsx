import { FACILITIES, facilityUpgradeCost, facilityUpkeep, startFacilityUpgrade } from '../../engine/car';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { PageTitle, Panel, fmtM } from '../components/ui';

export default function Facilities() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  const team = c.teams[c.playerTeamId];
  const up = team.facUpgrade;
  const avg = (f: keyof typeof team.facilities) => c.teamOrder.reduce((a, t) => a + c.teams[t].facilities[f], 0) / c.teamOrder.length;
  return (
    <div className="space-y-4">
      <PageTitle title="Instalações" sub={`Manutenção: ${fmtM(facilityUpkeep(team))} por GP · Uma obra por vez, leva 4 GPs`} />
      {up && <div className="panel p-3 border-[#ffd60a] text-sm">🏗️ Obra em andamento: <b>{FACILITIES.find((f) => f.id === up.fac)!.name}</b> → nível {team.facilities[up.fac] + 1} · faltam {up.remaining} GP(s).</div>}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {FACILITIES.map((f) => {
          const lvl = team.facilities[f.id];
          const cost = facilityUpgradeCost(lvl);
          return (
            <Panel key={f.id} title={f.name} right={<span className="num text-white text-base">Nível {lvl}/5</span>}>
              <div className="flex gap-1 mb-3">{[1, 2, 3, 4, 5].map((i) => <div key={i} className={`h-3 flex-1 rounded ${i <= lvl ? 'bg-accent' : 'bg-panel2'}`} />)}</div>
              <p className="text-sm text-muted min-h-[40px]">{f.desc}</p>
              <p className="text-xs text-muted mt-1">Média do grid: {avg(f.id).toFixed(1)}</p>
              <button className="btn-primary w-full mt-3" disabled={lvl >= 5 || !!up} onClick={() => { const e = mutate((cc) => startFacilityUpgrade(cc, cc.teams[cc.playerTeamId], f.id)); if (e) toast(e, 'err'); else toast(`Obra iniciada: ${f.name}.`, 'ok'); }}>
                {lvl >= 5 ? 'Nível máximo' : `Ampliar por ${fmtM(cost)}`}
              </button>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
