import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { SUPPLIER_NAME } from '../../data/regulations';
import {
  AREA_LABEL, COST_LABEL, FOCUS_LABEL, FUNDING_LABEL, STAGE_NAME, STAGE_TASKS, abandonOwnEngine, activeProject, ownEngineEffectiveRel,
  ownEnginePenalty, ownEnginePreview, ownEngineProgress, ownEngineRaceCost, ownEngineReport, setOwnEngineFocus, setOwnEngineFunding,
  startOwnEngine, startOwnEngineUpgrade, upgradeQuote,
} from '../../engine/powerunit';
import type { Career, OwnEngineArea, OwnEngineCost, OwnEngineFocus, OwnEngineFunding, OwnEngineProject } from '../../engine/types';
import { useGame } from '../../store/game';
import { Empty, Meter, Panel, Rating, Stat, Tabs, fmtM } from './ui';

const FOCUSES = Object.keys(FOCUS_LABEL) as OwnEngineFocus[];
const FUNDINGS = Object.keys(FUNDING_LABEL) as OwnEngineFunding[];
const AREAS = Object.keys(AREA_LABEL) as OwnEngineArea[];
const LOG_ICON = { marco: '🏁', teste: '🧪', problema: '⚠️', solucao: '🔧', falha: '💥', atualizacao: '⬆️' } as const;

/** Antes de começar: custos, prazo, potenciais e requisitos; o investimento é confirmado. */
function ProjectPreview({ c }: { c: Career }) {
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast), askConfirm = useGame((s) => s.askConfirm);
  const pt = c.playerTeamId;
  const pv = ownEnginePreview(c, pt);
  const [name, setName] = useState('');
  const [focus, setFocus] = useState<OwnEngineFocus>('equilibrio');
  const [funding, setFunding] = useState<OwnEngineFunding>('padrao');
  const start = async () => {
    const ok = await askConfirm(`Investir ${fmtM(pv.initial)} agora e cerca de ${fmtM(pv.seasonCost[funding])} por temporada no motor próprio? O motor só ficará pronto para ${pv.plannedDebut} (no mínimo ${pv.plannedDebut - pv.startYear} temporadas) e terá baixa confiabilidade nas duas primeiras temporadas de uso.`);
    if (!ok) return;
    const r = mutate((cc) => startOwnEngine(cc, cc.playerTeamId, { name, focus, funding }));
    if (r) toast(r.msg, r.ok ? 'ok' : 'err');
  };
  const req = (ok: boolean) => <span className={ok ? 'text-[#30d158]' : 'text-accent-soft'}>{ok ? '✔' : '✖'}</span>;
  return (
    <Panel title="Desenvolver motor próprio">
      <p className="text-sm text-muted mb-3">Abandone os fornecedores tradicionais e torne-se fabricante. O projeto passa por três etapas — uma por temporada completa — e o prazo não pode ser encurtado por dinheiro. Durante o desenvolvimento a equipe segue com o fornecedor externo.</p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Investimento inicial" value={fmtM(pv.initial)} />
        <Stat label="Custo por temporada" value={fmtM(pv.seasonCost[funding])} sub={`Investimento ${FUNDING_LABEL[funding].toLowerCase()}`} />
        <Stat label="Conclusão estimada" value={`${pv.plannedDebut}`} sub={`${pv.plannedDebut - pv.startYear} temporadas · ${pv.engineType === 'V8' ? 'V8' : 'V6 turbo híbrido'}`} />
        <Stat label="Manutenção após a estreia" value={`${fmtM(pv.maintenance)}/ano`} />
        <Stat label="Potencial de potência" value={`${pv.power[0].toFixed(0)}–${pv.power[1].toFixed(0)}`} sub="depende de pesquisa e decisões" />
        <Stat label="Potencial de confiabilidade" value={`${pv.reliability[0]}–${pv.reliability[1]}`} sub="madura; menor nas 2 primeiras temporadas" />
      </div>
      <div className="grid sm:grid-cols-2 gap-3 mt-3 text-sm">
        <div className="bg-panel2 rounded-lg p-3 border border-line">
          <div className="font-bold mb-1">Profissionais especializados</div>
          <div>{req(pv.staff.ok)} Chefe de motores: nota {pv.staff.rating.toFixed(0)} (recomendado {pv.staff.required}+)</div>
          <div className="text-xs text-muted mt-1">Engenheiros fracos deixam o projeto mais lento (risco de atraso) e o motor pior.</div>
        </div>
        <div className="bg-panel2 rounded-lg p-3 border border-line">
          <div className="font-bold mb-1">Estrutura técnica</div>
          <div>{req(pv.factory.ok)} Fábrica nível {pv.factory.level} (mínimo {pv.factory.required})</div>
          <div className="text-xs text-muted mt-1">Fábrica e simulador melhores aceleram cada etapa, sem encurtar o prazo mínimo.</div>
        </div>
      </div>
      {pv.contractWarning && <p className="text-xs text-[#ffd60a] mt-3">⚠️ {pv.contractWarning}</p>}
      <div className="grid sm:grid-cols-3 gap-3 mt-3">
        <label className="text-sm"><span className="text-muted text-xs">Nome do motor</span>
          <input className="input w-full mt-1" placeholder="Nome automático" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
        </label>
        <div><div className="text-muted text-xs mb-1">Prioridade da pesquisa</div><Tabs value={focus} onChange={setFocus} tabs={FOCUSES.map((f) => ({ id: f, label: FOCUS_LABEL[f] }))} /></div>
        <div><div className="text-muted text-xs mb-1">Investimento</div><Tabs value={funding} onChange={setFunding} tabs={FUNDINGS.map((f) => ({ id: f, label: FUNDING_LABEL[f] }))} /></div>
      </div>
      {pv.problems.map((p) => <p key={p} className="text-xs text-accent-soft mt-2">{p}</p>)}
      <button className="btn-primary mt-3" disabled={!pv.ok} onClick={() => void start()}>Confirmar investimento e iniciar o projeto</button>
    </Panel>
  );
}
