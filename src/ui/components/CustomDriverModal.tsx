import { useState } from 'react';
import { SEASONS } from '../../data/seasons';
import { CUSTOM_LIMITS as L, validateCustomDriver, type CustomDriverInput } from '../../engine/customDriver';
import { Modal } from './ui';

const NATS: [string, string][] = [
  ['🇧🇷', 'Brasil'], ['🇩🇪', 'Alemanha'], ['🇦🇷', 'Argentina'], ['🇦🇺', 'Austrália'], ['🇦🇹', 'Áustria'], ['🇧🇪', 'Bélgica'],
  ['🇨🇦', 'Canadá'], ['🇨🇳', 'China'], ['🇩🇰', 'Dinamarca'], ['🇪🇸', 'Espanha'], ['🇺🇸', 'Estados Unidos'], ['🇫🇮', 'Finlândia'],
  ['🇫🇷', 'França'], ['🇳🇱', 'Holanda'], ['🇮🇳', 'Índia'], ['🇮🇹', 'Itália'], ['🇯🇵', 'Japão'], ['🇲🇽', 'México'], ['🇲🇨', 'Mônaco'],
  ['🇳🇿', 'Nova Zelândia'], ['🇵🇱', 'Polônia'], ['🇵🇹', 'Portugal'], ['🇬🇧', 'Reino Unido'], ['🇷🇺', 'Rússia'], ['🇨🇭', 'Suíça'], ['🇻🇪', 'Venezuela'],
];

/** Formulário de criação de piloto. Monte apenas quando aberto: o estado inicial vem de `value`. */
export default function CustomDriverModal({ year, playerTeamId, value, onSave, onRemove, onClose }: {
  year: number; playerTeamId: string | null; value: CustomDriverInput | null;
  onSave: (d: CustomDriverInput) => void; onRemove: () => void; onClose: () => void;
}) {
  const [d, setD] = useState<CustomDriverInput>(value ?? { name: '', nat: '🇧🇷', age: 20, overall: 75, potential: 88, teamId: playerTeamId });
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<CustomDriverInput>) => { setErr(null); setD({ ...d, ...p }); };
  const save = () => {
    const e = validateCustomDriver(d);
    if (e) setErr(e); else onSave({ ...d, name: d.name.trim() });
  };
  const slider = (label: string, v: number, min: number, max: number, on: (n: number) => void) => (
    <label className="block text-sm">{label}: <b className="num">{v}</b>
      <input type="range" min={min} max={max} step={1} value={v} onChange={(e) => on(Number(e.target.value))} className="w-full accent-[#e10600] h-8" />
    </label>
  );
  return (
    <Modal open onClose={onClose} title={value ? 'Editar piloto' : 'Criar piloto'}>
      <div className="space-y-3">
        <label className="block text-sm">Nome
          <input className="input mt-1" autoFocus maxLength={30} placeholder="Nome e sobrenome" value={d.name} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label className="block text-sm">Nacionalidade
          <select className="input mt-1" value={d.nat} onChange={(e) => set({ nat: e.target.value })}>
            {NATS.map(([f, n]) => <option key={n} value={f}>{f} {n}</option>)}
          </select>
        </label>
        {slider('Idade', d.age, L.minAge, L.maxAge, (age) => set({ age }))}
        {slider('Overall', d.overall, L.minRating, L.maxRating, (overall) => set({ overall, potential: Math.max(overall, d.potential) }))}
        {slider('Potencial', d.potential, L.minRating, L.maxRating, (p) => set({ potential: Math.max(p, d.overall) }))}
        <p className="text-xs text-muted">O overall cresce ano a ano até o potencial, por volta dos 28 anos (ou em 3 temporadas, se começar mais velho), e cai depois dos 33.</p>
        <label className="block text-sm">Onde começa
          <select className="input mt-1" value={d.teamId ?? ''} onChange={(e) => set({ teamId: e.target.value || null })}>
            <option value="">Livre no mercado</option>
            {SEASONS[year].teams.map((t) => <option key={t.id} value={t.id}>Piloto reserva · {t.name}{t.id === playerTeamId ? ' (sua equipe)' : ''}</option>)}
          </select>
        </label>
        {err && <p className="text-sm text-accent-soft" role="alert">{err}</p>}
        <div className="flex justify-end gap-2">
          {value && <button className="btn-ghost text-accent-soft mr-auto" onClick={onRemove}>Remover</button>}
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={save}>Salvar piloto</button>
        </div>
      </div>
    </Modal>
  );
}
