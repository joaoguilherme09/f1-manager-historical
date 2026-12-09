import { useMemo, useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { describeOffer } from '../../engine/aiMarket';
import { standings } from '../../engine/career';
import { contractTeam, driverAsk, isEligible, ratingsOf } from '../../engine/people';
import { marketValue } from '../../engine/transfer';
import { useCareer } from '../App';
import OfferModal from '../components/OfferModal';
import { PageTitle, Panel, Rating, Tabs, TeamDot, fmtM } from '../components/ui';

type Filter = 'free' | 'contracted' | 'expiring' | 'all';
type Sort = 'overall' | 'value' | 'pts';

const OUTCOME: Record<string, string> = {
  aceita: 'bg-[#30d158]/15 text-[#30d158]', recusada: 'bg-[#ff453a]/15 text-[#ff453a]', contraproposta: 'bg-[#ffd60a]/15 text-[#ffd60a]',
  'renovação': 'bg-accent/15 text-accent-soft', proposta: 'bg-panel2 text-muted',
};

export default function Market() {
  const c = useCareer();
  const bids = (c.rivalBids ?? []).filter((b) => b.year === c.year && c.teams[b.teamId] && c.drivers[b.driverId]?.teamId === c.playerTeamId);
  const feed = (c.marketFeed ?? []).filter((e) => e.year === c.year).slice(0, 25);
  const [filter, setFilter] = useState<Filter>('free');
  const [offer, setOffer] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('overall');
  const pts = useMemo(() => new Map(!c.results.length ? [] : standings(c).drivers.map((x, i) => [x.d, { pts: x.pts, pos: i + 1 }])), [c]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => Object.values(DRIVERS)
    .filter((d) => isEligible(d, c.year) || isEligible(d, c.year + 1))
    .filter((d) => contractTeam(c.drivers[d.id]) !== c.playerTeamId)
    .filter((d) => {
      const st = c.drivers[d.id];
      const owner = contractTeam(st);
      if (filter === 'free') return !owner;
      if (filter === 'contracted') return !!owner;
      if (filter === 'expiring') return owner && st.contractEnd <= c.year;
      return true;
    })
    .filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase()))
    .map((d) => {
      const st = c.drivers[d.id];
      // valor de mercado só existe para quem tem contrato; usa a transferência imediata como referência
      const owner = contractTeam(st);
      const mv = owner ? marketValue(c, d.id, 'now').value : 0;
      return { d, r: ratingsOf(c, d.id), st, owner, mv, p: pts.get(d.id) };
    })
    .sort((a, b) => sort === 'value' ? b.mv - a.mv : sort === 'pts' ? (b.p?.pts ?? -1) - (a.p?.pts ?? -1) : b.r.overall - a.r.overall), [c, filter, q, sort, pts]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <PageTitle title="Mercado de pilotos" sub="Somente pilotos ativos nesta época aparecem. Pilotos com contrato em outras equipes exigem taxa de transferência negociada com a equipe dona do contrato — o valor de mercado considera talento, pontuação, idade e contrato restante." />
      <div className="flex flex-wrap gap-2 items-center">
        <Tabs value={filter} onChange={setFilter} tabs={[{ id: 'free', label: 'Livres' }, { id: 'contracted', label: 'Em outras equipes' }, { id: 'expiring', label: `Contrato termina em ${c.year}` }, { id: 'all', label: 'Todos' }]} />
        <select className="input max-w-[11rem]" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="overall">Ordenar: geral</option><option value="value">Ordenar: valor de mercado</option><option value="pts">Ordenar: pontos</option>
        </select>
        <input className="input max-w-xs" placeholder="Buscar piloto…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Panel pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Piloto</th><th className="text-center">Idade</th><th>Equipe</th><th className="text-center">Geral</th><th className="text-center hidden md:table-cell">Volta</th><th className="text-center hidden md:table-cell">Corrida</th><th className="text-center hidden md:table-cell">Chuva</th><th className="text-center">Pts {c.year}</th><th className="text-right">Valor de mercado</th><th className="text-right">Pretensão</th><th></th></tr></thead>
            <tbody>
              {list.map(({ d, r, st, owner, mv, p }) => (
                <tr key={d.id}>
                  <td><span className="font-semibold">{d.nat} {d.name}</span>{d.pay ? <span className="chip bg-[#30d158]/15 text-[#30d158] ml-1">$</span> : null}</td>
                  <td className="num text-center">{c.year - d.born}</td>
                  <td>{!isEligible(d, c.year) ? <span className="text-[#ffd60a] text-xs">Disponível em {c.year + 1}</span> : owner ? <span className="inline-flex items-center gap-1.5"><TeamDot color={c.teams[owner].color} />{c.teams[owner].short}{st.reserveOf && <span className="text-xs">(reserva)</span>} <span className="text-muted text-xs">até {st.contractEnd}</span></span> : <span className="text-muted">Livre</span>}</td>
                  <td className="text-center"><Rating v={r.overall} /></td>
                  <td className="text-center hidden md:table-cell"><Rating v={r.pace} /></td>
                  <td className="text-center hidden md:table-cell"><Rating v={r.racecraft} /></td>
                  <td className="text-center hidden md:table-cell"><Rating v={r.wet} /></td>
                  <td className="num text-center">{p ? <>{p.pts}<span className="text-muted text-xs"> ({p.pos}º)</span></> : '—'}</td>
                  <td className="num text-right">{owner ? fmtM(mv) : <span className="text-muted">—</span>}</td>
                  <td className="num text-right">{fmtM(driverAsk(c, d.id))}<span className="text-muted text-xs">/ano</span></td>
                  <td><button className="btn-primary btn-sm" onClick={() => setOffer(d.id)}>{owner ? 'Negociar' : 'Proposta'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <p className="text-muted text-sm p-4">Nenhum piloto neste filtro.</p>}
        </div>
      </Panel>
      {!!bids.length && (
        <Panel title="Propostas pelos seus pilotos">
          <div className="space-y-2">
            {bids.map((b) => (
              <div key={b.driverId + b.teamId} className="flex flex-wrap items-center gap-2 text-sm">
                <TeamDot color={c.teams[b.teamId].color} />
                <span className="flex-1 min-w-0"><b>{c.teams[b.teamId].name}</b> quer {DRIVERS[b.driverId].name} em {c.year + 1}: {describeOffer(b)}.</span>
                <button className="btn-primary btn-sm" onClick={() => setOffer(b.driverId)}>Cobrir proposta</button>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {!!feed.length && (
        <Panel title="Movimentações das equipes rivais">
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {feed.map((e, i) => (
              <div key={i} className="text-xs flex gap-2">
                <span className={`chip shrink-0 ${OUTCOME[e.outcome]}`}>{e.outcome}</span>
                <span className="min-w-0"><span className="inline-flex items-center gap-1"><TeamDot color={c.teams[e.teamId]?.color ?? '#888'} />{c.teams[e.teamId]?.short ?? e.teamId}</span> → {DRIVERS[e.driverId]?.name}: <span className="text-muted">{e.outcome === 'proposta' || e.outcome === 'aceita' || e.outcome === 'renovação' ? describeOffer(e) + '. ' : ''}{e.note}</span></span>
              </div>
            ))}
          </div>
        </Panel>
      )}
      <OfferModal driverId={offer} onClose={() => setOffer(null)} />
    </div>
  );
}
