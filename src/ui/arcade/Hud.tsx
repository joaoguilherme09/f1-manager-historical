import { type CSSProperties, useEffect, useRef, useState } from 'react';
import {
  type ArcadeSession, type HudConfig, type HudWidget, type HudZone, type Severity, COMPONENTS, HUD_ZONES, SEVERITY_NAME, damageSummary, fmtDelta, fmtLap,
  idealLap, integrity, kmh, recent, tyreGripOf, widgetMode, widgetsIn, worstSeverity,
} from '../../engine/arcade';
import { Tyre } from '../components/ui';
import { type HudLayout, hudLayout } from './hudLayout';
import { drawMinimap } from './render';

export const SEV_COLOR: Record<Severity, string> = { ok: '#30d158', leve: '#a3e635', moderada: '#ffd60a', grave: '#ff9f0a', critica: '#ff453a' };
const FLAG: Record<ArcadeSession['flag'], [string, string]> = {
  green: ['#30d158', 'Pista livre'], yellow: ['#ffd60a', 'Bandeira amarela'], red: ['#ff453a', 'Bandeira vermelha'],
  chequered: ['#f5f5f5', 'Bandeira quadriculada'], blackOrange: ['#ff9f0a', 'Preta e laranja: box obrigatório'],
};

const box = 'rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 px-3 py-2 text-white pointer-events-auto';
const fmtClock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

/** Velocidade e marcha em destaque (centro inferior), com o giro e o limitador dos boxes. */
function Speed({ S, big }: { S: ArcadeSession; big: boolean }) {
  const car = S.car, sp = S.spec;
  const rpm = (car.rpm - sp.rpmIdle) / (sp.rpmMax - sp.rpmIdle);
  return (
    <div className={`${box} ${big ? 'px-4' : ''}`}>
      <div className="flex items-end justify-center gap-4">
        <div className="text-right"><div className={`num font-black leading-none ${big ? 'text-5xl' : 'text-3xl'}`}>{Math.round(kmh(car))}</div><div className="text-[10px] text-white/60">km/h</div></div>
        <div className="text-center"><div className={`num font-black leading-none text-[#ffd60a] ${big ? 'text-5xl' : 'text-3xl'}`}>{car.reverse ? 'R' : car.gear}</div><div className="text-[10px] text-white/60">{S.setup.gearMode === 'auto' ? 'AUTO' : 'MANUAL'}</div></div>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <div className={`h-1.5 rounded bg-white/10 overflow-hidden ${big ? 'w-44' : 'w-28'}`}><div className="h-full" style={{ width: `${Math.min(100, rpm * 100)}%`, background: rpm > 0.93 ? '#ff453a' : rpm > 0.8 ? '#ffd60a' : '#30d158' }} /></div>
        {car.limiter && <span className="chip bg-[#0a84ff] text-white text-[10px] whitespace-nowrap">LIM {S.circuit.pit.limitKmh}</span>}
      </div>
    </div>
  );
}

