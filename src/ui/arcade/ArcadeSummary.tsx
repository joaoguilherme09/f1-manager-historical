import { type SessionSummary, SEVERITY_NAME, fmtLap } from '../../engine/arcade';
import { Panel, Stat } from '../components/ui';
import { SEV_COLOR } from './Hud';

const STATUS: Record<SessionSummary['status'], string> = { concluida: 'Concluída', encerrada: 'Encerrada pelo piloto', abandono: 'Abandono', reiniciada: 'Reiniciada' };

/** Resultado de uma sessão: voltas, setores, danos, desgaste e penalidades. */
export function SessionDetail({ sum }: { sum: SessionSummary }) {
  const timed = sum.laps.filter((l) => !l.out);
  const fines = sum.penalties.reduce((a, p) => a + (p.amount ?? 0), 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Stat label="Melhor volta" value={<span className="num">{fmtLap(sum.best)}</span>} accent />
        <Stat label="Volta ideal" value={<span className="num">{fmtLap(sum.ideal)}</span>} sub="soma dos melhores setores" />
        <Stat label="Voltas" value={timed.length} sub={`${sum.distanceKm} km · ${sum.stops} parada(s)`} />
        <Stat label="Velocidade máx." value={<span className="num">{sum.topKmh} km/h</span>} />
      </div>
      {sum.retired && <div className="panel p-3 border-l-4 border-l-accent text-sm"><b>Abandono:</b> {sum.retired}</div>}
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Tempos">
          {timed.length === 0 ? <p className="text-sm text-muted">Nenhuma volta cronometrada.</p> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] text-muted"><th className="py-1">#</th><th>Tempo</th><th>S1</th><th>S2</th><th>S3</th><th>Pneu</th></tr></thead>
              <tbody>
                {timed.map((l) => (
                  <tr key={l.n} className={`border-t border-line ${l.valid ? '' : 'text-muted'}`}>
                    <td className="py-1">{l.n}{l.inLap ? ' ⤵' : ''}</td>
                    <td className={`num ${l.valid && l.time === sum.best ? 'text-[#bf5af2] font-bold' : ''} ${l.valid ? '' : 'line-through'}`} title={l.reason}>{fmtLap(l.time)}</td>
                    {l.sectors.map((s, i) => <td key={i} className={`num text-xs ${sum.bestSectors[i] !== null && Math.abs(s - sum.bestSectors[i]!) < 1e-6 ? 'text-[#bf5af2]' : ''}`}>{s.toFixed(3)}</td>)}
                    <td className="text-xs">{l.compound}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {timed.some((l) => !l.valid) && <p className="text-[11px] text-muted mt-2">Riscadas: voltas anuladas (limites da pista ou atalho).</p>}
        </Panel>
        <Panel title={<span>Carro · <span style={{ color: SEV_COLOR[sum.worst] }}>{SEVERITY_NAME[sum.worst]}</span></span>}>
          <div className="space-y-1">
            {sum.damage.map((d) => (
              <div key={d.id} className="flex items-center gap-2 text-xs">
                <span className="flex-1">{d.name}</span>
                <span className="text-muted num">desgaste {d.wear}% · danos {d.damage}%</span>
                <b className="num w-10 text-right" style={{ color: SEV_COLOR[d.severity] }}>{d.failed ? 'falha' : `${d.integrity}%`}</b>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted mt-2">{sum.impacts} batida(s) · {sum.trackLimits} volta(s) anulada(s){fines ? ` · multas €${fines}` : ''}</p>
        </Panel>
      </div>
      {sum.penalties.length > 0 && (
        <Panel title="Penalidades">
          <ul className="text-sm space-y-1">{sum.penalties.map((p, i) => <li key={i}>• {p.text}{p.amount ? ` — multa de €${p.amount}` : ''}</li>)}</ul>
        </Panel>
      )}
    </div>
  );
}

export default function ArcadeSummary({ sum, onAgain, onSetup }: { sum: SessionSummary; onAgain: () => void; onSetup: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black">Fim do treino livre</h2>
          <p className="text-sm text-muted">{sum.driverName} · {sum.teamName} {sum.year} · {sum.trackName} · {STATUS[sum.status]}. Resultado salvo no histórico.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={onSetup}>Mudar carro/circuito</button>
          <button className="btn-primary" onClick={onAgain}>Nova sessão igual</button>
        </div>
      </div>
      <SessionDetail sum={sum} />
    </div>
  );
}

export { STATUS };
