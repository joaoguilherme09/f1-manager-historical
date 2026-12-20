import { ATTR_IDS, ATTR_LABEL } from '../../engine/driverCareer/attributes';
import { EVOLUTION } from '../../engine/driverCareer/evolution';
import { PageTitle, Panel, Scroll } from '../components/ui';
import { AttrList, useDCareer } from './components';

/** Evolução: atributos na temporada, balanço de cada temporada e ganhos etapa a etapa. */
export default function DCEvolution() {
  const dc = useDCareer();
  const log = [...dc.evolution].reverse().slice(0, 40);
  return (
    <div>
      <PageTitle title="Evolução" sub={`Até +${EVOLUTION.perRound} por etapa e +${EVOLUTION.perSeason} por temporada em cada atributo`} />
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title={`Temporada ${dc.year}`}><AttrList attrs={dc.player.attrs} base={dc.player.seasonStart} /></Panel>
        <Panel title="Entre temporadas" pad={false}>
          <div className="px-4 pb-3">
            {!dc.seasons.length && <p className="text-sm text-muted py-2">O balanço aparece ao fim da primeira temporada.</p>}
            {dc.seasons.length > 0 && (
              <Scroll>
                <table className="tbl">
                  <thead><tr><th>Ano</th>{ATTR_IDS.map((k) => <th key={k} className="text-right" title={ATTR_LABEL[k]}>{ATTR_LABEL[k].split(' ').slice(-1)[0]}</th>)}</tr></thead>
                  <tbody>
                    {dc.seasons.map((s) => (
                      <tr key={`${s.year}-${s.category}`}>
                        <td className="num">{s.year}</td>
                        {ATTR_IDS.map((k) => { const d = Math.round((s.attrsEnd[k] - s.attrsStart[k]) * 10) / 10; return <td key={k} className="num text-right">{s.attrsEnd[k].toFixed(1)} <span className="text-[#30d158] text-xs">{d > 0 ? `+${d}` : ''}</span></td>; })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scroll>
            )}
          </div>
        </Panel>
      </div>
      <Panel title="Ganhos recentes" className="mt-4">
        {!log.length && <p className="text-sm text-muted">Dispute etapas para evoluir.</p>}
        <div className="space-y-1">
          {log.map((e, i) => (
            <div key={i} className="text-sm flex flex-wrap gap-x-3">
              <span className="num text-muted text-xs w-10">{e.year}</span>
              <span className="font-semibold">{e.reason}</span>
              <span className="text-xs text-[#30d158]">{ATTR_IDS.filter((k) => e.deltas[k]).map((k) => `${ATTR_LABEL[k]} +${e.deltas[k]}`).join(' · ')}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