function Timing({ S, row }: { S: ArcadeSession; row: boolean }) {
  const t = S.timing;
  const cur = t.running ? S.clock - t.lapStart : null;
  const last = [...t.laps].reverse().find((l) => !l.out);
  const ideal = idealLap(t);
  const sectorColor = (i: number, v: number | undefined) => {
    if (v === undefined) return 'text-white/40';
    const b = t.bestSectors[i];
    return b !== null && Math.abs(v - b) < 1e-6 ? 'text-[#bf5af2]' : 'text-white';
  };
  const label = t.out ? 'Volta de saída' : t.valid ? 'Volta atual' : `Volta anulada (${t.reason})`;
  const current = <div className={`num text-2xl font-black leading-tight ${t.valid && !t.out ? '' : 'text-white/50 line-through decoration-[#ff453a]'}`}>{fmtLap(cur)}</div>;
  const sectors = [0, 1, 2].map((i) => <span key={i} className={sectorColor(i, t.current[i])}>S{i + 1} {t.current[i] !== undefined ? t.current[i].toFixed(2) : '—'}</span>);
  if (row) {
    // faixa do topo: tempo atual grande, setores e melhor/última lado a lado
    return (
      <div className={`${box} flex items-center gap-4 py-1.5`}>
        <div><div className="text-[10px] uppercase tracking-wider text-white/60 whitespace-nowrap">{label}</div>{current}</div>
        <div className="flex flex-col text-[11px] num leading-tight">{sectors}</div>
        <div className="grid grid-cols-[auto_auto] gap-x-2 text-[11px] leading-tight">
          <span className="text-white/60">Melhor</span><span className="num text-[#bf5af2] font-bold">{fmtLap(t.best)}</span>
          <span className="text-white/60">Última</span><span className="num">{last ? fmtLap(last.time) : '—'}{last && t.best && last.valid ? <span className="text-white/50"> {fmtDelta(last.time - t.best)}</span> : null}</span>
          <span className="text-white/60">Ideal</span><span className="num">{fmtLap(ideal)}</span>
        </div>
      </div>
    );
  }
  return (
    <div className={box}>
      <div className="text-[10px] uppercase tracking-wider text-white/60">{label}</div>
      {current}
      <div className="grid grid-cols-3 gap-1 text-[11px] num mt-1">{sectors}</div>
      <div className="text-[11px] mt-1 grid grid-cols-2 gap-x-3">
        <span className="text-white/60">Melhor</span><span className="num text-[#bf5af2] text-right">{fmtLap(t.best)}</span>
        <span className="text-white/60">Última</span><span className="num text-right">{last ? fmtLap(last.time) : '—'}{last && t.best && last.valid ? <span className="text-white/50"> {fmtDelta(last.time - t.best)}</span> : null}</span>
        <span className="text-white/60">Ideal</span><span className="num text-right">{fmtLap(ideal)}</span>
      </div>
    </div>
  );
}

function Lap({ S }: { S: ArcadeSession }) {
  const done = S.timing.laps.filter((l) => !l.out).length;
  return (
    <div className={`${box} py-1.5`}>
      <div className="flex gap-4 text-sm">
        <div><div className="text-[10px] text-white/60 uppercase">Volta</div><div className="num font-bold text-lg">{done + (S.timing.running ? 1 : 0)}</div></div>
        <div><div className="text-[10px] text-white/60 uppercase">Restante</div><div className="num font-bold text-lg">{fmtClock(S.duration - S.clock)}</div></div>
        <div><div className="text-[10px] text-white/60 uppercase">Posição</div><div className="num font-bold text-lg" title="Treino livre sem adversários na pista">—</div></div>
      </div>
    </div>
  );
}

function Tyres({ S }: { S: ArcadeSession }) {
  const t = S.damage.tyres;
  const left = Math.round(Math.max(0, 100 - t.wear));
  const grip = tyreGripOf(S);
  return (
    <div className={`${box} flex items-center gap-3`}>
      <Tyre c={S.compound} regs={S.tyres.regs} size={30} />
      <div className="text-xs">
        <div className="font-bold">{S.tyres.regs.compoundNames[S.compound]}</div>
        <div className="text-white/70">Vida {left}% · aderência {Math.round(grip * 100)}%</div>
        {(t.failed || t.damage >= 60) && <div className="text-[#ff453a] font-bold">FURADO</div>}
      </div>
    </div>
  );
}

function Fuel({ S }: { S: ArcadeSession }) {
  const perLap = (S.spec.fuelPerKm * S.circuit.length) / 1000;
  return (
    <div className={box}>
      <div className="text-[10px] text-white/60 uppercase">Combustível</div>
      <div className="num font-bold">{S.car.fuel.toFixed(1)} kg <span className="text-white/60 text-xs">≈ {(S.car.fuel / perLap).toFixed(1)} voltas</span></div>
    </div>
  );
}

function Hybrid({ S }: { S: ArcadeSession }) {
  const sp = S.spec, car = S.car;
  const ers = sp.hybrid === 'ers';
  const store = ers ? car.energy / sp.hybridEnergy : Math.max(0, 1 - car.deployLap / sp.hybridEnergy);
  return (
    <div className={box}>
      <div className="flex justify-between text-[10px] text-white/60 uppercase"><span>{ers ? 'ERS (bateria)' : 'KERS (volta)'}</span>{car.boosting && <span className="text-[#30d158] font-bold">ATIVO</span>}</div>
      <div className="h-2 rounded bg-white/10 overflow-hidden w-36 mt-1"><div className="h-full bg-[#0a84ff]" style={{ width: `${Math.round(store * 100)}%` }} /></div>
      {ers && <div className="text-[10px] text-white/60 mt-0.5 num">Uso na volta {(car.deployLap / 1e6).toFixed(1)}/4.0 MJ</div>}
    </div>
  );
}

