import { exportDC } from '../../engine/driverCareer/saves';
import { useGame } from '../../store/game';
import { useDC } from '../../store/driverCareer';
import { PageTitle, Panel } from '../components/ui';
import { useDCareer } from './components';

/** Salvar & sair: save manual, backup em JSON e volta ao menu do modo. */
export default function DCSettings() {
  const dc = useDCareer();
  const { saveNow, quit, exit, saving } = useDC();
  const toast = useGame((s) => s.toast);
  const save = async () => { try { await saveNow(); toast('Carreira salva.', 'ok'); } catch (e) { toast((e as Error).message, 'err'); } };
  const backup = () => {
    const blob = new Blob([exportDC(dc)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `driver-career-${dc.player.last.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${dc.year}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div>
      <PageTitle title="Salvar & sair" sub={`"${dc.name}" · espaço ${dc.slot}`} />
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Salvamento">
          <p className="text-sm text-muted">A carreira é salva automaticamente neste aparelho depois de cada sessão, num espaço só dela (independente do Team Management e das outras carreiras de piloto).</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <button className="btn-primary" disabled={saving} onClick={save}>{saving ? 'Salvando…' : 'Salvar agora'}</button>
            <button className="btn-ghost" onClick={backup}>Exportar backup (.json)</button>
          </div>
        </Panel>
        <Panel title="Sair">
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={() => void quit()}>Carreiras de piloto</button>
            <button className="btn-ghost" onClick={exit}>Menu principal</button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
