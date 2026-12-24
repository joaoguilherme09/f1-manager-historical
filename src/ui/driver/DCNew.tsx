import { useState } from 'react';
import { feederFormat, seriesName } from '../../data/feeder';
import { chooseTeam, prepareDriverCareer, teamChoices, yearsAvailable } from '../../engine/driverCareer';
import { ATTR_DESC, ATTR_IDS, ATTR_LABEL, CREATION, attrsTotal, defaultAttrs, maxExperienceFor, overallOf } from '../../engine/driverCareer/attributes';
import { NATIONS, validateDriverInput, type DCDriverInput } from '../../engine/driverCareer/driver';
import { HELMET_COLORS, HELMET_DESIGNS } from '../../engine/driverCareer/look';
import type { Difficulty } from '../../engine/types';
import { useGame } from '../../store/game';
import { driverSaves, useDC } from '../../store/driverCareer';
import { Meter, Panel, Rating } from '../components/ui';
import { DriverLine, Helmet } from './components';


/** Criação do piloto (passo 1) e escolha de uma equipe com vaga (passo 2). */
export default function DCNew() {
  const dc = useDC((s) => s.dc);
  useDC((s) => s.rev);
  return dc && dc.phase === 'setup' ? <TeamStep /> : <DriverStep />;
}

