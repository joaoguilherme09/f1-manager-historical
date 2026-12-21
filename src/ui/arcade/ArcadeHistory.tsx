import { useEffect, useState } from 'react';
import { getTrack } from '../../data/tracks';
import { type Records, type SessionSummary, fmtLap, loadLog, loadRecords } from '../../engine/arcade';
import { arcadeKV } from '../../store/arcade';
import { Empty, Modal, Panel } from '../components/ui';
import { STATUS, SessionDetail } from './ArcadeSummary';

/** Histórico de sessões e recordes pessoais por temporada, circuito e carro. */
export default function ArcadeHistory() {
  const [log, setLog] = useState<SessionSummary[]>([]);
  const [recs, setRecs] = useState<Records>({});
  const [open, setOpen] = useState<SessionSummary | null>(null);
  useEffect(() => {
    void loadLog(arcadeKV).then(setLog).catch(() => undefined);
    void loadRecords(arcadeKV).then(setRecs).catch(() => undefined);
  }, []);
  const records = Object.values(recs).sort((a, b) => b.date - a.date);
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Panel title="Sessões recentes">
        {log.length === 0 ? <Empty>Nenhuma sessão ainda.</Empty> : (
          <div className="space-y-1.5">
            {log.map((s) => (
              <button key={s.id + s.date} onClick={() => setOpen(s)} className="w-full text-left rounded-lg bg-panel2 border border-line px-3 py-2 hover:border-accent">
                <div className="flex justify-between gap-2 text-sm"><b className="truncate">{getTrack(s.trackId)?.flag} {s.trackName}</b><span className="num">{fmtLap(s.best)}</span></div>
                <div className="text-[11px] text-muted">{s.year} · {s.teamName} · {s.driverName} · {s.laps.filter((l) => !l.out).length} voltas · {STATUS[s.status]} · {new Date(s.date).toLocaleString('pt-BR')}</div>
              </button>
            ))}
          </div>
        )}
      </Panel>
      <Panel title="Recordes pessoais">
        {records.length === 0 ? <Empty>Complete uma volta válida para registrar um recorde.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] text-muted"><th className="py-1">Circuito</th><th>Carro</th><th>Piloto</th><th className="text-right">Tempo</th></tr></thead>
            <tbody>{records.map((r) => (
              <tr key={`${r.year}${r.trackId}${r.teamId}`} className="border-t border-line">
                <td className="py-1">{getTrack(r.trackId)?.flag} {getTrack(r.trackId)?.name ?? r.trackId}</td>
                <td className="text-xs">{r.teamName} {r.year}</td>
                <td className="text-xs">{r.driverName}</td>
                <td className="num text-right">{fmtLap(r.time)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </Panel>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `${open.trackName} · ${open.year}` : ''} wide>
        {open && <SessionDetail sum={open} />}
      </Modal>
    </div>
  );
}
