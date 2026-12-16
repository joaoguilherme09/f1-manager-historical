import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { ENTRANT_KIND_LABEL } from '../../data/entrants';
import { SUPPLIER_NAME } from '../../data/regulations';
import { LAST_YEAR } from '../../data/seasons';
import { contractFor } from '../../engine/engines';
import { financialHealth, gridFor, gridState, maxTeamsFor, openSlots, projectedTeams, trackCapacity } from '../../engine/grid';
import type { BidStage, Career, EntrantTeam, TeamBid, TeamRecord } from '../../engine/types';
import { useCareer } from '../App';
import { Empty, PageTitle, Panel, Scroll, Stat, Tabs, TeamDot, fmtM } from '../components/ui';

const STAGE: Record<BidStage, { label: string; cls: string }> = {
  interesse: { label: 'Interesse', cls: 'bg-panel2 text-muted' },
  candidatura: { label: 'Candidatura oficial', cls: 'bg-[#0a84ff]/15 text-[#64b5ff]' },
  aprovada: { label: 'Aprovada', cls: 'bg-[#30d158]/15 text-[#30d158]' },
  rejeitada: { label: 'Rejeitada', cls: 'bg-[#ff453a]/15 text-[#ff453a]' },
  adiada: { label: 'Adiada', cls: 'bg-[#ffd60a]/15 text-[#ffd60a]' },
  retirada: { label: 'Retirada', cls: 'bg-panel2 text-muted' },
  estreou: { label: 'Estreou', cls: 'bg-accent/15 text-accent-soft' },
};
const PATH = { compra: 'Compra de equipe', vaga: 'Vaga deixada no grid', expansao: 'Expansão do grid' } as const;

function BidRow({ b, c }: { b: TeamBid; c: Career }) {
  const target = b.targetTeamId ? c.teams[b.targetTeamId]?.name ?? b.targetTeamId : null;
  return (
    <div className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <TeamDot color={b.color} color2={b.color2} />
      <div className="flex-1 min-w-[200px]">
        <div className="font-bold">{b.nat} {b.company} <span className="text-muted font-normal">→ {b.teamName}</span></div>
        <div className="text-xs text-muted">{ENTRANT_KIND_LABEL[b.kind]} · {PATH[b.path]}{target ? ` (${target})` : ''} · orçamento previsto {fmtM(b.funds)}/ano · estreia {b.debutYear}</div>
        <div className="text-xs text-muted">Finanças {b.finance} · Estrutura {b.facilities} · Experiência {b.experience} · Comercial {b.commercial}{b.score !== undefined ? ` · Nota da organização ${b.score}` : ''}</div>
        {b.reason && <div className="text-xs text-accent-soft">{b.reason}</div>}
      </div>
      <span className={`chip ${STAGE[b.stage].cls}`}>{STAGE[b.stage].label}</span>
    </div>
  );
}

function EntrantCard({ e, c }: { e: EntrantTeam; c: Career }) {
  const team = c.teams[e.id];
  const k = contractFor(c, e.id, Math.max(e.debut, c.year));
  const drivers = team ? Object.values(c.drivers).filter((d) => d.teamId === e.id).map((d) => d.id) : e.drivers;
  const status = e.exit !== undefined && e.exit < c.year ? `Saiu após ${e.exit}` : e.debut > c.year ? `Estreia em ${e.debut}` : `Em atividade desde ${e.debut}`;
  return (
    <div className="panel p-3 space-y-1 text-sm">
      <div className="flex items-center gap-2"><TeamDot color={e.color} color2={e.color2} size={14} /><b>{e.name}</b><span className="text-muted">{e.nat}</span><span className="chip bg-panel2 text-muted ml-auto">{status}</span></div>
      <div className="text-xs text-muted">{ENTRANT_KIND_LABEL[e.kind]} · {PATH[e.path]}{e.predecessor ? ` (antiga ${c.grid?.registry[e.predecessor]?.names.slice(-1)[0].name ?? e.predecessor})` : ''}</div>
      <div className="text-xs">Proprietários: <b>{e.owners}</b> · Chefe de equipe: <b>{e.director}</b></div>
      <div className="text-xs">Orçamento: <b>{fmtM(team?.budget ?? e.budget)}</b>/ano · Motor: <b>{k ? SUPPLIER_NAME[k.supplier] : SUPPLIER_NAME[e.engine]}{e.works ? ' (fábrica)' : ''}</b>{e.ownEngine ? ' · pretende motor próprio' : ''}</div>
      <div className="text-xs">Pilotos: {drivers.length ? drivers.map((d) => DRIVERS[d]?.name).join(', ') : <span className="text-muted">a definir</span>}</div>
      {team && <div className="text-xs text-muted">Saldo {fmtM(team.balance)} · saúde financeira {financialHealth(c, team).toFixed(0)}/100</div>}
      <div className="text-xs text-muted">Objetivo: {e.goal}</div>
    </div>
  );
}