function DriverStep() {
  const { setScreen, start } = useDC();
  const toast = useGame((s) => s.toast);
  const years = yearsAvailable();
  const [year, setYear] = useState(years.includes(2017) ? 2017 : years[0]);
  const [difficulty, setDifficulty] = useState<Difficulty>('realista');
  const [name, setName] = useState('');
  const [d, setD] = useState<DCDriverInput>({
    first: '', last: '', nat: '🇧🇷', age: CREATION.startAge, number: 7, look: { helmet: '#ffd400', helmet2: '#00a650', design: 'faixa' }, attrs: defaultAttrs(),
  });
  const set = <K extends keyof DCDriverInput>(k: K, v: DCDriverInput[K]) => setD((x) => ({ ...x, [k]: v }));
  const total = attrsTotal(d.attrs);
  const left = CREATION.budget - total;
  const expMax = maxExperienceFor(d.age);
  /** Troca a idade e, se ela baixar, ajusta a experiência ao novo máximo. */
  const setAge = (age: number) => setD((x) => {
    const cap = Number.isInteger(age) ? maxExperienceFor(age) : x.attrs.experience;
    return { ...x, age, attrs: { ...x.attrs, experience: Math.min(x.attrs.experience, Math.max(CREATION.min, cap)) } };
  });
  const bump = (k: keyof DCDriverInput['attrs'], delta: number) => {
    const v = d.attrs[k] + delta;
    const max = k === 'experience' ? expMax : CREATION.max;
    if (v < CREATION.min || v > max || (delta > 0 && left <= 0)) return;
    set('attrs', { ...d.attrs, [k]: v });
  };
  const err = validateDriverInput(d);
  const create = async () => {
    if (err) { toast(err, 'err'); return; }
    const slot = await driverSaves.freeSlot();
    if (!slot) { toast('Todos os espaços de carreira de piloto estão ocupados.', 'err'); return; }
    start(prepareDriverCareer({ name, year, difficulty, slot, driver: d }));
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <button className="btn-ghost btn-sm mb-3" onClick={() => setScreen('hub')}>← Voltar</button>
      <h1 className="text-3xl font-black">Novo piloto</h1>
      <p className="text-muted text-sm mt-1">Passo 1 de 2 · crie seu piloto. A carreira começa na {seriesName(year)}.</p>
      <div className="grid lg:grid-cols-2 gap-4 mt-4">
        <Panel title="Identidade">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-muted">Nome<input className="input mt-1" maxLength={16} value={d.first} onChange={(e) => set('first', e.target.value)} placeholder="Nome" /></label>
            <label className="text-xs text-muted">Sobrenome<input className="input mt-1" maxLength={16} value={d.last} onChange={(e) => set('last', e.target.value)} placeholder="Sobrenome" /></label>
            <label className="text-xs text-muted">Nacionalidade
              <select className="input mt-1" value={d.nat} onChange={(e) => set('nat', e.target.value)}>
                {NATIONS.map((n) => <option key={n.flag} value={n.flag}>{n.flag} {n.name}</option>)}
              </select>
            </label>
            <label className="text-xs text-muted">Idade ({CREATION.minAge}–{CREATION.maxAge})<input className="input mt-1 num" type="number" min={CREATION.minAge} max={CREATION.maxAge} value={Number.isNaN(d.age) ? '' : d.age} onChange={(e) => setAge(e.target.valueAsNumber)} /></label>
            <label className="text-xs text-muted">Número do carro<input className="input mt-1 num" type="number" min={CREATION.minNumber} max={CREATION.maxNumber} value={d.number} onChange={(e) => set('number', Number(e.target.value))} /></label>
            <label className="text-xs text-muted">Nome da carreira (opcional)<input className="input mt-1" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Minha carreira" /></label>
          </div>
        </Panel>
        <Panel title="Aparência">
          <div className="flex items-start gap-4">
            <Helmet look={d.look} size={88} />
            <div className="flex-1 min-w-0 space-y-3">
              <ColorPicker label="Cor principal" value={d.look.helmet} onPick={(hex) => set('look', { ...d.look, helmet: hex })} />
              <ColorPicker label="Cor secundária" value={d.look.helmet2} onPick={(hex) => set('look', { ...d.look, helmet2: hex })} />
            </div>
          </div>
          <div className="text-xs text-muted mt-4">Desenho do capacete</div>
          <div className="grid grid-cols-4 sm:grid-cols-8 lg:grid-cols-4 xl:grid-cols-8 gap-1.5 mt-1">
            {HELMET_DESIGNS.map((x) => (
              <button key={x.id} type="button" title={x.label} aria-pressed={d.look.design === x.id} onClick={() => set('look', { ...d.look, design: x.id })}
                className={`rounded-lg p-1 flex flex-col items-center gap-0.5 border ${d.look.design === x.id ? 'border-accent bg-accent/15' : 'border-line bg-panel2'}`}>
                <Helmet look={{ ...d.look, design: x.id }} size={34} />
                <span className={`text-[10px] leading-tight truncate max-w-full ${d.look.design === x.id ? 'text-white' : 'text-muted'}`}>{x.label}</span>
              </button>
            ))}
          </div>
        </Panel>
        <Panel title="Atributos iniciais" right={<span className={`num text-[12px] normal-case ${left < 0 ? 'text-accent-soft' : ''}`}>{left} pontos livres</span>}>
          <div className="space-y-3">
            {ATTR_IDS.map((k) => (
              <div key={k} className="flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold">{ATTR_LABEL[k]}</div>
                  <div className="text-[11px] text-muted truncate">{ATTR_DESC[k]}{k === 'experience' ? ` (máx. ${expMax} aos ${d.age} anos)` : ''}</div>
                </div>
                <button className="btn-ghost btn-sm w-9" onClick={() => bump(k, -1)} aria-label="Diminuir">−</button>
                <span className="w-8 text-center"><Rating v={d.attrs[k]} /></span>
                <button className="btn-ghost btn-sm w-9" onClick={() => bump(k, 1)} aria-label="Aumentar">+</button>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted mt-3">Cada atributo fica entre {CREATION.min} e {CREATION.max}. Geral: <b className="num">{overallOf(d.attrs).toFixed(1)}</b> — um piloto em formação; a evolução vem com as corridas.</p>
        </Panel>
        <Panel title="Temporada e dificuldade">
          <label className="text-xs text-muted">Temporada inicial
            <select className="input mt-1" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{y} · {seriesName(y)}</option>)}
            </select>
          </label>
          <div className="flex gap-1 mt-3">
            {(['facil', 'realista', 'dificil'] as Difficulty[]).map((x) => <button key={x} className={`btn-sm btn flex-1 ${difficulty === x ? 'bg-accent text-white' : 'bg-panel2 text-muted border border-line'}`} onClick={() => setDifficulty(x)}>{x === 'facil' ? 'Fácil' : x === 'realista' ? 'Realista' : 'Difícil'}</button>)}
          </div>
          <p className="text-xs text-muted mt-3">{feederFormat(year).note}</p>
          <p className="text-xs text-muted mt-2">A F1 desta carreira é o mesmo campeonato do Team Management (equipes, pilotos e simulação de {year} em diante, até 2021).</p>
        </Panel>
      </div>
      {err && <p className="text-sm text-accent-soft mt-3">{err}</p>}
      <button className="btn-primary w-full sm:w-auto mt-4 px-8" disabled={!!err} onClick={create}>Criar piloto e escolher equipe →</button>
    </div>
  );
}

/** Paleta de cores prontas para o capacete. */
function ColorPicker({ label, value, onPick }: { label: string; value: string; onPick: (hex: string) => void }) {
  const current = HELMET_COLORS.find((c) => c.hex === value);
  return (
    <div>
      <div className="text-xs text-muted">{label}{current ? `: ${current.label}` : ''}</div>
      <div className="grid grid-cols-8 gap-1.5 mt-1">
        {HELMET_COLORS.map((c) => (
          <button key={c.hex} type="button" title={c.label} aria-label={c.label} aria-pressed={c.hex === value} onClick={() => onPick(c.hex)}
            className={`h-6 rounded-md border ${c.hex === value ? 'ring-2 ring-accent ring-offset-1 ring-offset-panel border-white' : 'border-line'}`}
            style={{ background: c.hex }} />
        ))}
      </div>
    </div>
  );
}

function TeamStep() {
  const dc = useDC((s) => s.dc)!;
  const { mutate, saveNow, setScreen } = useDC();
  const toast = useGame((s) => s.toast);
  const teams = teamChoices(dc);
  const pick = async (teamId: string) => {
    const err = mutate((c) => chooseTeam(c, teamId));
    if (err) { toast(err, 'err'); return; }
    try { await saveNow(); } catch (e) { toast((e as Error).message, 'err'); }
    toast('Contrato assinado! Boa temporada.', 'ok');
    setScreen('dashboard');
  };
  const back = () => useDC.setState({ dc: null, screen: 'new' });
  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <button className="btn-ghost btn-sm mb-3" onClick={back}>← Refazer piloto</button>
      <h1 className="text-3xl font-black">Escolha sua equipe</h1>
      <p className="text-muted text-sm mt-1">Passo 2 de 2 · {seriesName(dc.year)} {dc.year}. Só equipes com vaga livre podem contratar: nenhum piloto com contrato perde o lugar.</p>
      <p className="text-[11px] text-muted mt-1">Grid simulado: equipes da época com força estimada pelo jogo; pilotos da base de dados que ainda não chegaram à F1 e nomes fictícios. Não reproduz o grid oficial.</p>
      <div className="grid md:grid-cols-2 gap-3 mt-4">
        {teams.map((t) => (
          <div key={t.teamId} className={`panel p-4 ${t.free ? '' : 'opacity-60'}`}>
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-8 rounded" style={{ background: t.color }} />
              <div className="min-w-0 flex-1">
                <div className="font-bold truncate">{t.nat} {t.name}</div>
                <div className="text-[11px] text-muted">Desempenho estimado: {t.expected}º de {teams.length} · Temporada anterior: {t.lastPos ? `${t.lastPos}º` : 'sem dado cadastrado'}</div>
              </div>
              {t.free ? <span className="chip bg-[#30d158]/15 text-[#30d158]">{t.free} vaga</span> : <span className="chip bg-panel2 text-muted">completa</span>}
            </div>
            <div className="mt-3"><Meter label="Competitividade do carro" value={t.competitiveness} color={t.color === '#f2f2f2' ? '#9aa0a6' : t.color} /></div>
            <div className="mt-3 space-y-1.5">
              {t.drivers.map((x) => <DriverLine key={x.id} id={x.id} rating={x.overall} />)}
              {Array.from({ length: t.free }, (_, i) => <div key={i} className="rounded-lg px-3 py-2 border border-dashed border-line text-sm text-muted">Vaga livre</div>)}
            </div>
            <button className="btn-primary w-full mt-3" disabled={!t.free} onClick={() => pick(t.teamId)}>{t.free ? 'Assinar com esta equipe' : 'Sem vaga'}</button>
          </div>
        ))}
      </div>
    </div>
  );
}
