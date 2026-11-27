import { useState } from 'react';
import { getRegs } from '../../data/regulations';
import { ATTRS, PARTS, PART_NAME, capRemaining, computeAttrs, engineCap, overallScore, partInfluence, projectQuote, projectSlots, startProject } from '../../engine/car';
import { commit, rngOf } from '../../engine/career';
import type { PartId } from '../../engine/types';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import CarSvg from '../components/CarSvg';
import { AttrBars } from '../components/Charts';
import { PageTitle, Panel, TeamDot, fmtM } from '../components/ui';

export default function CarScreen() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  const [sel, setSel] = useState<PartId>('frontWing');
  const [hover, setHover] = useState<PartId | null>(null);
  const team = c.teams[c.playerTeamId];
  const attrs = computeAttrs(team, c.year);
  const all = c.teamOrder.map((t) => computeAttrs(c.teams[t], c.year));
  const avg = (k: keyof typeof attrs) => all.reduce((a, x) => a + x[k], 0) / all.length;
  const best = (k: keyof typeof attrs) => Math.max(...all.map((x) => x[k]));
  const partAvg = (p: PartId) => c.teamOrder.reduce((a, t) => a + c.teams[t].parts[p], 0) / c.teamOrder.length;
  const ranking = c.teamOrder.map((t) => ({ t, s: overallScore(computeAttrs(c.teams[t], c.year)) })).sort((a, b) => b.s - a.s);
  const slots = projectSlots(team);
  const cap = capRemaining(c, team);
  const regs = getRegs(c.year);

  const develop = (part: PartId, intensity: 'normal' | 'push') => {
    const err = mutate((cc) => { const rng = rngOf(cc); const e = startProject(cc, cc.teams[cc.playerTeamId], part, intensity, rng); commit(cc, rng); return e; });
    if (err) toast(err, 'err'); else toast(`Projeto iniciado: ${PART_NAME[part]}.`, 'ok');
  };
  const selDef = PARTS.find((p) => p.id === sel)!;
  const qN = projectQuote(c, team, sel, 'normal'), qP = projectQuote(c, team, sel, 'push');
  const running = team.projects.find((p) => p.part === sel);

  return (
    <div className="space-y-4">
      <PageTitle title={`${team.chassis}`} sub={`${team.name} · ${team.engineLabel}${team.works ? ' (equipe de fábrica)' : ' (cliente)'}`} right={<div className="flex gap-2 text-xs"><span className="chip bg-panel2">Projetos {team.projects.length}/{slots}</span>{cap !== null && <span className="chip bg-accent/20 text-accent-soft">Teto restante {fmtM(cap)}</span>}<span className="chip bg-panel2">Saldo {fmtM(team.balance)}</span></div>} />
      <div className="grid xl:grid-cols-[1.3fr_1fr] gap-4">
        <Panel title="Carro">
          <CarSvg year={c.year} teamId={team.id} color={team.color} color2={team.color2} highlight={hover ?? sel} className="w-full" />
          <p className="text-xs text-muted">Toque numa peça para ver detalhes. A peça selecionada aparece destacada em vermelho.</p>
        </Panel>
        <Panel title="Atributos do carro">
          <AttrBars items={ATTRS.map((a) => ({ label: a.name, value: attrs[a.id], ref: avg(a.id), best: best(a.id) }))} />
        </Panel>
      </div>

      <div className="grid xl:grid-cols-[1fr_380px] gap-4">
        <Panel title="Peças e desenvolvimento" pad={false}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Peça</th><th>Nível</th><th className="text-right hidden sm:table-cell">Média grid</th><th>Status</th></tr></thead>
              <tbody>
                {PARTS.map((p) => {
                  const lvl = team.parts[p.id];
                  const proj = team.projects.find((x) => x.part === p.id);
                  return (
                    <tr key={p.id} onClick={() => setSel(p.id)} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)} className={`cursor-pointer ${sel === p.id ? 'bg-accent/10' : ''}`}>
                      <td className="font-semibold">{p.name}</td>
                      <td className="min-w-[140px]"><div className="flex items-center gap-2"><div className="h-2 flex-1 bg-panel2 rounded-full"><div className="h-full bg-accent rounded-full" style={{ width: `${Math.max(0, lvl - 40) / 0.6}%` }} /></div><span className="num w-10 text-right">{lvl.toFixed(1)}</span></div></td>
                      <td className="num text-right text-muted hidden sm:table-cell">{partAvg(p.id).toFixed(1)}</td>
                      <td className="text-xs">{proj ? <span className="text-[#ffd60a]">Em produção · {proj.remaining} GP</span> : <span className="text-muted">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title={selDef.name}>
          <p className="text-sm text-muted">{selDef.desc}</p>
          <div className="flex flex-wrap gap-1 mt-2">{partInfluence(sel).map((a) => <span key={a} className="chip bg-panel2">{ATTRS.find((x) => x.id === a)!.name}</span>)}</div>
          {sel === 'engine' && !team.works && <p className="text-xs text-[#ffd60a] mt-2">Como cliente, você recebe as evoluções do fornecedor e só desenvolve integração/mapeamento até {engineCap(c, team).toFixed(1)}.</p>}
          {sel === 'engine' && regs.engineDevMult < 0.5 && <p className="text-xs text-muted mt-1">Motores V8 congelados: ganhos de motor muito limitados nesta era.</p>}
          {running ? (
            <div className="mt-4 panel p-3 bg-panel2"><div className="font-bold">Projeto em andamento</div><div className="text-sm text-muted">Fica pronto em {running.remaining} GP(s) · ganho esperado ~+{running.expected.toFixed(1)}</div></div>
          ) : (
            <div className="grid grid-cols-2 gap-2 mt-4">
              {([['normal', qN, 'Padrão'], ['push', qP, 'Acelerado']] as const).map(([id, q, l]) => (
                <div key={id} className="bg-panel2 rounded-lg p-3 border border-line">
                  <div className="font-bold text-sm">{l}</div>
                  <div className="text-xs text-muted mt-1 space-y-0.5">
                    <div>Custo: <b className="text-white num">{fmtM(q.cost)}</b></div>
                    <div>Prazo: <b className="text-white">{q.duration} GP(s)</b></div>
                    <div>Ganho: <b className="text-white num">~+{q.expected.toFixed(1)}</b></div>
                    <div>Risco de falha: {Math.round(q.failChance * 100)}%</div>
                  </div>
                  <button className="btn-primary btn-sm w-full mt-2" disabled={q.expected <= 0.05 || team.projects.length >= slots} onClick={() => develop(sel, id)}>Desenvolver</button>
                </div>
              ))}
            </div>
          )}
          {team.projects.length >= slots && !running && <p className="text-xs text-muted mt-2">Fábrica sem capacidade livre. Amplie a Fábrica em Instalações.</p>}
        </Panel>
      </div>

      <Panel title="Comparativo do grid (nota geral do carro)">
        <div className="space-y-1.5">
          {ranking.map((r, i) => (
            <div key={r.t} className={`flex items-center gap-2 text-sm ${r.t === c.playerTeamId ? 'font-bold' : ''}`}>
              <span className="num w-6 text-muted">{i + 1}</span><TeamDot color={c.teams[r.t].color} color2={c.teams[r.t].color2} />
              <span className="w-36 sm:w-48 truncate">{c.teams[r.t].name}</span>
              <div className="flex-1 h-2.5 bg-panel2 rounded-full"><div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.s - 55) / 0.45)}%`, background: r.t === c.playerTeamId ? '#e10600' : '#596273' }} /></div>
              <span className="num w-10 text-right">{r.s.toFixed(1)}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
