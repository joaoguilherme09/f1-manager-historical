import { type ArcadeSession, planService, releaseCar } from '../../engine/arcade';
import type { Compound } from '../../engine/types';
import { Tyre } from '../components/ui';

/** Painel do box: pneus, combustível, aguardar ou liberar. Aparece com o carro parado na vaga. */
export default function PitPanel({ S, onChange }: { S: ArcadeSession; onChange: () => void }) {
  const p = S.pit;
  if (p.phase !== 'hold' && p.phase !== 'service') return null;
  const garage = S.phase === 'garage';
  const plan = p.service;
  const set = (sv: Parameters<typeof planService>[1]) => { planService(S, sv); onChange(); };
  const fuelTarget = plan.fuelTo ?? Math.round(S.car.fuel);
  const tyreLeft = Math.round(100 - S.damage.tyres.wear);
  return (
    <div className="absolute right-2 bottom-24 sm:bottom-4 w-[min(92vw,330px)] panel p-3 space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <b>{garage ? 'Garagem' : p.phase === 'service' ? 'Box: serviço em andamento' : 'Box: serviço concluído'}</b>
        {p.phase === 'service' && <span className="num text-xs text-muted">{Math.max(0, p.serviceLeft).toFixed(1)} s</span>}
      </div>
      {p.phase === 'service' && <div className="h-1.5 rounded bg-panel2 overflow-hidden"><div className="h-full bg-accent" style={{ width: `${Math.round((1 - Math.max(0, p.serviceLeft) / Math.max(0.1, p.serviceTotal)) * 100)}%` }} /></div>}
      <div>
        <div className="text-xs text-muted mb-1">Pneus (atuais: {S.tyres.regs.compoundNames[S.compound]}, vida {tyreLeft}%)</div>
        <div className="flex flex-wrap gap-1.5">
          {S.tyres.compounds.map((c: Compound) => (
            <button key={c} onClick={() => set({ compound: plan.compound === c && p.phase === 'service' ? null : c })} className={`rounded-lg px-2 py-1 border flex items-center gap-1.5 ${plan.compound === c ? 'border-accent bg-accent/15' : 'border-line bg-panel2'}`} title={S.tyres.regs.compoundNames[c]}>
              <Tyre c={c} regs={S.tyres.regs} size={22} />
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted mt-1">{garage || p.phase === 'hold' ? 'Na garagem, a troca é imediata.' : plan.compound ? 'Jogo novo (rodas e pneus).' : 'Mantendo os pneus atuais.'}</p>
      </div>
      <div>
        <div className="text-xs text-muted mb-1 flex justify-between"><span>Combustível</span><span className="num">{S.car.fuel.toFixed(1)} → {fuelTarget} kg</span></div>
        <input type="range" min={5} max={110} step={1} value={fuelTarget} onChange={(e) => set({ fuelTo: Number(e.target.value) })} className="w-full" />
      </div>
      <p className="text-[11px] text-muted">Reparos e troca de peças chegam com a Etapa 4 (estoque, produção e logística).</p>
      <div className="flex gap-2">
        {p.phase === 'service' && <button className={`btn-ghost flex-1 ${p.wait ? 'border-accent' : ''}`} onClick={() => { p.wait = !p.wait; onChange(); }}>{p.wait ? 'Vai aguardar' : 'Aguardar'}</button>}
        {p.phase === 'hold' && <button className="btn-primary flex-1" disabled={!!S.retired} onClick={() => { releaseCar(S); onChange(); }}>{garage ? 'Sair para a pista (W)' : 'Liberar (W)'}</button>}
      </div>
    </div>
  );
}
