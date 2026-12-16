import { useEffect, useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { TRACK_INFO } from '../../data/trackInfo';
import { getTrack } from '../../data/tracks';
import type { EventResult } from '../../engine/types';
import { SUPPLIER_NAME } from '../../data/regulations';
import { LAST_YEAR } from '../../data/seasons';
import { contractFor } from '../../engine/engines';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import RaceDetails from '../components/RaceDetails';
import TrackArt, { isSchematic } from '../components/TrackArt';
import { Empty, Modal, PageTitle, Tabs, TeamDot } from '../components/ui';

type Filter = 'all' | 'todo' | 'done';

function bestPos(r: EventResult, team: string) {
  const ps = r.race.filter((x) => x.t === team && x.pos).map((x) => x.pos!);
  return ps.length ? Math.min(...ps) : null;
}

const posColor = (p: number | null) => (p === null ? '#7f1d1d' : p === 1 ? '#ffd60a' : p <= 3 ? '#ff9f0a' : p <= 10 ? '#30d158' : '#596273');
const LEGEND: [string, number | null][] = [['Vitória', 1], ['Pódio', 3], ['Top 10', 10], ['Fora do top 10', 11], ['Não classificado', null]];

export default function Calendar() {
  const c = useCareer();
  const [open, setOpen] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const total = c.calendar.length;
  const byRound = new Map(c.results.map((r) => [r.round, r]));

  // ← e → trocam de etapa com a ficha aberta
  useEffect(() => {
    if (open === null) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setOpen(Math.max(0, open - 1));
      if (e.key === 'ArrowRight') setOpen(Math.min(total - 1, open + 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, total]);

  const items = c.calendar.map((ev, i) => ({ ev, i, r: byRound.get(i) })).filter(({ r }) => filter === 'all' || (filter === 'done') === !!r);
  const openEv = open !== null ? c.calendar[open] : undefined;
  const setScreen = useGame((s) => s.setScreen);
  const engNext = c.year < LAST_YEAR ? contractFor(c, c.playerTeamId, c.year + 1) : null;
  // acontecimentos do paddock (novas equipes, compras, saídas) ligados à etapa após a qual ocorreram
  const paddock = c.news.filter((n) => n.type === 'paddock' && n.year === c.year);
  const paddockAfter = (i: number) => paddock.filter((n) => n.round === i + 1).length;

  return (
    <div className="space-y-4">
      <PageTitle title={`Calendário ${c.year}`} sub={`${c.results.length} de ${total} etapas disputadas · clique em um GP para abrir a ficha`}
        right={<Tabs<Filter> value={filter} onChange={setFilter} tabs={[{ id: 'all', label: 'Todas' }, { id: 'todo', label: 'A disputar' }, { id: 'done', label: 'Concluídas' }]} />} />

      <div className="panel p-3">
        <div className="flex gap-1">
          {c.calendar.map((ev, i) => {
            const r = byRound.get(i);
            const p = r ? bestPos(r, c.playerTeamId) : null;
            const next = i === c.round && c.phase === 'season';
            const label = `Etapa ${i + 1}: ${ev.gp}${r ? ` · seu melhor: ${p ? `${p}º` : 'não classificado'}` : next ? ' · próxima' : ''}`;
            return <button key={i} title={label} aria-label={label} onClick={() => setOpen(i)} className={`flex-1 min-w-0 h-7 rounded transition hover:brightness-125 ${next ? 'pulse bg-accent' : r ? '' : 'bg-line'}`} style={r ? { background: posColor(p) } : undefined} />;
          })}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[11px] text-muted">
          <span>Seu melhor resultado por etapa:</span>
          {LEGEND.map(([l, p]) => <span key={l} className="inline-flex items-center gap-1"><TeamDot color={posColor(p)} size={10} />{l}</span>)}
        </div>
      </div>

      {c.year < LAST_YEAR && (
        <button className="panel w-full text-left p-3 text-sm flex flex-wrap items-center gap-2 hover:brightness-110" onClick={() => setScreen('engines')}>
          <span>🔩</span>
          <span className="font-semibold">Contratos de motores para {c.year + 1}:</span>
          {engNext
            ? <span className="text-muted">{SUPPLIER_NAME[engNext.supplier]} confirmada (vigência a partir de {engNext.startYear}).</span>
            : <span className="text-muted">negociação aberta até a última etapa ({c.calendar[total - 1]?.gp}); a troca de fornecedor só vale a partir de {c.year + 1}.</span>}
        </button>
      )}

      {paddock.length > 0 && (
        <button className="panel w-full text-left p-3 text-sm hover:brightness-110" onClick={() => setScreen('grid')}>
          <div className="font-semibold mb-1">🏢 Paddock em {c.year}: novas equipes, compras e saídas</div>
          <ul className="text-xs text-muted space-y-0.5">
            {[...paddock].reverse().slice(-6).map((n) => <li key={n.id}>{n.round > 0 ? `Após a etapa ${Math.min(n.round, total)}` : 'Pré-temporada'}: {n.text}</li>)}
          </ul>
        </button>
      )}

      {!items.length && <Empty>Nenhuma etapa neste filtro.</Empty>}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {items.map(({ ev, i, r }) => {
          const t = getTrack(ev.track);
          const mine = r?.race.filter((x) => x.t === c.playerTeamId) ?? [];
          const next = i === c.round && c.phase === 'season';
          const win = r?.race[0];
          return (
            <button key={i} onClick={() => setOpen(i)} className={`panel group text-left overflow-hidden flex flex-col transition hover:-translate-y-0.5 ${next ? 'border-accent ring-1 ring-accent' : 'hover:border-muted'}`}>
              <div className="relative isolate w-full bg-[#0d1016] border-b border-line overflow-hidden">
                {next && <div className="stripe absolute inset-0" />}
                <TrackArt track={t} className={`relative w-full h-40 px-3 pt-9 pb-3 transition duration-300 group-hover:scale-105 ${r ? 'opacity-50 group-hover:opacity-100' : ''}`} />
                <div className="absolute inset-x-3 top-2 flex items-center gap-1 text-xs">
                  <span className="num font-bold text-muted flex-1">{String(i + 1).padStart(2, '0')}</span>
                  {ev.sprint && <span className="chip bg-[#ff9f0a]/20 text-[#ff9f0a]">Sprint</span>}
                  {next && <span className="chip bg-accent text-white">PRÓXIMA</span>}
                  {r && <span className="chip bg-[#30d158]/15 text-[#30d158]">✓ Concluída</span>}
                  {paddockAfter(i) > 0 && <span className="chip bg-panel2" title="Acontecimentos do paddock após esta etapa">🏢 {paddockAfter(i)}</span>}
                </div>
                {isSchematic(t.id) && <span className="absolute right-2 bottom-1 text-[10px] text-muted">esquemático</span>}
              </div>
              <div className="p-3 w-full flex-1">
                <div className="font-bold text-lg leading-tight">{t.flag} {ev.gp}</div>
                <div className="text-xs text-muted truncate">{t.name}{TRACK_INFO[t.id] ? ` · ${TRACK_INFO[t.id].city}` : ''}</div>
                <div className="flex flex-wrap gap-1 mt-2">
                  <span className="chip bg-panel2">{t.laps} voltas</span>
                  <span className="chip bg-panel2">{t.lengthKm.toFixed(3).replace('.', ',')} km</span>
                  {t.street && <span className="chip bg-panel2">Rua</span>}
                </div>
                {win && (
                  <div className="text-sm mt-2">
                    <div className="flex items-center gap-2"><span>🏆</span><TeamDot color={c.teams[win.t]?.color ?? '#555'} color2={c.teams[win.t]?.color2} /><span className="truncate">{DRIVERS[win.d].name} <span className="text-muted">({c.teams[win.t]?.short ?? win.t})</span></span></div>
                    <div className="text-xs text-muted mt-1">Você: {mine.map((m) => `${DRIVERS[m.d].code} ${m.pos ? `${m.pos}º` : 'ABD'}`).join(' · ')}</div>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <Modal key={open ?? 'none'} open={!!openEv} onClose={() => setOpen(null)} title={openEv ? `${getTrack(openEv.track).flag} ${openEv.gp}` : ''} wide>
        {open !== null && openEv && <RaceDetails c={c} round={open} onGo={setOpen} />}
      </Modal>
    </div>
  );
}
