import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { promoteReserve, promotionSalary } from '../../engine/career';
import { isEligible, ratingsOf, reserveDriver, teamDrivers } from '../../engine/people';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { Meter, Modal, Panel, Rating, fmtM } from './ui';

/** Piloto reserva da equipe do jogador: características, promoção, renovação e dispensa. */
export default function ReservePanel({ onRenew, onRelease }: { onRenew: (d: string) => void; onRelease: (d: string) => void }) {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast), setScreen = useGame((s) => s.setScreen);
  const [picking, setPicking] = useState(false);
  const id = reserveDriver(c, c.playerTeamId);
  if (!id) {
    return (
      <Panel title="Piloto reserva">
        <p className="text-sm text-muted">Sua equipe não tem piloto reserva. No mercado, faça uma proposta a um piloto livre e escolha "Piloto reserva".</p>
        <button className="btn-ghost mt-3" onClick={() => setScreen('market')}>Procurar reserva no mercado</button>
      </Panel>
    );
  }
  const def = DRIVERS[id], s = c.drivers[id], r = ratingsOf(c, id);
  const starters = teamDrivers(c, c.playerTeamId);
  const blocked = c.weekend ? 'Termine o fim de semana de GP para trocar os titulares.' : !isEligible(def, c.year) ? 'Piloto indisponível nesta época.' : null;
  const promote = (starter: string | null) => {
    const res = mutate((cc) => promoteReserve(cc, starter));
    if (res) toast(res.msg, res.ok ? 'ok' : 'err');
    setPicking(false);
  };
  return (
    <Panel title={`Piloto reserva · ${def.nat} ${def.name}`} right={<Rating v={r.overall} />}>
      <div className={`grid grid-cols-2 gap-2 text-center text-xs mb-3 ${def.custom ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
        <div className="bg-panel2 rounded-lg p-2"><div className="text-muted">Idade</div><b className="num text-base">{c.year - def.born}</b></div>
        <div className="bg-panel2 rounded-lg p-2"><div className="text-muted">Overall</div><b className="num text-base">{r.overall.toFixed(1)}</b></div>
        {def.custom && <div className="bg-panel2 rounded-lg p-2"><div className="text-muted">Potencial</div><b className="num text-base">{def.custom.potential}</b></div>}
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
      <div className="text-xs text-muted mt-3">Carreira: {s.career.starts} GPs · {s.career.wins} vitórias · {s.career.podiums} pódios · {s.career.poles} poles · {s.career.titles} títulos{def.pay ? ` · patrocínio pessoal ${fmtM(def.pay)}/ano (só como titular)` : ''}</div>
      <div className="flex flex-wrap gap-2 mt-3">
        <button className="btn-primary btn-sm" disabled={!!blocked} onClick={() => setPicking(true)}>Promover piloto reserva</button>
        <button className="btn-ghost btn-sm" onClick={() => onRenew(id)}>Renovar contrato</button>
        <button className="btn-ghost btn-sm text-accent-soft" onClick={() => onRelease(id)}>Dispensar</button>
      </div>
      {blocked && <p className="text-xs text-[#ff9f0a] mt-2">{blocked}</p>}
      <Modal open={picking} onClose={() => setPicking(false)} title={`Promover ${def.name}`}>
        <p className="text-sm text-muted mb-3">{starters.length < 2 ? 'Há uma vaga aberta: ninguém precisa sair.' : 'Escolha o titular que será o novo piloto reserva.'} Como titular, {def.name} receberá {fmtM(promotionSalary(c, id))}/ano.{starters.length < 2 ? '' : ' Quem virar reserva mantém o salário e o contrato.'}</p>
        {starters.length < 2 ? <button className="btn-primary w-full" onClick={() => promote(null)}>Ocupar a vaga</button> : (
          <div className="space-y-2">
            {starters.map((d) => (
              <button key={d} onClick={() => promote(d)} className="w-full flex items-center gap-3 rounded-lg p-3 text-left border border-line bg-panel2 hover:border-accent">
                <span className="text-2xl">{DRIVERS[d].nat}</span>
                <span className="flex-1 min-w-0"><b className="block truncate">{DRIVERS[d].name}</b><span className="text-xs text-muted">{c.year - DRIVERS[d].born} anos · contrato até {c.drivers[d].contractEnd} · {fmtM(c.drivers[d].salary)}/ano</span></span>
                <Rating v={ratingsOf(c, d).overall} />
              </button>
            ))}
          </div>
        )}
      </Modal>
    </Panel>
  );
}
