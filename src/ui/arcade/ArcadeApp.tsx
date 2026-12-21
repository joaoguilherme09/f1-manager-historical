import { useArcade } from '../../store/arcade';
import { Tabs } from '../components/ui';
import ArcadeDrive from './ArcadeDrive';
import ArcadeHistory from './ArcadeHistory';
import ArcadeSetup from './ArcadeSetup';
import ArcadeSummary from './ArcadeSummary';

/** Modo de pilotagem arcade 2D (Etapas 1–3): treino livre com um carro, sem adversários. */
export default function ArcadeApp() {
  const screen = useArcade((s) => s.screen), setScreen = useArcade((s) => s.setScreen);
  const exit = useArcade((s) => s.exit), done = useArcade((s) => s.done), launch = useArcade((s) => s.launch), start = useArcade((s) => s.start);
  const summary = useArcade((s) => s.summary), career = useArcade((s) => s.career);
  if (screen === 'drive' && launch) return <ArcadeDrive onDone={done} />;
  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-30 bg-bg/95 backdrop-blur border-b border-line">
        <div className="max-w-6xl mx-auto flex items-center gap-3 px-3 sm:px-5 h-14">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-black tracking-[.2em] text-accent">PILOTAGEM ARCADE 2D</div>
            <div className="text-xs text-muted truncate">Treino livre · protótipo (Etapas 1–3) · sem adversários</div>
          </div>
          <button className="btn-ghost btn-sm" onClick={exit}>{career ? 'Voltar à carreira' : 'Sair'}</button>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-3 sm:px-5 py-4 space-y-4">
        {screen !== 'summary' && <Tabs tabs={[{ id: 'setup', label: 'Novo treino' }, { id: 'history', label: 'Histórico e recordes' }]} value={screen === 'history' ? 'history' : 'setup'} onChange={(v) => setScreen(v)} />}
        {screen === 'summary' && summary ? (
          <ArcadeSummary sum={summary} onSetup={() => setScreen('setup')} onAgain={() => launch && start({ setup: { ...launch.setup, seed: undefined }, overrides: launch.overrides })} />
        ) : screen === 'history' ? <ArcadeHistory /> : <ArcadeSetup />}
      </main>
    </div>
  );
}
