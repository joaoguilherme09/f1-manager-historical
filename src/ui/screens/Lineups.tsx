import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { lineupLock, lineupPool, replaceSeat, swapStarters, validateLineups } from '../../engine/lineups';
import { isEligible, ratingsOf, reserveDriver, teamDrivers } from '../../engine/people';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { PageTitle, Panel, Rating, TeamDot } from '../components/ui';

// Personalização de equipes: toque num piloto e depois em outro para trocá-los de lugar.
export default function Lineups() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast), setScreen = useGame((s) => s.setScreen);
  const [sel, setSel] = useState<string | null>(null);
  const [allEras, setAllEras] = useState(false);
  const [q, setQ] = useState('');
  const lock = lineupLock(c);
  const pool = lineupPool(c, allEras).filter((d) => !q || DRIVERS[d].name.toLowerCase().includes(q.toLowerCase()));
  const errs = validateLineups(c);
  const isStarter = (d: string) => !!c.drivers[d]?.teamId;

  const pick = (d: string) => {
    if (lock) { toast(lock, 'err'); return; }
    if (!sel || sel === d) { setSel(sel === d ? null : d); return; }
    if (!isStarter(sel) && !isStarter(d)) { setSel(d); return; }
    const r = mutate((cc) => (isStarter(sel) ? (isStarter(d) ? swapStarters(cc, sel, d) : replaceSeat(cc, cc.drivers[sel].teamId!, sel, d)) : replaceSeat(cc, cc.drivers[d].teamId!, d, sel)));
    if (r) toast(r.msg, r.ok ? 'ok' : 'err');
    setSel(null);
  };

  const card = (d: string) => {
    const def = DRIVERS[d];
    const out = !isEligible(def, c.year);
    return (
      <button key={d} onClick={() => pick(d)} disabled={!!lock}
        className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left border transition ${sel === d ? 'border-accent bg-accent/15 ring-1 ring-accent' : 'border-line bg-panel2 hover:border-muted'} disabled:opacity-70`}>
        <span className="text-base">{def.nat}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-sm truncate">{def.name}</span>
          <span className="block text-[11px] text-muted">{c.year - def.born} anos{c.drivers[d]?.reserveOf ? ` · reserva ${c.teams[c.drivers[d].reserveOf!]?.short ?? ''}` : ''}{out ? ' · fora da época' : ''}{def.custom ? ' · criado' : ''}</span>
        </span>
        <Rating v={ratingsOf(c, d).overall} />
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <PageTitle title="Personalizar equipes" sub="Defina livremente as duplas de pilotos desta carreira alternativa" />
      {lock ? (
        <div className="panel border-[#ff9f0a] p-3 flex flex-wrap items-center gap-3">
          <span className="text-xl">🔒</span>
          <div className="flex-1 min-w-[220px] text-sm">{lock}</div>
          {c.save?.kind !== 'alt' && <button className="btn-primary btn-sm" onClick={() => setScreen('settings')}>Criar carreira alternativa</button>}
        </div>
      ) : (
        <div className="panel p-3 text-sm flex flex-wrap items-center gap-3">
          <span className="text-xl">🔀</span>
          <span className="flex-1 min-w-[220px]">{sel ? <>Selecionado: <b>{DRIVERS[sel].name}</b>. Toque em outro piloto para trocá-los de lugar.</> : 'Toque num piloto e depois em outro (de qualquer equipe ou do banco) para trocá-los.'}</span>
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs">
            <input type="checkbox" className="w-4 h-4 accent-[#e10600]" checked={!!c.save?.keepLineups} onChange={(e) => mutate((cc) => { cc.save = { kind: 'alt', ...cc.save, keepLineups: e.target.checked }; })} />
            Manter estas duplas nas próximas temporadas
          </label>
        </div>
      )}
      {errs.length > 0 && <div className="panel border-accent p-3 text-sm text-accent-soft">{errs.map((e) => <div key={e}>⚠️ {e}</div>)}</div>}
      <div className="grid xl:grid-cols-[1fr_360px] gap-4 items-start">
        <div className="grid sm:grid-cols-2 2xl:grid-cols-3 gap-3">
          {c.teamOrder.map((t) => {
            const team = c.teams[t];
            const reserve = reserveDriver(c, t);
            return (
              <div key={t} className={`panel p-3 ${t === c.playerTeamId ? 'border-accent' : ''}`}>
                <div className="flex items-center gap-2 mb-2">
                  <TeamDot color={team.color} color2={team.color2} size={14} />
                  <span className="font-bold truncate flex-1">{team.name}</span>
                  {t === c.playerTeamId && <span className="chip bg-accent/20 text-accent-soft">Sua equipe</span>}
                </div>
                <div className="space-y-1.5">{teamDrivers(c, t).map(card)}</div>
                {reserve && <div className="text-[11px] text-muted mt-1.5">Reserva: {DRIVERS[reserve].name}</div>}
              </div>
            );
          })}
        </div>
        <Panel title={`Banco de pilotos (${pool.length})`}>
          <input className="input mb-2" placeholder="Buscar piloto…" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="flex items-center gap-2 text-xs mb-2 cursor-pointer">
            <input type="checkbox" className="w-4 h-4 accent-[#e10600]" checked={allEras} onChange={(e) => setAllEras(e.target.checked)} />
            Incluir pilotos de outras épocas (saem do grid na virada de temporada)
          </label>
          <div className="space-y-1.5 max-h-[70vh] overflow-y-auto pr-1">{pool.map(card)}</div>
        </Panel>
      </div>
    </div>
  );
}
