import { PageTitle, Panel, Scroll } from '../components/ui';
import { Pos, useDCareer } from './components';

/** Histórico: temporadas encerradas, etapas da temporada atual e últimas notícias da carreira. */
export default function DCHistory() {
  const dc = useDCareer();
  return (
    <div>
      <PageTitle title="Histórico" sub={`Desde ${dc.startYear}`} />
      <Panel title="Temporadas" pad={false}>
        <div className="px-4 pb-3">
          {!dc.seasons.length && <p className="text-sm text-muted py-2">Nenhuma temporada encerrada ainda.</p>}
          {dc.seasons.length > 0 && (
            <Scroll>
              <table className="tbl">
                <thead><tr><th>Ano</th><th>Categoria</th><th>Equipe</th><th className="text-right">Pos.</th><th className="text-right">Pts</th><th className="text-right">Vit.</th><th className="text-right">Pód.</th><th className="text-right">Poles</th><th>Companheiro</th><th>Campeão</th></tr></thead>
                <tbody>
                  {[...dc.seasons].reverse().map((s) => (
                    <tr key={`${s.year}-${s.category}`}>
                      <td className="num">{s.year}</td>
                      <td>{s.series}</td>
                      <td><span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: s.color }} />{s.teamName}</td>
                      <td className="num text-right font-bold">{s.champPos}º/{s.field}</td>
                      <td className="num text-right">{s.points}</td>
                      <td className="num text-right">{s.wins}</td>
                      <td className="num text-right">{s.podiums}</td>
                      <td className="num text-right">{s.poles}</td>
                      <td className="text-xs">{s.teammate ? `${s.teammate.name} (${s.teammate.points} pts)` : '—'}</td>
                      <td className="text-xs">{s.champion.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
        </div>
      </Panel>
      <Panel title={`Etapas de ${dc.year}`} className="mt-4" pad={false}>
        <div className="px-4 pb-3">
          {!dc.rounds.length && <p className="text-sm text-muted py-2">Nenhuma etapa disputada nesta temporada.</p>}
          <div className="space-y-1.5">
            {dc.rounds.map((r) => (
              <div key={r.round} className="flex flex-wrap items-center gap-2 bg-panel2 rounded-lg px-3 py-2 text-sm">
                <span className="num text-muted w-6">{r.round + 1}</span>
                <span className="flex-1 font-semibold truncate">{r.gp}{r.pole ? <span className="chip bg-[#ffd60a]/20 text-[#ffd60a] ml-2">POLE</span> : null}</span>
                {r.sessions.map((s) => <span key={s.label} className="text-xs text-muted">{s.label}: <Pos pos={s.pos} status={s.status} />{s.fl ? ' ⏱' : ''}</span>)}
                <span className="num font-bold">{r.points} pts</span>
              </div>
            ))}
          </div>
        </div>
      </Panel>
      <Panel title="Linha do tempo" className="mt-4">
        <div className="space-y-1">
          {dc.news.slice(0, 25).map((n, i) => (
            <div key={i} className="text-sm flex gap-2"><span className="num text-muted text-xs w-10 shrink-0">{n.year}</span><span className={n.kind === 'good' ? 'text-[#30d158]' : n.kind === 'bad' ? 'text-accent-soft' : n.kind === 'contract' ? 'text-[#64d2ff]' : ''}>{n.text}</span></div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
