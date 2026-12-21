import { type HudConfig, HUD_WIDGETS, defaultHud, isCritical, moveWidget, toggleWidget } from '../../engine/arcade';

/** Personalização do HUD: ligar/desligar, reordenar, salvar (automático) e restaurar o padrão. */
export default function HudSettings({ cfg, onChange }: { cfg: HudConfig; onChange: (c: HudConfig) => void }) {
  const name = (id: string) => HUD_WIDGETS.find((w) => w.id === id)?.name ?? id;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">As mudanças são salvas automaticamente. Bandeiras, alertas de danos e penalidades são indicadores de segurança: desligados, continuam aparecendo em versão compacta quando houver algo importante.</p>
      <div className="space-y-1">
        {cfg.order.map((id, i) => {
          const on = !cfg.hidden.includes(id);
          return (
            <div key={id} className="flex items-center gap-2 rounded-lg bg-panel2 border border-line px-2 py-1.5">
              <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                <input type="checkbox" checked={on} onChange={() => onChange(toggleWidget(cfg, id))} />
                <span className="text-sm truncate">{name(id)}</span>
                {isCritical(id) && <span className="chip bg-[#ff9f0a]/20 text-[#ffb340] text-[10px] shrink-0">segurança</span>}
              </label>
              <button className="btn-ghost btn-sm" disabled={i === 0} onClick={() => onChange(moveWidget(cfg, id, -1))} aria-label={`Subir ${name(id)}`}>↑</button>
              <button className="btn-ghost btn-sm" disabled={i === cfg.order.length - 1} onClick={() => onChange(moveWidget(cfg, id, 1))} aria-label={`Descer ${name(id)}`}>↓</button>
            </div>
          );
        })}
      </div>
      <button className="btn-ghost" onClick={() => onChange(defaultHud())}>Restaurar padrão</button>
    </div>
  );
}