function Drs({ S, allowed }: { S: ArcadeSession; allowed: boolean }) {
  const open = S.car.drsOpen;
  return <div className={`${box} text-center font-black tracking-widest ${open ? 'bg-[#30d158]/80 text-black' : allowed ? 'text-[#30d158]' : 'text-white/30'}`}>DRS{S.spec.drsFree ? <span className="block text-[9px] font-semibold tracking-normal opacity-70">livre no treino</span> : null}</div>;
}

/** Integridade por componente; em telas pequenas, só os mais gastos/danificados. */
function Components({ S, few }: { S: ArcadeSession; few?: boolean }) {
  const all = damageSummary(S.damage);
  const rows = few ? [...all].sort((a, b) => a.integrity - b.integrity).slice(0, 5) : all;
  return (
    <div className={`${box} w-full`}>
      <div className="text-[10px] text-white/60 uppercase mb-1">Integridade{few ? ' (mais afetados)' : ''}</div>
      <div className="space-y-0.5">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-1.5 text-[11px]" title={`Desgaste ${r.wear}% · danos ${r.damage}%`}>
            <span className="flex-1 truncate">{r.name}</span>
            <span className="w-14 h-1.5 rounded bg-white/10 overflow-hidden"><span className="block h-full" style={{ width: `${r.integrity}%`, background: SEV_COLOR[r.severity] }} /></span>
            <span className="num w-8 text-right" style={{ color: SEV_COLOR[r.severity] }}>{r.failed ? 'X' : `${r.integrity}%`}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Damage({ S, compact }: { S: ArcadeSession; compact: boolean }) {
  const worst = worstSeverity(S.damage);
  const failed = COMPONENTS.filter((c) => S.damage[c.id].failed || integrity(S.damage[c.id]) < 15).map((c) => c.name);
  if (compact && worst !== 'grave' && worst !== 'critica' && !S.mustPit) return null;
  return (
    <div className={box} style={{ borderColor: SEV_COLOR[worst] }}>
      <div className="text-[10px] text-white/60 uppercase">Danos</div>
      <div className="font-bold text-sm" style={{ color: SEV_COLOR[worst] }}>{SEVERITY_NAME[worst]}</div>
      {failed.length > 0 && <div className="text-[11px] text-[#ff453a]">{failed.join(', ')}</div>}
      {S.mustPit && <div className="text-[11px] font-bold text-[#ff9f0a] mt-0.5">BOX OBRIGATÓRIO — {S.mustPit}</div>}
    </div>
  );
}

function Penalties({ S, compact }: { S: ArcadeSession; compact: boolean }) {
  const p = S.penalties;
  if (compact && !p.length) return null;
  const fines = p.reduce((a, x) => a + (x.amount ?? 0), 0);
  return (
    <div className={box}>
      <div className="text-[10px] text-white/60 uppercase">Penalidades</div>
      <div className="text-xs">{p.length ? `${S.timing.warnings} volta(s) anulada(s)${fines ? ` · multas €${fines}` : ''}` : 'Nenhuma'}</div>
      {!compact && p.slice(-2).map((x, i) => <div key={i} className="text-[10px] text-white/70 truncate max-w-[220px]">{x.text}</div>)}
    </div>
  );
}

function Flags({ S, compact }: { S: ArcadeSession; compact: boolean }) {
  const [col, txt] = FLAG[S.flag];
  if (compact && S.flag === 'green') return null;
  return <div className={`${box} flex items-center gap-2`}><span className="w-5 h-3.5 rounded-sm" style={{ background: S.flag === 'chequered' ? 'repeating-conic-gradient(#fff 0 25%, #111 0 50%) 50% / 6px 6px' : S.flag === 'blackOrange' ? 'radial-gradient(circle, #ff9f0a 35%, #111 36%)' : col }} /><span className="text-xs font-bold">{txt}</span></div>;
}

function Minimap({ S }: { S: ArcadeSession }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (ctx) drawMinimap(ctx, S, cv.width, cv.height);
  });
  return <div className={box}><canvas ref={ref} width={190} height={130} className="block" aria-label="Mapa do circuito" /><div className="flex gap-2 text-[9px] text-white/60 mt-1"><span className="text-[#ff453a]">■ S1</span><span className="text-[#0a84ff]">■ S2</span><span className="text-[#ffd60a]">■ S3</span><span>— boxes</span></div></div>;
}

