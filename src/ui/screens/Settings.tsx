import { useState } from 'react';
import { GRID_LIMITS, gridState, setGridRules } from '../../engine/grid';
import type { Career, GridRules } from '../../engine/types';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { PageTitle, Panel } from '../components/ui';

export default function Settings() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), saveNow = useGame((s) => s.saveNow), quit = useGame((s) => s.quit), toast = useGame((s) => s.toast);
  const code = useGame((s) => s.cloudCode), sync = useGame((s) => s.sync), syncMsg = useGame((s) => s.syncMsg);
  const loadCareer = useGame((s) => s.loadCareer), setScreen = useGame((s) => s.setScreen);
  const [altName, setAltName] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Career | null>(null);
  const isAlt = c.save?.kind === 'alt';
  const duplicate = async () => {
    setBusy(true);
    try {
      await saveNow();
      const copy = await useGame.getState().duplicateCareer(c, altName || `${c.name} (alternativa)`);
      setCreated(copy); setAltName('');
      toast(`Carreira alternativa "${copy.name}" criada. Esta carreira não foi alterada.`, 'ok');
    } catch (e) { toast((e as Error).message, 'err'); }
    setBusy(false);
  };
  const openCopy = async () => {
    if (!created) return;
    await saveNow();
    loadCareer(created);
    setCreated(null);
    setScreen('lineups');
  };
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
        <Panel title="Carreiras paralelas">
          <p className="text-sm">Este save: {isAlt
            ? <><span className="chip bg-[#bf5af2]/20 text-[#d4a5ff]">ALTERNATIVA</span>{c.save?.parentName && <span className="text-muted text-xs"> · criada a partir de "{c.save.parentName}"</span>}</>
            : <span className="chip bg-[#30d158]/15 text-[#30d158]">PRINCIPAL</span>}</p>
          <p className="text-sm text-muted mt-2">Duplique esta carreira para criar um universo alternativo: uma cópia independente onde você pode personalizar as duplas de pilotos de todas as equipes. Resultados, contratos e histórico de cada save seguem separados — nada do que acontecer na cópia muda esta carreira.</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <input className="input flex-1 min-w-[180px]" maxLength={40} placeholder={`${c.name} (alternativa)`.slice(0, 40)} value={altName} onChange={(e) => setAltName(e.target.value)} />
            <button className="btn-primary" disabled={busy} onClick={duplicate}>⧉ Duplicar</button>
          </div>
          {created && (
            <div className="mt-3 p-3 bg-panel2 rounded-lg text-sm flex flex-wrap items-center gap-2">
              <span className="flex-1">"{created.name}" está pronta.</span>
              <button className="btn-primary btn-sm" onClick={openCopy}>Abrir e personalizar equipes</button>
            </div>
          )}
          {isAlt && <button className="btn-ghost w-full mt-3" onClick={() => setScreen('lineups')}>🔀 Personalizar equipes deste save</button>}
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
        <GridRulesPanel />
      </div>
    </div>
  );
}

/** Limites do campeonato: quantas equipes a organização aceita e quantos carros largam por circuito. */
function GridRulesPanel() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  const rules = gridState(c).rules;
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const set = (patch: Partial<GridRules>) => {
    const err = mutate((cc) => setGridRules(cc, patch));
    if (err) toast(err, 'err');
  };
  return (
    <Panel title="Grid do campeonato">
      <p className="text-sm text-muted">Novas equipes podem chegar por compra, por vagas deixadas ou por expansão do grid, sempre com aprovação da organização. As equipes já inscritas nunca são removidas por estes ajustes.</p>
      <div className="grid grid-cols-2 gap-3 mt-3 text-sm">
        <label>Máximo de equipes
          <select className="input mt-1" value={rules.maxTeams} onChange={(e) => set({ maxTeams: Number(e.target.value) })}>
            {range(GRID_LIMITS.minTeams, GRID_LIMITS.maxTeams).map((n) => <option key={n} value={n}>{n} equipes · {n * 2} pilotos</option>)}
          </select>
        </label>
        <label>Mínimo desejado
          <select className="input mt-1" value={rules.minTeams} onChange={(e) => set({ minTeams: Number(e.target.value) })}>
            {range(GRID_LIMITS.minTeams, rules.maxTeams).map((n) => <option key={n} value={n}>{n} equipes</option>)}
          </select>
        </label>
        <label className="col-span-2">Carros na largada
          <select className="input mt-1" value={String(rules.capacity)} onChange={(e) => set({ capacity: e.target.value === 'circuito' ? 'circuito' : Number(e.target.value) })}>
            <option value="circuito">Conforme o circuito (26; ruas 24)</option>
            {range(20, 34).filter((n) => n % 2 === 0).map((n) => <option key={n} value={n}>{n} carros em todos os circuitos</option>)}
          </select>
        </label>
      </div>
      <p className="text-xs text-muted mt-2">Com mais carros que a capacidade, os mais lentos do Q1 não largam (DNQ) e aparecem no resultado sem pontos.</p>
      <label className="flex items-center gap-2 text-sm cursor-pointer mt-3">
        <input type="checkbox" className="w-5 h-5 accent-[#e10600]" checked={!!rules.frozen} onChange={(e) => set({ frozen: e.target.checked })} />
        Suspender a chegada de novas equipes (o grid segue apenas a história)
      </label>
    </Panel>
  );
}
