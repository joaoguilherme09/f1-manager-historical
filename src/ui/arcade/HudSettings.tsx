import { type HudConfig, type HudZone, HUD_WIDGETS, HUD_ZONES, defaultHud, isCritical, moveWidget, setZone, toggleWidget, widgetsIn, zoneOf } from '../../engine/arcade';

/** Personalização do HUD: ligar/desligar, escolher a região da tela, reordenar, salvar (automático) e restaurar o padrão. */
export default function HudSettings({ cfg, onChange }: { cfg: HudConfig; onChange: (c: HudConfig) => void }) {
  const name = (id: string) => HUD_WIDGETS.find((w) => w.id === id)?.name ?? id;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">As mudanças são salvas automaticamente. Cada indicador pode mudar de região da tela; as setas mudam a ordem dentro da região. Bandeiras, alertas de danos e penalidades são indicadores de segurança: desligados, continuam aparecendo em versão compacta quando houver algo importante.</p>
      {HUD_ZONES.map((z) => {
        const ids = widgetsIn(cfg, z.id);
        if (!ids.length) return null;
        return (
          <div key={z.id} className="space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-muted">{z.name}</div>
            {ids.map((id, i) => {
              const on = !cfg.hidden.includes(id);
              return (
                <div key={id} className="flex flex-wrap items-center gap-2 rounded-lg bg-panel2 border border-line px-2 py-1.5">
                  <label className="flex items-center gap-2 flex-1 min-w-[10rem] cursor-pointer">
                    <input type="checkbox" checked={on} onChange={() => onChange(toggleWidget(cfg, id))} />
                    <span className="text-sm truncate">{name(id)}</span>
                    {isCritical(id) && <span className="chip bg-[#ff9f0a]/20 text-[#ffb340] text-[10px] shrink-0">segurança</span>}
                  </label>
                  <select className="rounded-lg bg-panel2 border border-line px-2 py-1 text-xs" value={zoneOf(cfg, id)} onChange={(e) => onChange(setZone(cfg, id, e.target.value as HudZone))} aria-label={`Região de ${name(id)}`}>
                    {HUD_ZONES.map((o) => <option key={o.id} value={o.id}>{o.name.split(' (')[0]}</option>)}
                  </select>
                  <button className="btn-ghost btn-sm" disabled={i === 0} onClick={() => onChange(moveWidget(cfg, id, -1))} aria-label={`Subir ${name(id)}`}>↑</button>
                  <button className="btn-ghost btn-sm" disabled={i === ids.length - 1} onClick={() => onChange(moveWidget(cfg, id, 1))} aria-label={`Descer ${name(id)}`}>↓</button>
                </div>
              );
            })}
          </div>
        );
      })}
      <button className="btn-ghost" onClick={() => onChange(defaultHud())}>Restaurar padrão</button>
    </div>
  );
}