const MSG_COLOR = { info: 'border-l-[#0a84ff]', warn: 'border-l-[#ffd60a]', crit: 'border-l-[#ff453a]', good: 'border-l-[#30d158]' };

export function Messages({ S, max = 4 }: { S: ArcadeSession; max?: number }) {
  const list = recent(S.feed, S.clock, 7).slice(-max);
  return (
    <div className="space-y-1 w-full">
      {list.map((m, i) => <div key={`${m.key}${m.t}${i}`} className={`${box} border-l-4 ${MSG_COLOR[m.kind]} text-xs py-1.5`}>📻 {m.text}</div>)}
    </div>
  );
}

function useViewport() {
  const read = () => ({ w: typeof window === 'undefined' ? 1280 : window.innerWidth, h: typeof window === 'undefined' ? 720 : window.innerHeight });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    const on = () => setVp(read());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
}

const ZONE_LABEL = Object.fromEntries(HUD_ZONES.map((z) => [z.id, z.name])) as Record<HudZone, string>;

/**
 * HUD distribuído pela tela: tempos no topo, alertas no canto superior direito, pneus e combustível à
 * esquerda, danos e componentes à direita, velocidade e marcha no centro inferior e o rádio numa área
 * própria. O jogador escolhe a região de cada indicador; os críticos ficam compactos quando desligados.
 */
export default function Hud({ S, cfg, drsAllowed, layout }: { S: ArcadeSession; cfg: HudConfig; drsAllowed: boolean; layout?: HudLayout }) {
  const vp = useViewport();
  const L = layout ?? hudLayout(vp.w, vp.h);
  const render = (id: HudWidget, zone: HudZone) => {
    const mode = widgetMode(cfg, S.spec, id);
    if (mode === 'off') return null;
    const compact = mode === 'compact';
    const row = L.zones[zone].dir === 'row';
    switch (id) {
      case 'speed': return <Speed S={S} big={zone === 'bottom' && !L.compact} />;
      case 'timing': return <Timing S={S} row={row} />;
      case 'lap': return <Lap S={S} />;
      case 'tyres': return <Tyres S={S} />;
      case 'fuel': return <Fuel S={S} />;
      case 'hybrid': return <Hybrid S={S} />;
      case 'drs': return <Drs S={S} allowed={drsAllowed} />;
      case 'components': return <Components S={S} few={L.compact} />;
      case 'damage': return <Damage S={S} compact={compact} />;
      case 'penalties': return <Penalties S={S} compact={compact} />;
      case 'flags': return <Flags S={S} compact={compact} />;
      case 'minimap': return <Minimap S={S} />;
      case 'messages': return <Messages S={S} max={L.compact ? 2 : 3} />;
    }
  };
  return (
    <>
      {HUD_ZONES.map(({ id: zone }) => {
        const z = L.zones[zone];
        const items = widgetsIn(cfg, zone).map((id) => { const el = render(id, zone); return el ? <div key={id} className={z.dir === 'col' ? 'w-full' : ''}>{el}</div> : null; }).filter(Boolean);
        if (!items.length) return null;
        const style: CSSProperties = { left: z.x, top: z.y, width: z.w, height: z.h };
        const justify = z.align === 'center' ? 'justify-center' : z.align === 'end' ? 'justify-end' : 'justify-start';
        const cross = z.align === 'center' ? 'items-center' : z.align === 'end' ? 'items-end' : 'items-start';
        return (
          <div key={zone} aria-label={ZONE_LABEL[zone]} style={style}
            className={`absolute pointer-events-none overflow-hidden flex gap-1.5 ${z.dir === 'row' ? `flex-row items-end ${justify}` : `flex-col ${cross} ${zone === 'bottom' ? 'justify-end' : 'justify-start'}`}`}>
            <div className={`flex gap-1.5 ${z.dir === 'row' ? `flex-row items-end ${justify} w-full` : `flex-col ${cross} w-full`}`} style={L.compact ? { zoom: 0.8 } as CSSProperties : undefined}>{items}</div>
          </div>
        );
      })}
    </>
  );
}
