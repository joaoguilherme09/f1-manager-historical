import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { orderDefend, orderSwap, ordersAvailable, playerCars, setHold, setPitPriority } from '../../engine/teamOrders';
import type { RaceState } from '../../engine/types';
import { useGame } from '../../store/game';

const code = (d: string) => DRIVERS[d]?.code ?? d;

/** Painel compacto de ordens de equipe exibido durante a corrida ao vivo. */
export default function TeamOrdersPanel({ race }: { race: RaceState }) {
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  const [open, setOpen] = useState(true);
  const mine = playerCars(race);
  if (race.finished || mine.length !== 2) return null;
  const available = ordersAvailable(race);
  const [ahead, behind] = mine;
  const o = race.orders;
  const act = (fn: (r: RaceState) => string | null) => {
    const err = mutate((cc) => (cc.weekend?.race ? fn(cc.weekend.race) : null), { save: false });
    if (err) toast(err, 'err');
  };
  const btn = (on: boolean) => `btn btn-sm ${on ? 'bg-accent' : 'bg-panel2 border border-line text-muted'}`;
  const active = [o?.fight === 'hold' && 'manter posições', o?.swap && 'troca', o?.pitPriority && (o.byContract ? 'prioridade de box (contrato)' : 'prioridade de box'), o?.defend && 'proteção'].filter(Boolean);

  return (
    <div className="panel p-3">
      <button className="w-full flex items-center gap-2 text-left" onClick={() => setOpen(!open)}>
        <span className="text-lg">📻</span>
        <span className="font-bold flex-1">Ordens de equipe</span>
        <span className="text-xs text-muted truncate">{active.length ? `Ativas: ${active.join(', ')}` : 'Nenhuma ordem ativa'}</span>
        <span className="text-muted text-xs">{open ? '▲' : '▼'}</span>
      </button>
      {open && (!available ? <p className="text-xs text-muted mt-2">Ordens exigem os dois carros na pista.</p> : (
        <div className="grid sm:grid-cols-2 gap-3 mt-3 text-xs">
          <div>
            <div className="text-muted mb-1">Disputa entre os companheiros</div>
            <div className="grid grid-cols-2 gap-1">
              <button className={btn(o?.fight !== 'hold')} onClick={() => act((r) => setHold(r, false))}>Liberada</button>
              <button className={btn(o?.fight === 'hold')} onClick={() => act((r) => setHold(r, true))}>Manter posições</button>
            </div>
            {o?.rebel && <div className="text-[#ff9f0a] mt-1">{code(o.rebel)} desobedeceu e está disputando livremente.</div>}
          </div>
          <div>
            <div className="text-muted mb-1">Inverter posições</div>
            {o?.swap
              ? <button className={`${btn(true)} w-full`} onClick={() => act((r) => orderSwap(r, null))}>{code(o.swap.yield)} cedendo · {o.swap.lapsLeft}V — cancelar</button>
              : <button className={`${btn(false)} w-full`} onClick={() => act((r) => orderSwap(r, ahead.d))}>{code(ahead.d)} deixa {code(behind.d)} passar</button>}
          </div>
          <div>
            <div className="text-muted mb-1">Prioridade nos boxes</div>
            <div className="grid grid-cols-3 gap-1">
              <button className={btn(!o?.pitPriority)} onClick={() => act((r) => setPitPriority(r, null))}>Nenhuma</button>
              {mine.map((c) => <button key={c.d} className={btn(o?.pitPriority === c.d)} onClick={() => act((r) => setPitPriority(r, c.d))}>{code(c.d)}</button>)}
            </div>
          </div>
          <div>
            <div className="text-muted mb-1">Proteger a posição</div>
            {o?.defend
              ? <button className={`${btn(true)} w-full`} onClick={() => act((r) => orderDefend(r, null))}>{code(o.defend.helper)} segurando · {o.defend.lapsLeft}V — cancelar</button>
              : <button className={`${btn(false)} w-full`} onClick={() => act((r) => orderDefend(r, behind.d))}>{code(behind.d)} segura os rivais de {code(ahead.d)}</button>}
          </div>
        </div>
      ))}
    </div>
  );
}
