import { useEffect, useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { REGS, eraName } from '../../data/regulations';
import { SEASONS, YEARS } from '../../data/seasons';
import { engineSpec } from '../../engine/car';
import type { CustomDriverInput } from '../../engine/customDriver';
import { driverRatings } from '../../engine/people';
import type { Difficulty, SimMode } from '../../engine/types';
import { useGame } from '../../store/game';
import { SLOTS, cloudList, listLocal } from '../../store/persist';
import CarSvg from '../components/CarSvg';
import CustomDriverModal from '../components/CustomDriverModal';
import { Rating, fmtM } from '../components/ui';

export default function NewCareer() {
  const setScreen = useGame((s) => s.setScreen), newCareer = useGame((s) => s.newCareer), code = useGame((s) => s.cloudCode), toast = useGame((s) => s.toast);
  const [year, setYear] = useState(2010);
  const [team, setTeam] = useState<string | null>(null);
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('realista');
  const [simMode, setSimMode] = useState<SimMode>('hibrido');
  const [custom, setCustom] = useState<CustomDriverInput | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [used, setUsed] = useState<string[]>([]);
  const [alt, setAlt] = useState(false);
  useEffect(() => {
    (async () => {
      const l = (await listLocal()).map((m) => m.slot);
      let c: string[] = [];
      try { c = (await cloudList(code)).map((m) => m.slot); } catch { /* offline */ }
      setUsed([...new Set([...l, ...c])]);
    })();
  }, [code]);

  const season = SEASONS[year];
  const regs = REGS[year];
  const teams = [...season.teams].map((t) => ({ ...t, car: t.chassisRating * 0.72 + (t.engineOverride ?? engineSpec(year, t.engine)[0]) * 0.28 })).sort((a, b) => b.car - a.car);
  const sel = season.teams.find((t) => t.id === team);

  const start = () => {
    const slot = SLOTS.find((s) => !used.includes(s));
    if (!slot) { toast('Sem espaço livre: apague uma carreira.', 'err'); return; }
    newCareer({ name: name.trim() || `Carreira ${sel!.name} ${year}`, year, teamId: team!, difficulty, simMode, slot, customDriver: custom, alt });
    if (alt) setScreen('lineups');
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-5 py-5 pb-28">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <div className="text-accent text-xs font-black tracking-[.25em]">NOVA CARREIRA</div>
          <h1 className="text-2xl sm:text-3xl font-black">{step === 1 ? 'Escolha a temporada' : step === 2 ? `Escolha a equipe — ${year}` : 'Configurações'}</h1>
        </div>
        <button className="btn-ghost btn-sm" onClick={() => (step === 1 ? setScreen('home') : setStep(step - 1))}>← Voltar</button>
      </div>

      {step === 1 && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {YEARS.map((y) => (
              <button key={y} onClick={() => {
                setYear(y); setTeam(null);
                // a equipe escolhida para o piloto criado pode não existir no outro ano
                if (custom?.teamId && !SEASONS[y].teams.some((t) => t.id === custom.teamId)) setCustom({ ...custom, teamId: null });
              }} className={`panel text-left p-3 transition ${y === year ? 'border-accent ring-1 ring-accent' : 'hover:border-muted'}`}>
                <div className="text-2xl font-black num">{y}</div>
                <div className="text-[11px] text-muted">{eraName(y)} · {SEASONS[y].calendar.length} GPs · {SEASONS[y].teams.length} equipes</div>
              </button>
            ))}
          </div>
          <div className="panel p-4 mt-4 grid md:grid-cols-[1fr_320px] gap-4 items-center">
            <div>
              <h2 className="font-bold text-lg">Regulamento {year}</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {regs.notes.map((n) => <li key={n} className="flex gap-2"><span className="text-accent">▸</span>{n}</li>)}
              </ul>
              <div className="flex flex-wrap gap-2 mt-3 text-xs">
                <span className="chip bg-panel2">{regs.engineLabel}</span>
                <span className="chip bg-panel2">Pneus {regs.tyreSupplier}</span>
                {regs.drs && <span className="chip bg-panel2">DRS</span>}
                {regs.kers && <span className="chip bg-panel2">KERS</span>}
                {regs.ers && <span className="chip bg-panel2">ERS híbrido</span>}
                {regs.vsc && <span className="chip bg-panel2">VSC</span>}
                {regs.halo && <span className="chip bg-panel2">Halo</span>}
                {regs.budgetCap && <span className="chip bg-accent/20 text-accent-soft">Teto US$ {regs.budgetCap} mi</span>}
              </div>
            </div>
            <CarSvg year={year} color="#c8ccce" color2="#e10600" className="w-full" />
          </div>
          <div className="flex justify-end mt-4"><button className="btn-primary px-8" onClick={() => setStep(2)}>Escolher equipe →</button></div>
        </>
      )}

      {step === 2 && (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {teams.map((t, i) => (
              <button key={t.id} onClick={() => setTeam(t.id)} className={`panel text-left p-3 transition overflow-hidden ${team === t.id ? 'border-accent ring-1 ring-accent' : 'hover:border-muted'}`}>
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-8 rounded" style={{ background: t.color }} />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold truncate">{t.name}</div>
                    <div className="text-xs text-muted truncate">{t.chassis} · {t.engineLabel}</div>
                  </div>
                  <span className="text-xs text-muted">#{i + 1}</span>
                </div>
                <CarSvg year={year} teamId={t.id} color={t.color} color2={t.color2} className="w-full my-1" />
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div><div className="text-muted">Carro</div><Rating v={t.car} /></div>
                  <div><div className="text-muted">Orçamento</div><div className="num font-bold">{t.budget}</div></div>
                  <div><div className="text-muted">Prestígio</div><div className="num font-bold">{t.prestige}</div></div>
                </div>
                <div className="mt-2 text-xs text-muted truncate">{t.drivers.map((d) => DRIVERS[d].name).join(' · ')}</div>
                <div className="mt-1 text-[11px]">{i < 3 ? <span className="text-[#30d158]">Candidata ao título</span> : i < 6 ? <span className="text-[#ffd60a]">Pelotão intermediário</span> : <span className="text-[#ff9f0a]">Desafio: fundo do grid</span>}</div>
              </button>
            ))}
          </div>
          <div className="sticky bottom-3 mt-4 flex flex-wrap justify-end gap-2">
            <button className="btn-ghost shadow-2xl" onClick={() => setCustomOpen(true)}>{custom ? `✏️ ${custom.nat} ${custom.name} · ${custom.overall}/${custom.potential}` : '＋ Criar piloto'}</button>
            <button className="btn-primary px-8 shadow-2xl" disabled={!team} onClick={() => setStep(3)}>Continuar →</button>
          </div>
        </>
      )}

      {step === 3 && sel && (
        <div className="grid lg:grid-cols-[1fr_380px] gap-4">
          <div className="panel p-4 space-y-4">
            <label className="block">
              <span className="text-sm text-muted">Nome da carreira</span>
              <input className="input mt-1" maxLength={40} placeholder={`Carreira ${sel.name} ${year}`} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div>
              <div className="text-sm text-muted mb-1">Dificuldade</div>
              <div className="grid grid-cols-3 gap-2">
                {([['facil', 'Fácil', 'Rivais desenvolvem menos; nunca é demitido.'], ['realista', 'Realista', 'Padrão: equilíbrio histórico.'], ['dificil', 'Difícil', 'IA agressiva; diretoria exigente.']] as const).map(([id, l, d]) => (
                  <button key={id} onClick={() => setDifficulty(id)} className={`rounded-lg p-3 text-left border ${difficulty === id ? 'border-accent bg-accent/10' : 'border-line bg-panel2'}`}>
                    <div className="font-bold text-sm">{l}{id === 'realista' && ' ★'}</div><div className="text-[11px] text-muted">{d}</div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-sm text-muted mb-1">Simulação das corridas</div>
              <div className="grid grid-cols-2 gap-2">
                {([['hibrido', 'Híbrida ★', 'Acompanhe a corrida volta a volta e tome as decisões-chave (box, pneus, ritmo, SC, chuva).'], ['rapido', 'Rápida', 'Resultado instantâneo; o engenheiro decide a estratégia.']] as const).map(([id, l, d]) => (
                  <button key={id} onClick={() => setSimMode(id)} className={`rounded-lg p-3 text-left border ${simMode === id ? 'border-accent bg-accent/10' : 'border-line bg-panel2'}`}>
                    <div className="font-bold text-sm">{l}</div><div className="text-[11px] text-muted">{d}</div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-sm text-muted mb-1">Tipo de carreira</div>
              <div className="grid grid-cols-2 gap-2">
                {([[false, 'Principal ★', `Temporada ${year} com as duplas históricas.`], [true, 'Alternativa', 'Universo paralelo: monte livremente as duplas de pilotos de todas as equipes antes do primeiro GP.']] as const).map(([id, l, d]) => (
                  <button key={l} onClick={() => setAlt(id)} className={`rounded-lg p-3 text-left border ${alt === id ? 'border-accent bg-accent/10' : 'border-line bg-panel2'}`}>
                    <div className="font-bold text-sm">{l}</div><div className="text-[11px] text-muted">{d}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="panel p-4">
            <div className="text-xs text-muted">Você vai comandar</div>
            <div className="text-xl font-black">{sel.name}</div>
            <CarSvg year={year} teamId={sel.id} color={sel.color} color2={sel.color2} className="w-full" />
            <div className="text-sm space-y-1">
              <div className="flex justify-between"><span className="text-muted">Chassi</span><span>{sel.chassis}</span></div>
              <div className="flex justify-between"><span className="text-muted">Motor</span><span>{sel.engineLabel}</span></div>
              <div className="flex justify-between"><span className="text-muted">Orçamento anual</span><span className="num">{fmtM(sel.budget)}</span></div>
              {sel.drivers.map((d) => <div key={d} className="flex justify-between"><span className="text-muted">{DRIVERS[d].nat} {DRIVERS[d].name}</span><Rating v={driverRatings(DRIVERS[d], year).overall} /></div>)}
            </div>
            {custom && <div className="mt-3 pt-3 border-t border-line text-sm"><div className="flex justify-between"><span className="text-muted">Piloto criado: {custom.nat} {custom.name}</span><Rating v={custom.overall} /></div><div className="text-xs text-muted">{custom.teamId ? `Reserva da ${season.teams.find((t) => t.id === custom.teamId)?.name}` : 'Livre no mercado'} · potencial {custom.potential}</div></div>}
            <button className="btn-primary w-full mt-4 text-base" onClick={start}>Começar carreira 🏁</button>
          </div>
        </div>
      )}
      {customOpen && (
        <CustomDriverModal year={year} playerTeamId={team} value={custom} onClose={() => setCustomOpen(false)}
          onSave={(d) => { setCustom(d); setCustomOpen(false); }} onRemove={() => { setCustom(null); setCustomOpen(false); }} />
      )}
    </div>
  );
}
