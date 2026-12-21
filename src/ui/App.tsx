import { useState } from 'react';
import { useGame, type Screen } from '../store/game';
import { Modal, TeamDot, fmtM } from './components/ui';
import Home from './screens/Home';
import NewCareer from './screens/NewCareer';
import HQ from './screens/HQ';
import Weekend from './screens/Weekend';
import CarScreen from './screens/Car';
import Drivers from './screens/Drivers';
import Staff from './screens/Staff';
import Facilities from './screens/Facilities';
import Finance from './screens/Finance';
import Market from './screens/Market';
import Calendar from './screens/Calendar';
import Standings from './screens/Standings';
import History from './screens/History';
import News from './screens/News';
import Settings from './screens/Settings';
import SeasonEnd from './screens/SeasonEnd';
import Lineups from './screens/Lineups';
import Engines from './screens/Engines';
import GridScreen from './screens/Grid';
import Paddock from './screens/Paddock';
import DriverApp from './driver/DriverApp';
import { useDC } from '../store/driverCareer';
import ArcadeApp from './arcade/ArcadeApp';
import { useArcade } from '../store/arcade';

export function useCareer() {
  useGame((s) => s.rev);
  return useGame((s) => s.career)!;
}

const NAV: { id: Screen; label: string; icon: string }[] = [
  { id: 'hq', label: 'Sede', icon: '🏁' },
  { id: 'weekend', label: 'Fim de semana', icon: '🏎️' },
  { id: 'car', label: 'Carro & P&D', icon: '🔧' },
  { id: 'drivers', label: 'Pilotos', icon: '🪖' },
  { id: 'staff', label: 'Equipe técnica', icon: '👥' },
  { id: 'facilities', label: 'Instalações', icon: '🏭' },
  { id: 'finance', label: 'Finanças', icon: '💰' },
  { id: 'market', label: 'Mercado', icon: '🤝' },
  { id: 'engines', label: 'Motores', icon: '🔩' },
  { id: 'lineups', label: 'Personalizar equipes', icon: '🔀' },
  { id: 'calendar', label: 'Calendário', icon: '📅' },
  { id: 'standings', label: 'Campeonatos', icon: '🏆' },
  { id: 'grid', label: 'Grid & equipes', icon: '🏢' },
  { id: 'history', label: 'Histórico', icon: '📜' },
  { id: 'paddock', label: 'Paddock & imprensa', icon: '🎙️' },
  { id: 'news', label: 'Avisos da equipe', icon: '📰' },
  { id: 'settings', label: 'Salvar & ajustes', icon: '⚙️' },
];
const BOTTOM: Screen[] = ['hq', 'weekend', 'car', 'standings'];

function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="fixed z-[60] top-3 left-1/2 -translate-x-1/2 w-[min(92vw,440px)] space-y-2 pointer-events-none">
      {toasts.map((t) => (
        <div key={t.id} className={`panel px-4 py-3 text-sm shadow-2xl border-l-4 ${t.kind === 'err' ? 'border-l-accent' : t.kind === 'ok' ? 'border-l-[#30d158]' : 'border-l-[#0a84ff]'}`}>{t.text}</div>
      ))}
    </div>
  );
}

function ConfirmDialog() {
  const req = useGame((s) => s.confirmReq);
  if (!req) return null;
  return (
    <Modal open onClose={() => req.resolve(false)} title="Confirmar">
      <p className="text-sm">{req.text}</p>
      <div className="flex justify-end gap-2 mt-4">
        <button className="btn-ghost" onClick={() => req.resolve(false)}>Cancelar</button>
        <button className="btn-primary" onClick={() => req.resolve(true)}>Confirmar</button>
      </div>
    </Modal>
  );
}

function SyncBadge() {
  const sync = useGame((s) => s.sync), msg = useGame((s) => s.syncMsg);
  const map = { idle: ['#8a93a6', 'Não salvo'], saving: ['#ffd60a', 'Salvando…'], saved: ['#30d158', msg || 'Salvo na nuvem'], local: ['#ff9f0a', 'Salvo no aparelho'], error: ['#ff453a', 'Erro ao salvar'] } as const;
  const [c, t] = map[sync];
  return <span className="inline-flex items-center gap-1.5 text-[11px] text-muted" title={msg}><span className={`w-2 h-2 rounded-full ${sync === 'saving' ? 'pulse' : ''}`} style={{ background: c }} /><span className="hidden sm:inline">{t}</span></span>;
}

