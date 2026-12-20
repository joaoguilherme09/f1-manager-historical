import { useState } from 'react';
import { nextEvent } from '../../engine/driverCareer';
import { fullName } from '../../engine/driverCareer/driver';
import { useDC, type DCScreen } from '../../store/driverCareer';
import { Helmet, useDCareer } from './components';
import DCHub from './DCHub';
import DCNew from './DCNew';
import DCDashboard from './DCDashboard';
import DCDriver from './DCDriver';
import DCTeam from './DCTeam';
import DCCalendar from './DCCalendar';
import DCRace from './DCRace';
import DCStandings from './DCStandings';
import DCStats from './DCStats';
import DCHistory from './DCHistory';
import DCEvolution from './DCEvolution';
import DCOffers from './DCOffers';
import DCSettings from './DCSettings';

const NAV: { id: DCScreen; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Temporada', icon: '🏁' },
  { id: 'driver', label: 'Meu Piloto', icon: '🪖' },
  { id: 'team', label: 'Minha Equipe', icon: '🏎️' },
  { id: 'calendar', label: 'Calendário', icon: '📅' },
  { id: 'race', label: 'Próxima Corrida', icon: '🚦' },
  { id: 'standings', label: 'Classificação', icon: '🏆' },
  { id: 'stats', label: 'Estatísticas', icon: '📊' },
  { id: 'history', label: 'Histórico', icon: '📜' },
  { id: 'evolution', label: 'Evolução', icon: '📈' },
  { id: 'offers', label: 'Propostas e contratos', icon: '🤝' },
  { id: 'settings', label: 'Salvar & sair', icon: '⚙️' },
];
const BOTTOM: DCScreen[] = ['dashboard', 'race', 'standings', 'offers'];

function Shell({ children }: { children: React.ReactNode }) {
  const dc = useDCareer();
  const screen = useDC((s) => s.screen), setScreen = useDC((s) => s.setScreen), saving = useDC((s) => s.saving);
  const [menu, setMenu] = useState(false);
  const go = (s: DCScreen) => { setScreen(s); setMenu(false); };
  const ev = nextEvent(dc);
  const pending = dc.phase === 'seasonEnd';
  return (
    <div className="min-h-[100dvh] flex">
      <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-line bg-[#0d1016] sticky top-0 h-[100dvh]">
        <div className="px-4 py-4 border-b border-line">
          <div className="text-[11px] font-black tracking-[.2em] text-accent">DRIVER CAREER</div>
          <div className="text-xs text-muted">Modo Carreira de Piloto</div>
        </div>
        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {NAV.map((n) => (
            <button key={n.id} onClick={() => go(n.id)} className={`w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${screen === n.id ? 'bg-accent text-white' : 'text-muted hover:text-white hover:bg-panel2'}`}>
              <span className="w-5 text-center">{n.icon}</span>{n.label}{n.id === 'offers' && pending ? <span className="ml-auto w-2 h-2 rounded-full bg-accent pulse" /> : null}
            </button>
          ))}
        </nav>
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-bg/95 backdrop-blur border-b border-line">
          <div className="flex items-center gap-3 px-3 sm:px-5 h-14">
            <Helmet look={dc.player.look} size={30} />
            <div className="min-w-0 flex-1">
              <div className="font-bold leading-tight truncate">{dc.player.nat} {fullName(dc.player)} <span className="num text-muted">#{dc.player.number}</span></div>
              <div className="text-[11px] text-muted leading-tight truncate">{dc.year} · {dc.contract?.teamName} · {dc.phase === 'season' && ev ? `Etapa ${ev.round + 1}/${ev.total} · ${ev.gp}` : dc.phase === 'finished' ? 'Carreira concluída' : 'Fim de temporada'}</div>
            </div>
            <span className="text-[11px] text-muted">{saving ? 'Salvando…' : 'Salvo no aparelho'}</span>
          </div>
        </header>
        <main className="flex-1 px-3 sm:px-5 py-4 pb-28 lg:pb-8 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0d1016]/95 backdrop-blur border-t border-line safe-bottom">
        <div className="grid grid-cols-5">
          {BOTTOM.map((id) => { const n = NAV.find((x) => x.id === id)!; return (
            <button key={id} onClick={() => go(id)} className={`flex flex-col items-center py-2 text-[11px] font-semibold min-h-[56px] ${screen === id ? 'text-accent-soft' : 'text-muted'}`}>
              <span className="text-lg leading-none mb-0.5">{n.icon}</span>{n.label.split(' ')[0]}
            </button>); })}
          <button onClick={() => setMenu(true)} className={`flex flex-col items-center py-2 text-[11px] font-semibold min-h-[56px] ${menu ? 'text-accent-soft' : 'text-muted'}`}><span className="text-lg leading-none mb-0.5">☰</span>Menu</button>
        </div>
      </nav>
      {menu && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/70" onClick={() => setMenu(false)}>
          <div className="absolute bottom-0 inset-x-0 panel rounded-b-none p-3 safe-bottom" onClick={(e) => e.stopPropagation()}>
            <div className="grid grid-cols-3 gap-2">
              {NAV.map((n) => (
                <button key={n.id} onClick={() => go(n.id)} className={`flex flex-col items-center justify-center gap-1 rounded-lg py-3 text-xs font-semibold min-h-[72px] ${screen === n.id ? 'bg-accent' : 'bg-panel2'}`}>
                  <span className="text-xl">{n.icon}</span>{n.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Raiz do Driver Career: menu de saves, criação e as telas da carreira. */
export default function DriverApp() {
  const dc = useDC((s) => s.dc);
  const screen = useDC((s) => s.screen);
  useDC((s) => s.rev);
  if (!dc) return screen === 'new' ? <DCNew /> : <DCHub />;
  if (dc.phase === 'setup') return <DCNew />;
  const view = (() => {
    switch (screen) {
      case 'driver': return <DCDriver />;
      case 'team': return <DCTeam />;
      case 'calendar': return <DCCalendar />;
      case 'race': return <DCRace />;
      case 'standings': return <DCStandings />;
      case 'stats': return <DCStats />;
      case 'history': return <DCHistory />;
      case 'evolution': return <DCEvolution />;
      case 'offers': return <DCOffers />;
      case 'settings': return <DCSettings />;
      default: return <DCDashboard />;
    }
  })();
  return <Shell>{view}</Shell>;
}
