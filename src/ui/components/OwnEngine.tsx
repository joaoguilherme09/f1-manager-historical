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

/** Andamento: etapa, progresso, estimativas, investimento e decisões do desenvolvimento. */
function ProjectStatus({ c, p }: { c: Career; p: OwnEngineProject }) {
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast), askConfirm = useGame((s) => s.askConfirm);
  const team = c.teams[p.teamId];
  const run = (fn: (cc: Career) => string | null) => { const e = mutate(fn); if (e) toast(e, 'err'); };
  const abandon = async () => {
    if (await askConfirm(`Abandonar o projeto ${p.name}? Os ${fmtM(p.invested)} investidos serão perdidos.`)) run((cc) => abandonOwnEngine(cc, cc.playerTeamId));
  };
  const using = team.engine === 'proprio';
  const rel = p.stage === 4 ? ownEngineEffectiveRel(c, p) : p.reliability;
  return (
    <Panel title={`${p.name} · ${STAGE_NAME[p.stage]}`} right={p.stage < 4 ? <button className="btn-ghost btn-sm" onClick={() => void abandon()}>Abandonar</button> : undefined}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Início" value={p.startYear} sub={`etapa ${p.startRound + 1}`} />
        <Stat label={p.debutYear ? 'Estreia' : 'Estreia prevista'} value={p.debutYear ?? p.plannedDebut} sub={using ? `em uso · ${c.year - (p.debutYear ?? c.year) + 1}ª temporada` : p.stage === 4 ? 'homologado' : `segue com ${SUPPLIER_NAME[team.engine]}`} />
        <Stat label="Investimento acumulado" value={fmtM(p.invested)} />
        <Stat label="Custo por GP" value={fmtM(ownEngineRaceCost(c, team))} sub={p.stage < 4 ? 'desenvolvimento' : 'manutenção'} />
      </div>
      <div className="mt-4 space-y-2">
        <Meter label={`Progresso total ${ownEngineProgress(p).toFixed(0)}%`} value={ownEngineProgress(p)} max={100} showValue={false} />
        {p.stage < 4 && <Meter label={`Etapa ${p.stage} — ${STAGE_NAME[p.stage]}: ${p.stageProgress.toFixed(0)}%`} value={p.stageProgress} max={100} showValue={false} color="#ffd60a" />}
      </div>
      <div className="grid md:grid-cols-3 gap-2 mt-4">
        {([1, 2, 3] as const).map((s) => (
          <div key={s} className={`rounded-lg p-3 border text-xs ${p.stage === s ? 'border-[#ffd60a] bg-[#ffd60a]/5' : p.stage > s ? 'border-[#30d158]/40' : 'border-line opacity-70'}`}>
            <div className="font-bold text-sm mb-1">{p.stage > s ? '✔' : p.stage === s ? '▶' : '○'} Etapa {s} · {STAGE_NAME[s]} <span className="text-muted font-normal">({p.startYear + s - 1}{p.plannedDebut > p.startYear + 3 && s === p.stage ? '+' : ''})</span></div>
            <ul className="list-disc pl-4 text-muted space-y-0.5">{STAGE_TASKS[s].map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mt-4 text-sm">
        <div><div className="text-muted text-xs">{p.stage < 4 ? 'Potência estimada' : 'Potência'}</div><Rating v={p.power} /></div>
        <div><div className="text-muted text-xs">{p.stage < 4 ? 'Confiabilidade estimada' : using ? 'Confiabilidade efetiva' : 'Confiabilidade de projeto'}</div><Rating v={rel} /></div>
        <div><div className="text-muted text-xs">Eficiência</div><Rating v={p.efficiency} /></div>
        <div><div className="text-muted text-xs">Resistência térmica</div><Rating v={p.thermal} /></div>
        <div><div className="text-muted text-xs">Resistência ao desgaste</div><Rating v={p.wear} /></div>
      </div>
      {p.stage < 4 && (
        <div className="grid sm:grid-cols-2 gap-3 mt-4">
          <div><div className="text-muted text-xs mb-1">Prioridade da pesquisa</div><Tabs value={p.focus} onChange={(f) => run((cc) => setOwnEngineFocus(cc, cc.playerTeamId, f))} tabs={FOCUSES.map((f) => ({ id: f, label: FOCUS_LABEL[f] }))} /></div>
          <div><div className="text-muted text-xs mb-1">Investimento</div><Tabs value={p.funding} onChange={(f) => run((cc) => setOwnEngineFunding(cc, cc.playerTeamId, f))} tabs={FUNDINGS.map((f) => ({ id: f, label: FUNDING_LABEL[f] }))} /></div>
        </div>
      )}
      {p.stage === 4 && <div className="mt-4"><div className="text-muted text-xs mb-1">Manutenção</div><Tabs value={p.funding} onChange={(f) => run((cc) => setOwnEngineFunding(cc, cc.playerTeamId, f))} tabs={FUNDINGS.map((f) => ({ id: f, label: FUNDING_LABEL[f] }))} /></div>}
      {p.stage < 4 && p.stageProgress < 100 && c.round >= c.calendar.length - 3 && <p className="text-xs text-[#ffd60a] mt-3">⚠️ A etapa precisa chegar a 100% até o fim da temporada, ou a estreia será adiada em um ano.</p>}
    </Panel>
  );
}

/** Para onde foi o dinheiro: categorias e temporadas. */
function ProjectCosts({ p }: { p: OwnEngineProject }) {
  const cats = (Object.keys(COST_LABEL) as OwnEngineCost[]).filter((k) => (p.costs[k] ?? 0) > 0);
  const years = Object.keys(p.seasonCosts).map(Number).sort((a, b) => a - b);
  return (
    <Panel title="Custos do projeto">
      <table className="tbl"><tbody>
        {cats.map((k) => <tr key={k}><td>{COST_LABEL[k]}</td><td className="num text-right">{fmtM(p.costs[k] ?? 0)}</td></tr>)}
        <tr><td className="font-bold">Total investido</td><td className="num text-right font-bold">{fmtM(p.invested)}</td></tr>
      </tbody></table>
      <div className="text-xs text-muted mt-3 mb-1">Por temporada</div>
      <div className="flex flex-wrap gap-2 text-xs">{years.map((y) => <span key={y} className="chip bg-panel2">{y}: {fmtM(p.seasonCosts[y])}</span>)}</div>
    </Panel>
  );
}

/** Problemas identificados e histórico de testes, marcos e falhas. */
function ProjectLog({ p }: { p: OwnEngineProject }) {
  return (
    <Panel title="Problemas e histórico de testes">
      <div className="text-xs text-muted mb-1">Problemas identificados ({p.issues.length})</div>
      {p.issues.length ? <div className="flex flex-wrap gap-1 mb-3">{p.issues.map((i) => <span key={i} className="chip bg-[#ff453a]/15 text-[#ff453a] text-[11px]">{i}</span>)}</div> : <p className="text-xs text-muted mb-3">Nenhum problema em aberto.</p>}
      {!p.log.length ? <Empty>Sem registros ainda.</Empty> : (
        <ul className="divide-y divide-line max-h-80 overflow-y-auto">
          {p.log.slice(0, 60).map((l, i) => <li key={i} className="py-1.5 text-sm flex gap-2"><span>{LOG_ICON[l.kind]}</span><div className="flex-1">{l.text}<div className="text-[11px] text-muted">{l.year} · etapa {l.round + 1}</div></div></li>)}
        </ul>
      )}
    </Panel>
  );
}

/** Depois da estreia: desempenho e confiabilidade por temporada, falhas, componentes e abandonos. */
function ProjectReport({ c, p }: { c: Career; p: OwnEngineProject }) {
  const rep = ownEngineReport(c, p);
  if (!rep.length) return null;
  const recent = [...p.failures].reverse().slice(0, 12);
  return (
    <Panel title="Relatório de desempenho e confiabilidade" pad={false}>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Temporada</th><th>Uso</th><th className="text-right">Confiab.</th><th className="text-right">Penalidade</th><th className="text-right">Falhas treino</th><th className="text-right">Falhas corrida</th><th className="text-right">Abandonos</th><th>Componentes</th></tr></thead>
          <tbody>
            {rep.map((r) => (
              <tr key={r.year}>
                <td>{r.year}</td><td>{r.use}ª</td><td className="text-right"><Rating v={r.reliability} /></td>
                <td className="num text-right">{r.penalty > 0 ? `−${r.penalty.toFixed(1)}` : '—'}</td>
                <td className="num text-right">{r.practice}</td><td className="num text-right">{r.race}</td><td className="num text-right font-bold">{r.dnfs}</td>
                <td className="text-xs text-muted">{Object.entries(r.components).map(([k, v]) => `${k} (${v})`).join(', ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted px-4 py-2">Nas duas primeiras temporadas de uso a confiabilidade sofre uma penalidade que investimento, experiência e engenheiros reduzem em no máximo 35%. Depois, ela cai gradualmente; manutenção mínima volta a desgastar o motor.</p>
      {!!recent.length && (
        <ul className="divide-y divide-line px-4 pb-3">
          {recent.map((f, i) => <li key={i} className="py-1 text-xs"><span className={f.dnf ? 'text-accent-soft font-semibold' : 'text-[#ffd60a]'}>{f.dnf ? 'Abandono' : f.session === 'treino' ? 'Quebra no treino' : 'Problema'}</span> · {f.year} etapa {f.round + 1} · {DRIVERS[f.driverId]?.name ?? f.driverId}: {f.reason}</li>)}
        </ul>
      )}
    </Panel>
  );
}

/** Desenvolvimento contínuo após a homologação. */
function ProjectUpgrades({ c, p }: { c: Career; p: OwnEngineProject }) {
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  if (p.stage !== 4) return null;
  const early = p.debutYear !== null && c.year - p.debutYear <= 1;
  const go = (a: OwnEngineArea) => { const r = mutate((cc) => startOwnEngineUpgrade(cc, cc.playerTeamId, a)); if (r) toast(r.msg, r.ok ? 'ok' : 'err'); };
  return (
    <Panel title="Atualizações do motor">
      {early && <p className="text-xs text-[#ffd60a] mb-2">Fase de adaptação: as atualizações atenuam as falhas, mas não eliminam a penalidade de confiabilidade das duas primeiras temporadas (atual −{ownEnginePenalty(c, p, c.year).toFixed(1)}).</p>}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2">
        {AREAS.map((a) => {
          const q = upgradeQuote(c.year, a);
          const running = p.upgrades.find((u) => u.area === a);
          return (
            <div key={a} className="bg-panel2 rounded-lg p-3 border border-line text-sm">
              <div className="font-bold">{AREA_LABEL[a]}</div>
              <div className="text-xs text-muted">{fmtM(q.cost)} · {q.races} GPs · concluídas: {p.done[a] ?? 0}</div>
              {running ? <div className="text-xs text-[#ffd60a] mt-2">Em produção · {running.remaining} GP(s)</div>
                : <button className="btn-primary btn-sm w-full mt-2" disabled={p.upgrades.length >= 2} onClick={() => go(a)}>Desenvolver</button>}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/** Área do motor próprio na tela de motores. */
export default function OwnEngine() {
  const c = useGame((s) => s.career)!;
  useGame((s) => s.rev);
  const p = activeProject(c, c.playerTeamId);
  const ai = (c.engineProjects ?? []).filter((x) => x.teamId !== c.playerTeamId && x.abandoned === undefined && c.teams[x.teamId]);
  return (
    <div className="space-y-4">
      {!p ? <ProjectPreview c={c} /> : (
        <>
          <ProjectStatus c={c} p={p} />
          <ProjectReport c={c} p={p} />
          <ProjectUpgrades c={c} p={p} />
          <div className="grid lg:grid-cols-2 gap-4"><ProjectLog p={p} /><ProjectCosts p={p} /></div>
        </>
      )}
      {!!ai.length && (
        <Panel title="Outros fabricantes independentes">
          {ai.map((x) => <div key={x.id} className="flex justify-between text-sm py-1 border-b border-line/50"><span>{c.teams[x.teamId].name} · {x.name}</span><span className="text-muted">{x.stage < 4 ? `${STAGE_NAME[x.stage]} · estreia prevista ${x.plannedDebut}` : `em uso desde ${x.debutYear}`}</span></div>)}
        </Panel>
      )}
    </div>
  );
}
