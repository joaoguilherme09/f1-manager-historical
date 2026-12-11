import { useEffect, type ReactNode } from 'react';
import type { Compound, Regulations } from '../../engine/types';

export const fmtM = (v: number) => `${v < 0 ? '−' : ''}US$ ${Math.abs(v).toFixed(1)} mi`;
export const ord = (n: number | null | undefined) => (n ? `${n}º` : '—');

export function Panel({ title, right, children, className = '', pad = true }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`panel ${className}`}>
      {(title || right) && <div className="panel-h"><span className="truncate">{title}</span>{right}</div>}
      <div className={pad ? 'px-4 pb-4' : ''}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className="panel p-3 min-w-0">
      <div className="text-[11px] uppercase tracking-wider text-muted font-semibold truncate">{label}</div>
      <div className={`text-xl sm:text-2xl font-bold num truncate ${accent ? 'text-accent-soft' : ''}`}>{value}</div>
      {sub && <div className="text-xs text-muted truncate">{sub}</div>}
    </div>
  );
}

export function Meter({ value, max = 100, color = '#e10600', label, showValue = true }: { value: number; max?: number; color?: string; label?: string; showValue?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="w-full">
      {label && <div className="flex justify-between text-xs mb-1"><span className="text-muted">{label}</span>{showValue && <span className="num">{value.toFixed(1)}</span>}</div>}
      <div className="h-2 bg-panel2 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} /></div>
    </div>
  );
}

export function TeamDot({ color, color2, size = 12 }: { color: string; color2?: string; size?: number }) {
  return <span className="inline-block rounded-sm shrink-0 border border-black/30" style={{ width: size, height: size, background: color2 ? `linear-gradient(135deg, ${color} 60%, ${color2} 60%)` : color }} />;
}

// Cor neutra só para composto sem cor de época cadastrada (nunca aplica cores de outra temporada)
const TYRE_FALLBACK = '#8e8e93';
type TyreRegs = Pick<Regulations, 'compoundColors' | 'compoundLabels' | 'compoundNames'>;
export function Tyre({ c, size = 22, age, colors, regs }: { c: Compound; size?: number; age?: number; colors?: Partial<Record<Compound, string>>; regs?: TyreRegs }) {
  const col = (regs?.compoundColors ?? colors)?.[c] ?? TYRE_FALLBACK;
  const label = regs?.compoundLabels?.[c] ?? c;
  const nm = regs?.compoundNames?.[c];
  const title = [nm, age !== undefined ? `${age} voltas` : ''].filter(Boolean).join(' · ') || undefined;
  return (
    <span className="inline-flex items-center gap-1" title={title}>
      <span className="inline-grid place-items-center rounded-full font-bold num text-[10px] shrink-0" style={{ width: size, height: size, border: `3px solid ${col}`, color: col, background: '#111' }}>{label}</span>
      {age !== undefined && <span className="num text-xs text-muted">{age}</span>}
    </span>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className={`panel w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'} max-h-[92dvh] overflow-y-auto rounded-b-none sm:rounded-xl safe-bottom`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-line sticky top-0 bg-panel z-10">
          <h3 className="font-bold text-lg">{title}</h3>
          <button className="btn-ghost btn-sm" onClick={onClose} aria-label="Fechar">✕</button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto pb-1 -mx-1 px-1">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)}
          className={`btn-sm btn whitespace-nowrap ${value === t.id ? 'bg-accent text-white' : 'bg-panel2 text-muted hover:text-white border border-line'}`}>{t.label}</button>
      ))}
    </div>
  );
}

export function Rating({ v }: { v: number }) {
  const c = v >= 90 ? '#30d158' : v >= 83 ? '#a3e635' : v >= 76 ? '#ffd60a' : v >= 68 ? '#ff9f0a' : '#ff453a';
  return <span className="num font-bold" style={{ color: c }}>{v.toFixed(0)}</span>;
}

export function PageTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-none">{title}</h1>
        {sub && <p className="text-muted text-sm mt-1">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="text-muted text-sm py-6 text-center">{children}</div>;
}

export function Scroll({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto -mx-4 px-4">{children}</div>;
}
