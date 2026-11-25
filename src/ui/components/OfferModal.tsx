import { useEffect, useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { LAST_YEAR } from '../../data/seasons';
import { playerSeatsNext, signDriver } from '../../engine/career';
import { buyoutCost, evaluateDriverOffer, isEligible, ratingsOf, teamDrivers } from '../../engine/people';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { Modal, Rating, fmtM } from './ui';

export default function OfferModal({ driverId, onClose }: { driverId: string | null; onClose: () => void }) {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  const [salary, setSalary] = useState(1);
  const [years, setYears] = useState(1);
  const [when, setWhen] = useState<'now' | 'next'>('next');
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!driverId) return;
    setSalary(Math.max(0.3, Math.ceil((evaluateDriverOffer(c, driverId, 0, 1).needed ?? 1) * 10) / 10));
    setYears(1);
    setMsg(null);
    const own = c.drivers[driverId].teamId === c.playerTeamId;
    setWhen(!own && teamDrivers(c, c.playerTeamId).length < 2 && isEligible(DRIVERS[driverId], c.year) ? 'now' : 'next');
  }, [driverId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!driverId) return null;
  const d = DRIVERS[driverId];
  const st = c.drivers[driverId];
  const r = ratingsOf(c, driverId);
  const own = st.teamId === c.playerTeamId;
  const buy = st.teamId && !own && (when === 'now' || st.contractEnd > c.year) ? buyoutCost(c, driverId) : 0;
  const canNow = !own && teamDrivers(c, c.playerTeamId).length < 2 && isEligible(d, c.year);
  const canNext = c.year < LAST_YEAR && (own || playerSeatsNext(c) < 2);
  const submit = () => {
    const res = mutate((cc) => signDriver(cc, driverId, salary, years, when));
    if (!res) return;
    setMsg(res.msg);
    if (res.ok) { toast(res.msg, 'ok'); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={own ? `Renovar: ${d.name}` : `Proposta: ${d.name}`}>
      <div className="flex items-center gap-3 mb-3">
        <div className="text-3xl">{d.nat}</div>
        <div className="flex-1"><div className="font-bold">{d.name}</div><div className="text-xs text-muted">{c.year - d.born} anos · {st.teamId ? c.teams[st.teamId]?.name : 'Sem equipe'} · contrato até {st.teamId ? st.contractEnd : '—'}</div></div>
        <Rating v={r.overall} />
      </div>
      {d.pay && <p className="text-xs text-[#30d158] mb-2">Traz patrocínio pessoal de ~{fmtM(d.pay)}/ano.</p>}
      {!own && (
        <div className="grid grid-cols-2 gap-2 mb-3">
          <button disabled={!canNow} onClick={() => setWhen('now')} className={`rounded-lg p-2 border text-left ${when === 'now' ? 'border-accent bg-accent/10' : 'border-line bg-panel2'} disabled:opacity-40`}><div className="font-bold text-sm">Imediato</div><div className="text-[11px] text-muted">Corre já no próximo GP (precisa de vaga aberta)</div></button>
          <button disabled={!canNext} onClick={() => setWhen('next')} className={`rounded-lg p-2 border text-left ${when === 'next' ? 'border-accent bg-accent/10' : 'border-line bg-panel2'} disabled:opacity-40`}><div className="font-bold text-sm">Pré-contrato {c.year + 1}</div><div className="text-[11px] text-muted">Chega na próxima temporada</div></button>
        </div>
      )}
      <label className="block text-sm">Salário anual (US$ mi): <b className="num">{salary.toFixed(1)}</b>
        <input type="range" min={0.3} max={50} step={0.1} value={salary} onChange={(e) => setSalary(Number(e.target.value))} className="w-full accent-[#e10600] h-8" />
      </label>
      <div className="text-xs text-muted -mt-1 mb-3">Pretensão estimada do piloto: {fmtM(evaluateDriverOffer(c, driverId, 0, years).needed ?? 0)}/ano (já considera a atratividade da sua equipe).</div>
      <div className="text-sm mb-1">Duração</div>
      <div className="grid grid-cols-3 gap-2 mb-3">
        {[1, 2, 3].map((y) => <button key={y} onClick={() => setYears(y)} className={`btn btn-sm ${years === y ? 'bg-accent' : 'bg-panel2 border border-line'}`}>{y} ano{y > 1 ? 's' : ''}</button>)}
      </div>
      {buy > 0 && <p className="text-sm text-[#ff9f0a] mb-2">Multa rescisória a pagar: {fmtM(buy)}</p>}
      {msg && <p className="text-sm text-accent-soft mb-2">{msg}</p>}
      <button className="btn-primary w-full" disabled={(!own && when === 'now' && !canNow) || (when === 'next' && !canNext)} onClick={submit}>{own ? 'Propor renovação' : 'Enviar proposta'}</button>
    </Modal>
  );
}
