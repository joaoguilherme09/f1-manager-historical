import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { PageTitle, Panel } from '../components/ui';

export default function Settings() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), saveNow = useGame((s) => s.saveNow), quit = useGame((s) => s.quit), toast = useGame((s) => s.toast);
  const code = useGame((s) => s.cloudCode), sync = useGame((s) => s.sync), syncMsg = useGame((s) => s.syncMsg);
  const exportSave = () => {
    const blob = new Blob([JSON.stringify(c)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `f1m-${c.year}-${c.playerTeamId}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="space-y-4">
      <PageTitle title="Salvar & ajustes" />
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Salvamento">
          <p className="text-sm text-muted">O jogo salva automaticamente a cada ação neste aparelho e envia para a nuvem em seguida.</p>
          <p className="text-sm mt-2">Status: <b>{sync === 'saved' ? 'Salvo na nuvem' : sync === 'saving' ? 'Salvando…' : sync === 'local' ? 'Salvo só neste aparelho' : 'Aguardando'}</b> <span className="text-muted text-xs">{syncMsg}</span></p>
          <div className="mt-3 p-3 bg-panel2 rounded-lg">
            <div className="text-xs text-muted">Seu Código da Nuvem (use em outro aparelho para continuar):</div>
            <div className="flex items-center gap-2 mt-1"><code className="num font-bold text-lg flex-1 select-all">{code}</code><button className="btn-ghost btn-sm" onClick={() => { void navigator.clipboard?.writeText(code); toast('Código copiado!', 'ok'); }}>Copiar</button></div>
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            <button className="btn-primary" onClick={async () => { await saveNow(); toast('Carreira salva.', 'ok'); }}>Salvar agora</button>
            <button className="btn-ghost" onClick={exportSave}>Exportar backup (.json)</button>
            <button className="btn-ghost" onClick={quit}>Sair para o menu</button>
          </div>
        </Panel>
        <Panel title="Jogo">
          <label className="block text-sm mb-3">Nome da carreira
            <input className="input mt-1" value={c.name} maxLength={40} onChange={(e) => mutate((cc) => { cc.name = e.target.value; })} />
          </label>
          <div className="text-sm mb-1">Simulação das corridas</div>
          <div className="grid grid-cols-2 gap-2 mb-3">
            {([['hibrido', 'Híbrida (volta a volta)'], ['rapido', 'Rápida']] as const).map(([id, l]) => (
              <button key={id} onClick={() => mutate((cc) => { cc.simMode = id; })} className={`btn btn-sm ${c.simMode === id ? 'bg-accent' : 'bg-panel2 border border-line'}`}>{l}</button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" className="w-5 h-5 accent-[#e10600]" checked={c.autoPause} onChange={(e) => mutate((cc) => { cc.autoPause = e.target.checked; })} />
            Pausar a corrida em momentos decisivos (SC, chuva, danos)
          </label>
          <p className="text-xs text-muted mt-3">Dificuldade: <b>{c.difficulty}</b> (definida ao criar a carreira).</p>
        </Panel>
      </div>
    </div>
  );
}
