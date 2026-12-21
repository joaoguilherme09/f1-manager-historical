import { useEffect, useState } from 'react';
import { useGame } from '../../store/game';
import { useDC } from '../../store/driverCareer';
import { useArcade } from '../../store/arcade';
import type { Career } from '../../engine/types';
import { SLOTS, cloudDelete, cloudList, cloudLoad, deleteLocal, listLocal, loadLocal, setCloudCode, validCode, type SlotMeta } from '../../store/persist';
import CarSvg from '../components/CarSvg';
import { Modal, Panel } from '../components/ui';

interface Row extends SlotMeta { where: 'local' | 'cloud' | 'both'; cloudNewer?: boolean }

export default function Home() {
  const setScreen = useGame((s) => s.setScreen), loadCareer = useGame((s) => s.loadCareer), toast = useGame((s) => s.toast);
  const code = useGame((s) => s.cloudCode), setCode = useGame((s) => s.setCloudCode);
  const [rows, setRows] = useState<Row[]>([]);
  const [cloudState, setCloudState] = useState<'loading' | 'ok' | 'off'>('loading');
  const [codeModal, setCodeModal] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [nameModal, setNameModal] = useState<{ row: Row; mode: 'rename' | 'duplicate' } | null>(null);
  const [nameInput, setNameInput] = useState('');

  const refresh = async () => {
    const local = await listLocal();
    let cloud: SlotMeta[] = [];
    try { cloud = await cloudList(code); setCloudState('ok'); } catch { setCloudState('off'); }
    const map = new Map<string, Row>();
    local.forEach((m) => map.set(m.slot, { ...m, where: 'local' }));
    cloud.forEach((m) => {
      const l = map.get(m.slot);
      if (!l) map.set(m.slot, { ...m, where: 'cloud' });
      else map.set(m.slot, m.updatedAt > l.updatedAt ? { ...m, where: 'both', cloudNewer: true } : { ...l, where: 'both' });
    });
    setRows([...map.values()].sort((a, b) => b.updatedAt - a.updatedAt));
  };
  useEffect(() => { void refresh(); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchRow = async (r: Row): Promise<Career> => {
    const c = r.where === 'cloud' || r.cloudNewer ? await cloudLoad(code, r.slot) : await loadLocal(r.slot);
    if (!c) throw new Error('Save não encontrado.');
    return c;
  };
  const open = async (r: Row) => {
    setBusy(true);
    try { loadCareer(await fetchRow(r)); } catch (e) { toast((e as Error).message, 'err'); }
    setBusy(false);
  };
  const askName = (row: Row, mode: 'rename' | 'duplicate') => { setNameInput(mode === 'rename' ? row.name : `${row.name} (alternativa)`.slice(0, 40)); setNameModal({ row, mode }); };
  const confirmName = async () => {
    if (!nameModal) return;
    const { row, mode } = nameModal;
    setBusy(true);
    try {
      const c = await fetchRow(row);
      if (mode === 'rename') { await useGame.getState().renameStored(c, nameInput); toast('Carreira renomeada.', 'ok'); }
      else { const copy = await useGame.getState().duplicateCareer(c, nameInput); toast(`Carreira alternativa "${copy.name}" criada. O save original não foi alterado.`, 'ok'); }
      setNameModal(null);
      await refresh();
    } catch (e) { toast((e as Error).message, 'err'); }
    setBusy(false);
  };
  const remove = async (r: Row) => {
    const alt = r.kind === 'alt' ? ' As outras carreiras (inclusive a de origem) não são afetadas.' : '';
    if (!(await useGame.getState().askConfirm(`Apagar a carreira "${r.name}" (${r.team}, ${r.year})? Esta ação não pode ser desfeita.${alt}`))) return;
    await deleteLocal(r.slot);
    try { await cloudDelete(code, r.slot); } catch { /* offline */ }
    toast('Carreira apagada.', 'ok');
    void refresh();
  };
  const useCode = () => {
    const c = newCode.toUpperCase().trim();
    if (!validCode(c)) { toast('Código inválido. Formato: XXXX-XXXX-XXXX-XXXX', 'err'); return; }
    setCloudCode(c); setCode(c); setCodeModal(false); toast('Código da Nuvem atualizado. Carregando seus saves…', 'ok');
  };
  const full = rows.length >= SLOTS.length;
  const groups = [
    { id: 'main', title: 'Principais', rows: rows.filter((r) => r.kind !== 'alt') },
    { id: 'alt', title: 'Carreiras alternativas', rows: rows.filter((r) => r.kind === 'alt') },
  ].filter((g) => g.rows.length);

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <div className="relative overflow-hidden border-b border-line">
        <div className="absolute inset-0 stripe opacity-60" />
        <div className="relative max-w-5xl mx-auto px-4 pt-10 pb-6 sm:pt-16 grid sm:grid-cols-2 gap-6 items-center">
          <div>
            <div className="text-accent font-black tracking-[.3em] text-sm">F1 MANAGER</div>
            <h1 className="text-4xl sm:text-6xl font-black leading-[.95] mt-2">HISTORICAL<br />ERA <span className="text-accent">2010–2021</span></h1>
            <p className="text-muted mt-3 max-w-md">Assuma uma equipe real, dos V8 ao início do teto orçamentário. Desenvolva o carro, contrate pilotos e reescreva doze temporadas de história.</p>
            <div className="flex flex-wrap gap-2 mt-5">
              <button className="btn-primary text-base px-6" disabled={full} onClick={() => setScreen('new')}>Nova carreira</button>
              {rows[0] && <button className="btn-ghost text-base" disabled={busy} onClick={() => open(rows[0])}>Continuar: {rows[0].team} {rows[0].year}</button>}
            </div>
            {full && <p className="text-xs text-muted mt-2">Os {SLOTS.length} espaços de carreira estão ocupados — apague uma para começar outra.</p>}
            <button className="mt-4 w-full max-w-md text-left panel p-3 hover:border-accent transition flex items-center gap-3" onClick={() => useDC.getState().enter()}>
              <span className="text-2xl">🪖</span>
              <span className="min-w-0"><span className="block font-bold">Modo Carreira de Piloto <span className="chip bg-accent text-white ml-1">NOVO</span></span><span className="block text-xs text-muted">Crie um piloto, comece na F2 e tente chegar à F1 (saves próprios).</span></span>
            </button>
            <button className="mt-2 w-full max-w-md text-left panel p-3 hover:border-accent transition flex items-center gap-3" onClick={() => useArcade.getState().enter()}>
              <span className="text-2xl">🕹️</span>
              <span className="min-w-0"><span className="block font-bold">Pilotagem arcade 2D <span className="chip bg-[#0a84ff] text-white ml-1">BETA</span></span><span className="block text-xs text-muted">Treino livre: pilote um carro real nos circuitos do jogo (teclado W/A/S/D).</span></span>
            </button>
          </div>
          <CarSvg year={2021} color="#e10600" color2="#ffffff" className="w-full drop-shadow-2xl" />
        </div>
      </div>

      <div className="max-w-5xl w-full mx-auto px-4 py-6 grid lg:grid-cols-[1fr_340px] gap-4">
        <Panel title="Carreiras salvas" right={<span className="text-[11px] normal-case">{rows.length}/{SLOTS.length} espaços</span>}>
          {rows.length === 0 && <p className="text-muted text-sm py-4">Nenhuma carreira ainda. Comece uma nova!</p>}
          {groups.map((g) => (
            <div key={g.id} className="mb-3 last:mb-0">
              <div className="text-[11px] uppercase tracking-wider text-muted font-semibold mb-1.5">{g.title}</div>
              <div className="space-y-2">
                {g.rows.map((r) => (
                  <div key={r.slot} className={`flex items-center gap-3 bg-panel2 rounded-lg p-3 border ${r.kind === 'alt' ? 'border-[#bf5af2]/40' : 'border-line'}`}>
                    <span className="w-1.5 self-stretch rounded" style={{ background: r.teamColor }} />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold truncate flex items-center gap-2">
                        <span className="truncate">{r.name}</span>
                        {r.kind === 'alt'
                          ? <span className="chip bg-[#bf5af2]/20 text-[#d4a5ff] shrink-0">ALTERNATIVA</span>
                          : <span className="chip bg-[#30d158]/15 text-[#30d158] shrink-0">PRINCIPAL</span>}
                      </div>
                      <div className="text-xs text-muted truncate">{r.team} · {r.year} · {r.phase === 'finished' ? 'Era concluída' : `Etapa ${Math.min(r.round + 1, r.totalRounds)}/${r.totalRounds}`} · {r.difficulty}</div>
                      {r.kind === 'alt' && r.parentName && <div className="text-[11px] text-[#d4a5ff] truncate">↳ criada a partir de "{r.parentName}"</div>}
                      <div className="text-[11px] text-muted">{new Date(r.updatedAt).toLocaleString('pt-BR')} · {r.where === 'cloud' ? '☁️ só na nuvem' : r.where === 'both' ? '☁️ + aparelho' : '📱 neste aparelho'}</div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1">
                      <button className="btn-primary btn-sm" disabled={busy} onClick={() => open(r)}>Jogar</button>
                      <button className="btn-ghost btn-sm" disabled={busy || full} onClick={() => askName(r, 'duplicate')} title="Duplicar como carreira alternativa" aria-label="Duplicar">⧉</button>
                      <button className="btn-ghost btn-sm" disabled={busy} onClick={() => askName(r, 'rename')} title="Renomear" aria-label="Renomear">✏️</button>
                      <button className="btn-ghost btn-sm" onClick={() => remove(r)} aria-label="Apagar">🗑</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </Panel>
        <Panel title="☁️ Código da Nuvem">
          <p className="text-sm text-muted">Seus saves são enviados automaticamente para a nuvem. Para continuar em outro celular ou computador, use este código lá:</p>
          <div className="mt-3 flex items-center gap-2">
            <code className="num text-lg font-bold bg-panel2 border border-line rounded-lg px-3 py-2 flex-1 text-center select-all">{code}</code>
            <button className="btn-ghost btn-sm" onClick={() => { void navigator.clipboard?.writeText(code); toast('Código copiado!', 'ok'); }}>Copiar</button>
          </div>
          <p className="text-xs text-muted mt-2">Guarde-o em segredo: quem tiver o código acessa suas carreiras.</p>
          <div className="mt-3 text-xs">
            Status: {cloudState === 'loading' ? 'verificando…' : cloudState === 'ok' ? <span className="text-[#30d158]">conectado</span> : <span className="text-[#ff9f0a]">indisponível (salvando só no aparelho)</span>}
          </div>
          <button className="btn-ghost w-full mt-3" onClick={() => setCodeModal(true)}>Usar código de outro aparelho</button>
        </Panel>
      </div>
      <footer className="mt-auto text-center text-[11px] text-muted py-4 px-4">Jogo de fã sem afiliação com a Formula 1, FIA ou equipes. Nomes usados apenas como referência histórica.</footer>

      <Modal open={!!nameModal} onClose={() => setNameModal(null)} title={nameModal?.mode === 'rename' ? 'Renomear carreira' : 'Duplicar como carreira alternativa'}>
        {nameModal?.mode === 'duplicate' && <p className="text-sm text-muted mb-3">Uma cópia completa e independente de "{nameModal.row.name}" será criada. Resultados, contratos, escalações e histórico de cada uma evoluem separadamente — o save original nunca é alterado. Na cópia você pode personalizar as equipes.</p>}
        <input className="input" maxLength={40} value={nameInput} onChange={(e) => setNameInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && confirmName()} autoFocus />
        <div className="flex justify-end gap-2 mt-3">
          <button className="btn-ghost" onClick={() => setNameModal(null)}>Cancelar</button>
          <button className="btn-primary" disabled={busy || !nameInput.trim()} onClick={confirmName}>{nameModal?.mode === 'rename' ? 'Salvar nome' : 'Criar cópia'}</button>
        </div>
      </Modal>

      <Modal open={codeModal} onClose={() => setCodeModal(false)} title="Usar outro Código da Nuvem">
        <p className="text-sm text-muted mb-3">Digite o código exibido no outro aparelho. As carreiras salvas nele aparecerão aqui.</p>
        <input className="input num uppercase" placeholder="XXXX-XXXX-XXXX-XXXX" value={newCode} onChange={(e) => setNewCode(e.target.value)} />
        <button className="btn-primary w-full mt-3" onClick={useCode}>Conectar</button>
      </Modal>
    </div>
  );
}