function RecordRow({ r, c }: { r: TeamRecord; c: Career }) {
  const [open, setOpen] = useState(false);
  const name = r.names[r.names.length - 1].name;
  const active = !!c.teams[r.id];
  return (
    <>
      <tr className="cursor-pointer" onClick={() => setOpen(!open)}>
        <td><span className="inline-flex items-center gap-2"><TeamDot color={c.teams[r.id]?.color ?? '#555'} color2={c.teams[r.id]?.color2} />{r.nat} {name}{r.names.length > 1 && <span className="text-muted text-xs">({r.names[0].name})</span>}</span></td>
        <td className="num text-center">{r.debut}</td>
        <td className="num text-center">{r.exit ?? (active ? '—' : '')}</td>
        <td className="num text-center">{r.seasons.length}</td>
        <td className="num text-center">{r.titles}</td>
        <td className="num text-center">{r.wins}</td>
        <td className="num text-center">{r.podiums}</td>
        <td className="num text-center">{r.poles}</td>
        <td className="num text-right">{Math.round(r.points)}</td>
      </tr>
      {open && (
        <tr><td colSpan={9} className="text-xs text-muted">
          <div>Nomes: {r.names.map((n) => `${n.name} (${n.year})`).join(' → ')}</div>
          <div>Proprietários: {r.owners.map((o) => `${o.owner} (${o.year})`).join(' → ')}</div>
          {r.predecessor && <div>Origem: compra de {c.grid?.registry[r.predecessor]?.names.slice(-1)[0].name ?? r.predecessor}</div>}
          {r.successor && <div>Sucessora: {c.grid?.registry[r.successor]?.names[0].name ?? c.teams[r.successor]?.name ?? r.successor}</div>}
          {r.driverTitles > 0 && <div>Títulos de pilotos: {r.driverTitles}</div>}
          {r.events.length > 0 && <ul className="mt-1 space-y-0.5">{[...r.events].reverse().map((e, i) => <li key={i}>{e.year}: {e.text}</li>)}</ul>}
        </td></tr>
      )}
    </>
  );
}