function Shell({ children }: { children: React.ReactNode }) {
  const career = useCareer();
  const screen = useGame((s) => s.screen), setScreen = useGame((s) => s.setScreen);
  const [menu, setMenu] = useState(false);
  const team = career.teams[career.playerTeamId];
  const go = (s: Screen) => { setScreen(s); setMenu(false); };
  const ev = career.calendar[career.round];
  return (
    <div className="min-h-[100dvh] flex">
      <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-line bg-[#0d1016] sticky top-0 h-[100dvh]">
        <div className="px-4 py-4 border-b border-line">
          <div className="text-[11px] font-black tracking-[.2em] text-accent">F1 MANAGER</div>
          <div className="text-xs text-muted">Historical Era 2010–2021</div>
        </div>
        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {NAV.map((n) => (
            <button key={n.id} onClick={() => go(n.id)} className={`w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${screen === n.id ? 'bg-accent text-white' : 'text-muted hover:text-white hover:bg-panel2'}`}>
              <span className="w-5 text-center">{n.icon}</span>{n.label}
            </button>
          ))}
        </nav>
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-bg/95 backdrop-blur border-b border-line">
          <div className="flex items-center gap-3 px-3 sm:px-5 h-14">
            <TeamDot color={team.color} color2={team.color2} size={16} />
            <div className="min-w-0 flex-1">
              <div className="font-bold leading-tight truncate flex items-center gap-2"><span className="truncate">{team.name}</span>{career.save?.kind === 'alt' && <span className="chip bg-[#bf5af2]/20 text-[#d4a5ff] text-[10px] shrink-0" title={career.save.parentName ? `Criada a partir de "${career.save.parentName}"` : 'Carreira alternativa'}>ALTERNATIVA</span>}</div>
              <div className="text-[11px] text-muted leading-tight truncate">
                {career.year} · {career.phase === 'season' ? `Etapa ${Math.min(career.round + 1, career.calendar.length)}/${career.calendar.length}${ev ? ` · ${ev.gp}` : ''}` : 'Fim de temporada'}
              </div>
            </div>
            <div className="text-right">
              <div className={`num text-sm font-bold ${team.balance < 0 ? 'text-accent-soft' : ''}`}>{fmtM(team.balance)}</div>
              <SyncBadge />
            </div>
          </div>
        </header>
        <main className="flex-1 px-3 sm:px-5 py-4 pb-28 lg:pb-8 max-w-[1500px] w-full mx-auto">{children}</main>
      </div>
      {/* navegação móvel */}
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

export default function App() {
  const career = useGame((s) => s.career);
  const screen = useGame((s) => s.screen);
  const driverMode = useDC((s) => s.open);
  const arcade = useArcade((s) => s.open);
  useGame((s) => s.rev);
  if (arcade) return <><Toasts /><ConfirmDialog /><ArcadeApp /></>; // pilotagem arcade: tela cheia, sem tocar nos saves
  if (driverMode && !career) return <><Toasts /><ConfirmDialog /><DriverApp /></>; // Driver Career: saves e telas próprios
  if (!career) {
    return <><Toasts /><ConfirmDialog />{screen === 'new' ? <NewCareer /> : <Home />}</>;
  }
  const phaseScreen = career.phase !== 'season' && !['history', 'settings', 'standings', 'news', 'finance', 'drivers', 'market', 'staff', 'calendar', 'car', 'facilities', 'weekend', 'engines', 'grid', 'paddock'].includes(screen);
  const view = phaseScreen ? <SeasonEnd /> : (() => {
    switch (screen) {
      case 'weekend': return <Weekend />;
      case 'car': return <CarScreen />;
      case 'drivers': return <Drivers />;
      case 'staff': return <Staff />;
      case 'facilities': return <Facilities />;
      case 'finance': return <Finance />;
      case 'market': return <Market />;
      case 'calendar': return <Calendar />;
      case 'standings': return <Standings />;
      case 'history': return <History />;
      case 'news': return <News />;
      case 'settings': return <Settings />;
      case 'season': return <SeasonEnd />;
      case 'lineups': return <Lineups />;
      case 'engines': return <Engines />;
      case 'grid': return <GridScreen />;
      case 'paddock': return <Paddock />;
      default: return <HQ />;
    }
  })();
  return <><Toasts /><ConfirmDialog /><Shell>{view}</Shell></>;
}
