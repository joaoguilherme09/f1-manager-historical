import { useMemo, useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { driverAsk, isEligible, ratingsOf } from '../../engine/people';
import { useCareer } from '../App';
import OfferModal from '../components/OfferModal';
import { PageTitle, Panel, Rating, Tabs, TeamDot, fmtM } from '../components/ui';

type Filter = 'free' | 'expiring' | 'all';

export default function Market() {
  const c = useCareer();
  const [filter, setFilter] = useState<Filter>('free');
  const [offer, setOffer] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const list = useMemo(() => Object.values(DRIVERS)
    .filter((d) => isEligible(d, c.year) || isEligible(d, c.year + 1))
    .filter((d) => c.drivers[d.id]?.teamId !== c.playerTeamId)
    .filter((d) => {
      const st = c.drivers[d.id];
      if (filter === 'free') return !st.teamId;
      if (filter === 'expiring') return st.teamId && st.contractEnd <= c.year;
      return true;
    })
    .filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase()))
    .map((d) => ({ d, r: ratingsOf(c, d.id), st: c.drivers[d.id] }))
    .sort((a, b) => b.r.overall - a.r.overall), [c, filter, q]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <PageTitle title="Mercado de pilotos" sub="Somente pilotos ativos nesta época da Fórmula 1 aparecem. Funcionários ficam em Equipe técnica." />
      <div className="flex flex-wrap gap-2 items-center">
        <Tabs value={filter} onChange={setFilter} tabs={[{ id: 'free', label: 'Livres' }, { id: 'expiring', label: `Contrato termina em ${c.year}` }, { id: 'all', label: 'Todos' }]} />
        <input className="input max-w-xs" placeholder="Buscar piloto…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Panel pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Piloto</th><th className="text-center">Idade</th><th>Equipe</th><th className="text-center">Geral</th><th className="text-center hidden md:table-cell">Volta</th><th className="text-center hidden md:table-cell">Corrida</th><th className="text-center hidden md:table-cell">Chuva</th><th className="text-right">Pretensão</th><th></th></tr></thead>
            <tbody>
              {list.map(({ d, r, st }) => (
                <tr key={d.id}>
                  <td><span className="font-semibold">{d.nat} {d.name}</span>{d.pay ? <span className="chip bg-[#30d158]/15 text-[#30d158] ml-1">$</span> : null}</td>
                  <td className="num text-center">{c.year - d.born}</td>
                  <td>{!isEligible(d, c.year) ? <span className="text-[#ffd60a] text-xs">Disponível em {c.year + 1}</span> : st.teamId ? <span className="inline-flex items-center gap-1.5"><TeamDot color={c.teams[st.teamId].color} />{c.teams[st.teamId].short} <span className="text-muted text-xs">até {st.contractEnd}</span></span> : <span className="text-muted">Livre</span>}</td>
                  <td className="text-center"><Rating v={r.overall} /></td>
                  <td className="text-center hidden md:table-cell"><Rating v={r.pace} /></td>
                  <td className="text-center hidden md:table-cell"><Rating v={r.racecraft} /></td>
                  <td className="text-center hidden md:table-cell"><Rating v={r.wet} /></td>
                  <td className="num text-right">{fmtM(driverAsk(c, d.id))}</td>
                  <td><button className="btn-primary btn-sm" onClick={() => setOffer(d.id)}>Proposta</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <p className="text-muted text-sm p-4">Nenhum piloto neste filtro.</p>}
        </div>
      </Panel>
      <OfferModal driverId={offer} onClose={() => setOffer(null)} />
    </div>
  );
}