export default function GridScreen() {
  const c = useCareer();
  const g = gridState(c);
  const [tab, setTab] = useState<'grid' | 'candidaturas' | 'historico'>('grid');
  const Y = c.year + 1;
  const hasNext = Y <= LAST_YEAR;
  const next = hasNext ? gridFor(c, Y) : [];
  const bids = [...g.bids].sort((a, b) => b.year - a.year || b.round - a.round);
  const current = bids.filter((b) => b.year === c.year);
  const crisis = Object.entries(g.crisis).filter(([id, n]) => n > 0 && c.teams[id]);
  const records = Object.values(g.registry).sort((a, b) => b.seasons.length - a.seasons.length || a.debut - b.debut);
  const caps = [...new Set(c.calendar.map((ev) => trackCapacity(c, ev.track)))].sort((a, b) => a - b);
  const capText = caps.length > 1 ? `${caps[0]}–${caps[caps.length - 1]} carros` : `${caps[0]} carros`;
  return (
    <div className="space-y-4">
      <PageTitle title="Grid & equipes" sub="Novas equipes, compras, saídas e o histórico de todas as escuderias" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label={`Grid ${c.year}`} value={`${c.teamOrder.length} equipes`} sub={`${c.teamOrder.length * 2} pilotos`} />
        <Stat label={hasNext ? `Previsto para ${Y}` : 'Próxima temporada'} value={hasNext ? `${projectedTeams(c, Y)} equipes` : '—'} sub={hasNext ? `${next.length} confirmadas · ${openSlots(c, Y)} vaga(s)` : 'Fim da era histórica'} />
        <Stat label="Limite do campeonato" value={`${maxTeamsFor(c, c.year)} equipes`} sub={`mínimo desejado ${g.rules.minTeams}${g.rules.frozen ? ' · entradas suspensas' : ''}`} />
        <Stat label="Largada por circuito" value={capText} sub="acima disso, os mais lentos do Q1 não largam" />
      </div>
      <Tabs tabs={[{ id: 'grid', label: 'Novas equipes' }, { id: 'candidaturas', label: 'Candidaturas' }, { id: 'historico', label: 'Histórico das equipes' }]} value={tab} onChange={setTab} />
      {tab === 'grid' && (
        <div className="space-y-4">
          {crisis.length > 0 && (
            <Panel title="Equipes em dificuldades">
              {crisis.map(([id, n]) => (
                <div key={id} className="flex items-center gap-2 text-sm py-1">
                  <TeamDot color={c.teams[id].color} color2={c.teams[id].color2} />{c.teams[id].name}
                  <span className="text-xs text-muted">{n} temporada(s) em crise · saúde {financialHealth(c, c.teams[id]).toFixed(0)}/100</span>
                  {g.forSale[id] !== undefined && <span className="chip bg-[#ffd60a]/15 text-[#ffd60a] ml-auto">À venda</span>}
                </div>
              ))}
            </Panel>
          )}
          {g.entrants.length ? (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{[...g.entrants].sort((a, b) => b.debut - a.debut).map((e) => <EntrantCard key={e.id} e={e} c={c} />)}</div>
          ) : <Panel><Empty>Nenhuma equipe nova ainda. Candidaturas surgem quando há vagas no grid, equipes à venda ou mudanças de regulamento.</Empty></Panel>}
          <p className="text-xs text-muted">Marcas reais que aparecem como candidatas fazem parte da simulação: o interesse, as candidaturas e as equipes são acontecimentos fictícios desta carreira.</p>
        </div>
      )}
      {tab === 'candidaturas' && (
        <Panel title={`Processo de entrada · ${c.year}`}>
          <p className="text-xs text-muted mb-2">Interesse (≈20% da temporada) → candidatura oficial (≈45%) → decisão da organização (≈70%) → preparação: motor, pilotos e apresentação. A organização avalia finanças, estrutura, experiência, fornecedor de motores, capacidade de contratar, interesse comercial e o tamanho do grid.</p>
          {current.length ? <div className="divide-y divide-line">{current.map((b) => <BidRow key={b.id} b={b} c={c} />)}</div> : <Empty>Nenhuma candidatura nesta temporada.</Empty>}
          {bids.length > current.length && (
            <>
              <div className="text-xs text-muted mt-4 mb-1 font-semibold uppercase tracking-wider">Temporadas anteriores</div>
              <div className="divide-y divide-line">{bids.filter((b) => b.year !== c.year).map((b) => <BidRow key={b.id} b={b} c={c} />)}</div>
            </>
          )}
        </Panel>
      )}
      {tab === 'historico' && (
        <Panel title="Todas as equipes do campeonato nesta carreira" pad>
          <Scroll>
            <table className="tbl">
              <thead><tr><th>Equipe</th><th className="text-center">Estreia</th><th className="text-center">Saída</th><th className="text-center">Temp.</th><th className="text-center">Títulos</th><th className="text-center">Vitórias</th><th className="text-center">Pódios</th><th className="text-center">Poles</th><th className="text-right">Pontos</th></tr></thead>
              <tbody>{records.map((r) => <RecordRow key={r.id} r={r} c={c} />)}</tbody>
            </table>
          </Scroll>
          <p className="text-xs text-muted mt-2">Toque numa equipe para ver nomes, proprietários, compras e acontecimentos. Estatísticas contam a partir do início desta carreira.</p>
        </Panel>
      )}
    </div>
  );
}
