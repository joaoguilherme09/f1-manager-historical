import { useEffect, useRef, useState } from 'react';
import { importDC, DC_SLOTS, type DCSlotMeta } from '../../engine/driverCareer/saves';
import { useGame } from '../../store/game';
import { driverSaves, useDC } from '../../store/driverCareer';
import { Panel } from '../components/ui';
import { Helmet } from './components';

/** Menu do Driver Career: carreiras salvas (separadas do Team Management), nova carreira e backup. */
export default function DCHub() {
  const { exit, start, setScreen } = useDC();
  const toast = useGame((s) => s.toast), askConfirm = useGame((s) => s.askConfirm);
  const [rows, setRows] = useState<DCSlotMeta[]>([]);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const refresh = async () => setRows(await driverSaves.list());
  useEffect(() => { void refresh(); }, []);
  const full = rows.length >= DC_SLOTS.length;

  const open = async (m: DCSlotMeta) => {
    setBusy(true);
    try { start(await driverSaves.load(m.slot)); } catch (e) { toast((e as Error).message, 'err'); }
    setBusy(false);
  };
  const remove = async (m: DCSlotMeta) => {
    if (!(await askConfirm(`Apagar a carreira de ${m.driver} ("${m.name}")? As outras carreiras não são afetadas. Esta ação não pode ser desfeita.`))) return;
    await driverSaves.remove(m.slot);
    toast('Carreira apagada.', 'ok');
    void refresh();
  };
  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const slot = await driverSaves.freeSlot();
      if (!slot) throw new Error('Todos os espaços estão ocupados.');
      const dc = importDC(await f.text(), slot, `dc${Date.now().toString(36)}`);
      await driverSaves.save(dc);
      toast(`Carreira de ${dc.player.first} ${dc.player.last} importada no espaço ${slot}.`, 'ok');
      void refresh();
    } catch (e) { toast((e as Error).message || 'Arquivo inválido.', 'err'); }
    if (file.current) file.current.value = '';
  };

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <div className="relative overflow-hidden border-b border-line">
        <div className="absolute inset-0 stripe opacity-60" />
        <div className="relative max-w-5xl mx-auto px-4 pt-10 pb-6 sm:pt-14">
          <button className="btn-ghost btn-sm mb-4" onClick={exit}>← Menu principal</button>
          <div className="text-accent font-black tracking-[.3em] text-sm">DRIVER CAREER</div>
          <h1 className="text-4xl sm:text-5xl font-black leading-[.95] mt-2">MODO CARREIRA<br />DE <span className="text-accent">PILOTO</span></h1>
          <p className="text-muted mt-3 max-w-xl">Crie seu piloto, comece na categoria de base, dispute campeonatos e tente chegar à Fórmula 1 — no mesmo universo esportivo do modo Team Management.</p>
          <div className="flex flex-wrap gap-2 mt-5">
            <button className="btn-primary text-base px-6" disabled={full} onClick={() => setScreen('new')}>Nova carreira de piloto</button>
            {rows[0] && <button className="btn-ghost text-base" disabled={busy} onClick={() => open(rows[0])}>Continuar: {rows[0].driver} ({rows[0].year})</button>}
          </div>
          {full && <p className="text-xs text-muted mt-2">Os {DC_SLOTS.length} espaços estão ocupados — apague uma carreira para começar outra.</p>}
        </div>
      </div>
      <div className="max-w-5xl w-full mx-auto px-4 py-6 grid lg:grid-cols-[1fr_320px] gap-4">
        <Panel title="Carreiras de piloto" right={<span className="text-[11px] normal-case">{rows.length}/{DC_SLOTS.length} espaços</span>}>
          {!rows.length && <p className="text-muted text-sm py-4">Nenhuma carreira de piloto ainda.</p>}
          <div className="space-y-2">
            {rows.map((m) => (
              <div key={m.slot} className="flex items-center gap-3 bg-panel2 rounded-lg p-3 border border-line">
                <Helmet look={m.look} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="font-bold truncate">{m.nat} {m.driver} <span className="num text-muted">#{m.number}</span></div>
                  <div className="text-xs text-muted truncate">{m.category} · {m.team} · {m.year} · {m.phase === 'finished' ? 'Carreira concluída' : m.phase === 'season' ? `Etapa ${Math.min(m.round + 1, m.totalRounds)}/${m.totalRounds}` : 'Fim de temporada'}</div>
                  <div className="text-[11px] text-muted truncate">"{m.name}" · {new Date(m.updatedAt).toLocaleString('pt-BR')} · espaço {m.slot}</div>
                </div>
                <div className="flex gap-1">
                  <button className="btn-primary btn-sm" disabled={busy} onClick={() => open(m)}>Jogar</button>
                  <button className="btn-ghost btn-sm" onClick={() => remove(m)} aria-label="Apagar">🗑</button>
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Saves independentes">
          <p className="text-sm text-muted">As carreiras de piloto ficam em espaços próprios neste aparelho e nunca substituem os saves do Team Management nem umas às outras.</p>
          <button className="btn-ghost w-full mt-3" disabled={full} onClick={() => file.current?.click()}>Importar backup (.json)</button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onImport(e.target.files?.[0])} />
          <p className="text-xs text-muted mt-2">Para levar uma carreira a outro aparelho, exporte o backup em "Salvar & sair" dentro da carreira.</p>
        </Panel>
      </div>
    </div>
  );
}
