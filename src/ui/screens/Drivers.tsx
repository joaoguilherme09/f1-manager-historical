import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { releaseDriver, standings } from '../../engine/career';
import { ratingsOf, reserveDriver, teamDrivers } from '../../engine/people';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import OfferModal from '../components/OfferModal';
import ReservePanel from '../components/ReservePanel';
import { Meter, PageTitle, Panel, Rating, fmtM, ord } from '../components/ui';

export default function Drivers() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast), setScreen = useGame((s) => s.setScreen);
  const [offer, setOffer] = useState<string | null>(null);
  const ids = teamDrivers(c, c.playerTeamId);
  const st = standings(c);
  const reserve = reserveDriver(c, c.playerTeamId);
  const incoming = Object.values(c.drivers).filter((d) => d.nextTeamId === c.playerTeamId);

  const release = async (d: string) => {
    const s = c.drivers[d];
    const comp = s.salary * 0.5 * (s.contractEnd - c.year + 1);
    if (!(await useGame.getState().askConfirm(`Dispensar ${DRIVERS[d].name}? Indenização: ${fmtM(comp)}.${d === reserve ? '' : ' Você precisará de um substituto antes do próximo GP.'}`))) return;
    mutate((cc) => releaseDriver(cc, d));
    toast(`${DRIVERS[d].name} dispensado.`, 'ok');
  };

  return (
    <div className="space-y-4">
      <PageTitle title="Pilotos" sub="Contratos, avaliações e desempenho" right={<button className="btn-ghost" onClick={() => setScreen('market')}>Mercado de pilotos →</button>} />
      <div className="grid lg:grid-cols-2 gap-4">
        {ids.map((d) => {
          const def = DRIVERS[d];
          const r = ratingsOf(c, d);
          const s = c.drivers[d];
          const pos = st.drivers.findIndex((x) => x.d === d) + 1;
          const row = st.drivers[pos - 1];
          return (
            <Panel key={d} title={`${def.nat} ${def.name}`} right={<Rating v={r.overall} />}>
              <div className="grid grid-cols-3 gap-2 text-center text-xs mb-3">
                <div className="bg-panel2 rounded-lg p-2"><div className="text-muted">Idade</div><b className="num text-base">{c.year - def.born}</b></div>
                <div className="bg-panel2 rounded-lg p-2"><div className="text-muted">Campeonato</div><b className="num text-base">{ord(pos)}</b><div className="text-muted">{row?.pts ?? 0} pts</div></div>
                <div className="bg-panel2 rounded-lg p-2"><div className="text-muted">Contrato</div><b className="num text-base">{s.contractEnd}</b><div className="text-muted">{fmtM(s.salary)}/ano</div></div>
              </div>
              <div className="grid sm:grid-cols-2 gap-x-4 gap-y-2">
                <Meter label="Volta lançada" value={r.pace} />
                <Meter label="Ritmo de corrida / disputa" value={r.racecraft} />
                <Meter label="Consistência" value={r.consistency} />
                <Meter label="Chuva" value={r.wet} />
                <Meter label="Gestão de pneus" value={r.tyre} />
                <Meter label="Moral" value={s.morale} color="#0a84ff" />
              </div>
              <div className="text-xs text-muted mt-3">Carreira: {s.career.starts} GPs · {s.career.wins} vitórias · {s.career.podiums} pódios · {s.career.poles} poles · {s.career.titles} títulos{def.pay ? ` · patrocínio pessoal ${fmtM(def.pay)}/ano` : ''}{def.custom ? ` · potencial ${def.custom.potential}` : ''}</div>
              <div className="flex gap-2 mt-3">
                <button className="btn-ghost btn-sm" onClick={() => setOffer(d)}>Renovar contrato</button>
                <button className="btn-ghost btn-sm text-accent-soft" onClick={() => release(d)}>Dispensar</button>
              </div>
            </Panel>
          );
        })}
        {ids.length < 2 && (
          <Panel title="Vaga aberta"><p className="text-sm text-muted">Você precisa de dois pilotos para disputar o próximo GP.</p><button className="btn-primary mt-3" onClick={() => setScreen('market')}>Contratar no mercado</button></Panel>
        )}
      </div>
      <ReservePanel onRenew={setOffer} onRelease={release} />
      <Panel title={`Pilotos para ${c.year + 1}`}>
        <ul className="text-sm space-y-1">
          {ids.filter((d) => c.drivers[d].contractEnd > c.year).map((d) => <li key={d}>✅ {DRIVERS[d].name} — contrato até {c.drivers[d].contractEnd}</li>)}
          {ids.filter((d) => c.drivers[d].contractEnd <= c.year).map((d) => <li key={d} className="text-[#ff9f0a]">⚠️ {DRIVERS[d].name} — contrato termina em {c.year} (renove ou contrate outro)</li>)}
          {reserve && <li className={c.drivers[reserve].contractEnd > c.year ? '' : 'text-[#ff9f0a]'}>{c.drivers[reserve].contractEnd > c.year ? '✅' : '⚠️'} {DRIVERS[reserve].name} (reserva) — contrato {c.drivers[reserve].contractEnd > c.year ? `até ${c.drivers[reserve].contractEnd}` : `termina em ${c.year}`}</li>}
          {incoming.map((d) => <li key={d.id}>🆕 {DRIVERS[d.id].name} — pré-contrato até {d.nextContractEnd}</li>)}
        </ul>
        <p className="text-xs text-muted mt-2">Vagas não preenchidas são completadas automaticamente na virada da temporada (prioridade para a dupla histórica da equipe).</p>
      </Panel>
      <OfferModal driverId={offer} onClose={() => setOffer(null)} />
    </div>
  );
}
