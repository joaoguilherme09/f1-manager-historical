import { useEffect, useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { LAST_YEAR } from '../../data/seasons';
import { playerSeatsNext, signDriver, signReserve } from '../../engine/career';
import { GOAL_KINDS, GOAL_SHORT, evaluateContract, goalLabel, pitLabel, rivalBidFor, seatLabel, suggestGoal } from '../../engine/contracts';
import { contractTeam, isEligible, ratingsOf, reserveDriver, teamDrivers } from '../../engine/people';
import { getTalk, hasAgreedFee, marketValue, offerTransfer } from '../../engine/transfer';
import type { ContractTerms, GoalKind, PitTerm } from '../../engine/types';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { Modal, Rating, TeamDot, fmtM, ord } from './ui';

export default function OfferModal({ driverId, onClose }: { driverId: string | null; onClose: () => void }) {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  const [salary, setSalary] = useState(1);
  const [years, setYears] = useState(1);
  const [when, setWhen] = useState<'now' | 'next'>('next');
  const [asReserve, setAsReserve] = useState(false);
  const [fee, setFee] = useState(1);
  const [msg, setMsg] = useState<string | null>(null);
  const [seat, setSeat] = useState<1 | 2 | null>(null);
  const [pit, setPit] = useState<PitTerm>('free');
  const [goalKind, setGoalKind] = useState<GoalKind | 'none'>('none');
  const blank: ContractTerms = { seat: null, pit: 'free', goal: null };
  useEffect(() => {
    if (!driverId) return;
    setSalary(Math.max(0.3, Math.ceil(evaluateContract(c, driverId, { salary: 0, years: 1, terms: blank, when: 'next' }).needed * 10) / 10));
    setYears(1);
    setMsg(null);
    setAsReserve(false);
    setSeat(null); setPit('free'); setGoalKind('none');
    const own = contractTeam(c.drivers[driverId]) === c.playerTeamId;
    setWhen(!own && teamDrivers(c, c.playerTeamId).length < 2 && isEligible(DRIVERS[driverId], c.year) ? 'now' : 'next');
  }, [driverId]); // eslint-disable-line react-hooks/exhaustive-deps
  const talk = driverId ? getTalk(c, driverId, when) : null;
  const mv = driverId ? marketValue(c, driverId, when) : null;
  // valor inicial sugerido da oferta: um pouco abaixo do valor de mercado
  useEffect(() => { if (mv && !mv.free) setFee(Math.max(0.5, Math.round(mv.value * 0.8 * 10) / 10)); }, [driverId, when]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!driverId || !mv) return null;
  const d = DRIVERS[driverId];
  const st = c.drivers[driverId];
  const r = ratingsOf(c, driverId);
  const owner = contractTeam(st);
  const ownReserve = st.reserveOf === c.playerTeamId;
  const own = owner === c.playerTeamId;
  const seller = owner && !own ? c.teams[owner] : null;
  const needsFee = !!seller && !mv.free;
  const agreed = needsFee ? hasAgreedFee(c, driverId, when) : 0;
  const balance = c.teams[c.playerTeamId].balance;
  const canNow = !own && teamDrivers(c, c.playerTeamId).length < 2 && isEligible(d, c.year);
  const canNext = c.year < LAST_YEAR && (own || playerSeatsNext(c) < 2);
  const canReserve = !owner && !reserveDriver(c, c.playerTeamId) && isEligible(d, c.year);
  const reserveRole = asReserve || ownReserve;
  const terms: ContractTerms = reserveRole ? blank : { seat, pit, goal: goalKind === 'none' ? null : suggestGoal(c, c.playerTeamId, goalKind) };
  const ev = evaluateContract(c, driverId, { salary, years, terms, when, asReserve: reserveRole });
  const needed = ev.needed;
  const bid = rivalBidFor(c, driverId);
  const pickRole = (reserve: boolean, w: 'now' | 'next') => {
    setAsReserve(reserve); setWhen(w); setMsg(null);
    if (reserve !== asReserve) setSalary(Math.max(0.3, evaluateContract(c, driverId, { salary: 0, years, terms: reserve ? blank : terms, when: w, asReserve: reserve }).needed));
  };
  const useCounter = () => {
    if (!ev.counter) return;
    setSalary(ev.counter.salary); setYears(ev.counter.years);
    setSeat(ev.counter.terms.seat); setPit(ev.counter.terms.pit); setGoalKind(ev.counter.terms.goal?.kind ?? 'none');
    setMsg(null);
  };
  const chanceColor = ev.chance >= 0.7 ? '#30d158' : ev.chance >= 0.35 ? '#ffd60a' : '#ff453a';
  const feeMax = Math.max(5, Math.ceil((talk?.ask ?? mv.value) * 1.5));

  const sendFee = (v: number) => {
    const res = mutate((cc) => offerTransfer(cc, driverId, v, when));
    if (!res) return;
    setMsg(null);
    if (!res.ok) toast(res.msg, 'err');
    else if (res.agreed) toast(res.msg, 'ok');
  };
  const submit = () => {
    const res = mutate((cc) => (asReserve ? signReserve(cc, driverId, salary, years) : signDriver(cc, driverId, salary, years, when, terms)));
    if (!res) return;
    setMsg(res.msg);
    if (res.ok) { toast(res.msg, 'ok'); onClose(); }
  };

  return (
    <Modal open onClose={onClose} wide={!!seller} title={own ? `Renovar: ${d.name}` : seller ? `Negociar: ${d.name}` : `Proposta: ${d.name}`}>
      <div className="flex items-center gap-3 mb-3">
        <div className="text-3xl">{d.nat}</div>
        <div className="flex-1 min-w-0">
          <div className="font-bold">{d.name}</div>
          <div className="text-xs text-muted">{c.year - d.born} anos · {owner ? `${c.teams[owner]?.name}${st.reserveOf ? ' (reserva)' : ''}` : 'Sem equipe'} · contrato até {owner ? st.contractEnd : '—'}{owner ? ` · salário ${fmtM(st.salary)}/ano` : ''}</div>
        </div>
        <Rating v={r.overall} />
      </div>
      {d.pay && <p className="text-xs text-[#30d158] mb-2">Traz patrocínio pessoal de ~{fmtM(d.pay)}/ano.</p>}
      {owner && st.terms && (st.terms.seat || st.terms.pit !== 'free' || st.terms.goal) && (
        <p className="text-xs text-muted mb-2">Contrato atual: {seatLabel(st.terms.seat)} · {pitLabel(st.terms.pit)}{st.terms.goal ? ` · meta: ${goalLabel(st.terms.goal)}` : ''}</p>
      )}
      {bid && c.teams[bid.teamId] && (
        <p className="text-xs text-[#ff9f0a] mb-2 rounded-md border border-[#ff9f0a]/40 bg-[#ff9f0a]/10 p-2">
          A {c.teams[bid.teamId].name} ofereceu {fmtM(bid.salary)}/ano por {bid.years} ano{bid.years > 1 ? 's' : ''}{bid.terms.seat ? `, ${seatLabel(bid.terms.seat).toLowerCase()}` : ''}{bid.terms.goal ? `, meta: ${goalLabel(bid.terms.goal).toLowerCase()}` : ''}. Para mantê-lo, cubra a proposta.
        </p>
      )}
      {!own && (
        <div className={`grid gap-2 mb-3 ${owner ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
          <button disabled={!canNow} onClick={() => pickRole(false, 'now')} className={`rounded-lg p-2 border text-left ${when === 'now' && !asReserve ? 'border-accent bg-accent/10' : 'border-line bg-panel2'} disabled:opacity-40`}><div className="font-bold text-sm">Imediato</div><div className="text-[11px] text-muted">Corre já no próximo GP (precisa de vaga aberta)</div></button>
          <button disabled={!canNext} onClick={() => pickRole(false, 'next')} className={`rounded-lg p-2 border text-left ${when === 'next' && !asReserve ? 'border-accent bg-accent/10' : 'border-line bg-panel2'} disabled:opacity-40`}><div className="font-bold text-sm">Pré-contrato {c.year + 1}</div><div className="text-[11px] text-muted">Chega na próxima temporada</div></button>
          {!owner && <button disabled={!canReserve} onClick={() => pickRole(true, 'now')} className={`rounded-lg p-2 border text-left ${asReserve ? 'border-accent bg-accent/10' : 'border-line bg-panel2'} disabled:opacity-40`}><div className="font-bold text-sm">Piloto reserva</div><div className="text-[11px] text-muted">Salário menor; precisa do posto de reserva vago</div></button>}
        </div>
      )}

      {seller && (
        <div className="rounded-lg border border-line bg-panel2 p-3 mb-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="font-bold text-sm flex items-center gap-1.5"><span className="text-muted">1.</span> Transferência com a <TeamDot color={seller.color} color2={seller.color2} />{seller.name}</div>
            {needsFee && talk && !talk.closed && agreed == null && (
              <div className="text-[11px] text-muted flex items-center gap-1" title="Rodadas de negociação antes de a equipe encerrar a conversa">
                Paciência {Array.from({ length: Math.max(talk.patience, 0) }, (_, i) => <span key={i} className="inline-block w-2 h-2 rounded-full bg-[#ffd60a]" />)}
              </div>
            )}
          </div>
          {!needsFee ? (
            <p className="text-sm text-[#30d158]">O contrato com a {seller.short} termina em {st.contractEnd}: no pré-contrato para {c.year + 1} não há taxa de transferência.</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-muted font-semibold">Valor de mercado</div>
                <div className="text-2xl font-bold num">{fmtM(mv.value)}</div>
                <div className="text-xs text-muted mb-2">
                  {c.year}: {mv.racesDone ? `${mv.pts} pts · ${ord(mv.pos)} no campeonato` : 'temporada não iniciada'}
                  {mv.prev ? ` · ${c.year - 1}: ${mv.prev.pts} pts (${ord(mv.prev.pos)})` : ''}
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {mv.parts.map((p) => (
                      <tr key={p.label} className="border-t border-line/50">
                        <td className="py-1">{p.label}{p.hint && <span className="text-muted"> · {p.hint}</span>}</td>
                        <td className="py-1 text-right num">{p.v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="min-w-0">
                {agreed != null ? (
                  <div className="rounded-md bg-[#30d158]/10 border border-[#30d158]/40 p-2 text-sm">
                    <div className="font-bold text-[#30d158]">Acordo fechado: {fmtM(agreed)}</div>
                    <div className="text-xs text-muted">Válido até o próximo GP. Pago à {seller.short} quando o piloto assinar.</div>
                  </div>
                ) : talk?.closed ? (
                  <p className="text-sm text-[#ff453a]">A {seller.short} encerrou as conversas sobre {d.name} até o fim de {c.year}.</p>
                ) : talk && (
                  <>
                    <div className="text-sm mb-1">Pedida da {seller.short}: <b className="num">{fmtM(talk.ask)}</b></div>
                    <label className="block text-sm">Sua oferta: <b className="num">{fmtM(fee)}</b>
                      <input type="range" min={0.5} max={feeMax} step={0.1} value={Math.min(fee, feeMax)} onChange={(e) => setFee(Number(e.target.value))} className="w-full accent-[#e10600] h-8" />
                    </label>
                    {fee > balance && <p className="text-xs text-[#ff9f0a] mb-1">Acima do seu saldo ({fmtM(balance)}).</p>}
                    <div className="grid grid-cols-2 gap-2">
                      <button className="btn-ghost btn-sm" disabled={fee > balance} onClick={() => sendFee(fee)}>Oferecer</button>
                      <button className="btn-primary btn-sm" disabled={talk.ask > balance} onClick={() => sendFee(talk.ask)}>Aceitar pedida</button>
                    </div>
                  </>
                )}
                {!!talk?.log.length && (
                  <div className="mt-2 max-h-32 overflow-y-auto space-y-1">
                    {talk.log.map((l, i) => (
                      <div key={i} className={`text-xs rounded px-2 py-1 ${l.by === 'you' ? 'bg-accent/10 ml-6' : 'bg-panel mr-6'}`}>
                        <span className="text-muted">{l.by === 'you' ? 'Você' : seller.short}:</span> {l.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <div className={needsFee && agreed == null ? 'opacity-50 pointer-events-none' : ''}>
        {seller && <div className="font-bold text-sm mb-2"><span className="text-muted">2.</span> Contrato com o piloto</div>}
        <label className="block text-sm">Salário anual (US$ mi): <b className="num">{salary.toFixed(1)}</b>
          <input type="range" min={0.3} max={Math.max(50, Math.ceil(needed * 1.3))} step={0.1} value={salary} onChange={(e) => setSalary(Number(e.target.value))} className="w-full accent-[#e10600] h-8" />
        </label>
        <div className="text-xs text-muted -mt-1 mb-3">Pretensão estimada do piloto: {fmtM(needed)}/ano (considera a atratividade da sua equipe e as condições abaixo).</div>
        <div className="text-sm mb-1">Duração</div>
        <div className="grid grid-cols-3 gap-2 mb-3">
          {[1, 2, 3].map((y) => <button key={y} onClick={() => setYears(y)} className={`btn btn-sm ${years === y ? 'bg-accent' : 'bg-panel2 border border-line'}`}>{y} ano{y > 1 ? 's' : ''}</button>)}
        </div>
        {!reserveRole && (
          <div className="grid sm:grid-cols-3 gap-2 mb-3 text-sm">
            <label className="block">Assento
              <select className="input w-full mt-1" value={seat ?? 0} onChange={(e) => { const v = Number(e.target.value); setSeat(v === 1 ? 1 : v === 2 ? 2 : null); }}>
                <option value={0}>{seatLabel(null)}</option><option value={1}>{seatLabel(1)}</option><option value={2}>{seatLabel(2)}</option>
              </select>
            </label>
            <label className="block">Prioridade nos boxes
              <select className="input w-full mt-1" value={pit} onChange={(e) => setPit(e.target.value as PitTerm)}>
                {(['free', 'p1', 'p2'] as PitTerm[]).map((p) => <option key={p} value={p}>{pitLabel(p)}</option>)}
              </select>
            </label>
            <label className="block">Meta de desempenho
              <select className="input w-full mt-1" value={goalKind} onChange={(e) => setGoalKind(e.target.value as GoalKind | 'none')}>
                <option value="none">Sem meta</option>
                {GOAL_KINDS.map((k) => <option key={k} value={k}>{goalLabel(suggestGoal(c, c.playerTeamId, k))}</option>)}
              </select>
            </label>
            {terms.goal && <div className="sm:col-span-3 text-xs text-muted">Bônus se a meta for cumprida: {fmtM(terms.goal.bonus)} (pago no fim da temporada).</div>}
          </div>
        )}
        <div className="rounded-lg border border-line bg-panel2 p-2 mb-3 text-xs space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-muted">Avaliação de aceitação</span>
            <div className="flex-1 h-2 rounded bg-panel overflow-hidden"><div className="h-full" style={{ width: `${Math.round(ev.chance * 100)}%`, background: chanceColor }} /></div>
            <b className="num" style={{ color: chanceColor }}>{Math.round(ev.chance * 100)}%</b>
          </div>
          {ev.blocked && <div className="text-[#ff453a]">⛔ {ev.blocked}.</div>}
          {!reserveRole && (ev.demands.seat1 || ev.demands.pit || ev.demands.goal) && (
            <div className="text-muted">Exigências: {[ev.demands.seat1 && 'assento 1', ev.demands.pit && 'prioridade nos boxes', ev.demands.goal && `meta com bônus (${GOAL_SHORT[ev.demands.goal]})`].filter(Boolean).join(' · ')}</div>
          )}
          {ev.pending.map((p) => <div key={p} className="text-[#ff9f0a]">⚠ Pendente: {p}</div>)}
          {ev.notes.map((n) => <div key={n} className="text-muted">• {n}</div>)}
        </div>
        {!!agreed && <p className="text-sm text-[#ff9f0a] mb-2">Custo total da contratação: {fmtM(agreed)} de transferência + {fmtM(salary)}/ano de salário.</p>}
        {msg && <p className="text-sm text-accent-soft mb-2">{msg}</p>}
        {msg && ev.counter && !ev.ok && <button className="btn-ghost btn-sm w-full mb-2" onClick={useCounter}>Usar a contraproposta do piloto</button>}
        <button className="btn-primary w-full" disabled={asReserve ? !canReserve : (!own && when === 'now' && !canNow) || (when === 'next' && !canNext) || (needsFee && agreed == null)} onClick={submit}>
          {own ? 'Propor renovação' : needsFee && agreed == null ? 'Feche a transferência primeiro' : 'Enviar proposta ao piloto'}
        </button>
      </div>
    </Modal>
  );
}
