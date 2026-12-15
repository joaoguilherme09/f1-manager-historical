import { useState } from 'react';
import { SUPPLIER_NAME } from '../../data/regulations';
import { LAST_YEAR } from '../../data/seasons';
import {
  DEAL_LABEL, MAX_ENGINE_YEARS, SUPPLIERS, contractEnd, contractFor, contractStatus, engineContracts, engineQuote, nextFreeYear,
  plannedSupplier, rescindEngineContract, rescissionFee, signEngineContract, supplierAvailable, supplierClients, type EngineDealStatus,
} from '../../engine/engines';
import type { Career, EngineContract } from '../../engine/types';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import OwnEngine from '../components/OwnEngine';
import { Empty, PageTitle, Panel, Rating, Tabs, TeamDot, fmtM } from '../components/ui';

const DEAL_CLASS: Record<EngineDealStatus, string> = {
  disponivel: 'bg-[#30d158]/15 text-[#30d158]', renovacao: 'bg-accent/15 text-accent-soft', 'sem-vagas': 'bg-[#ffd60a]/15 text-[#ffd60a]',
  indisponivel: 'bg-panel2 text-muted', recusa: 'bg-[#ff453a]/15 text-[#ff453a]', 'fim-da-era': 'bg-panel2 text-muted',
  'motor-proprio': 'bg-[#bf5af2]/15 text-[#d4a5ff]',
};

const plural = (n: number) => `${n} temporada${n > 1 ? 's' : ''}`;
const period = (k: EngineContract) => (contractEnd(k) > k.startYear ? `${k.startYear}–${contractEnd(k)}` : `${k.startYear}`);

/** Texto da situação do contrato, como no exemplo "Confirmado para 2011". */
export function statusText(c: Career, k: EngineContract) {
  const s = contractStatus(c, k);
  if (s === 'confirmado') return `Confirmado para ${k.startYear}`;
  if (s === 'vigente') return contractEnd(k) > c.year ? `Vigente até ${contractEnd(k)}` : `Vigente (termina em ${c.year})`;
  if (s === 'cancelado') return 'Cancelado (rescisão)';
  return `Encerrado em ${contractEnd(k)}`;
}

export default function Engines() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast), askConfirm = useGame((s) => s.askConfirm);
  const [years, setYears] = useState<'1' | '2' | '3'>('2');
  const [tab, setTab] = useState<'contratos' | 'proprio'>('contratos');
  const pt = c.playerTeamId;
  const team = c.teams[pt];
  const Y = c.year + 1;
  const current = contractFor(c, pt, c.year);
  const next = Y <= LAST_YEAR ? contractFor(c, pt, Y) : null;
  const nextSupplier = Y <= LAST_YEAR ? plannedSupplier(c, pt, Y) : null;
  const start = nextFreeYear(c, pt);
  const open = c.phase !== 'finished' && start <= LAST_YEAR;
  const mine = engineContracts(c).filter((k) => k.teamId === pt).sort((a, b) => b.startYear - a.startYear);
  const feed = c.news.filter((n) => n.type === 'engine').slice(0, 12);

  const sign = async (s: (typeof SUPPLIERS)[number]) => {
    const q = engineQuote(c, pt, s, Number(years));
    const ok = await askConfirm(`Assinar com a ${SUPPLIER_NAME[s]} para ${q.startYear}${q.endYear > q.startYear ? `–${q.endYear}` : ''} por ${fmtM(q.cost)}/ano? O sinal de ${fmtM(q.deposit)} é pago agora e a equipe segue com ${SUPPLIER_NAME[team.engine]} até o fim de ${c.year}.`);
    if (!ok) return;
    const r = mutate((cc) => signEngineContract(cc, cc.playerTeamId, s, Number(years), 'jogador'));
    if (r) toast(r.msg, r.ok ? 'ok' : 'err');
  };
  const rescind = async (k: EngineContract) => {
    const fee = rescissionFee(c, k);
    const what = k.startYear > c.year ? `cancelar o contrato com a ${SUPPLIER_NAME[k.supplier]} (${period(k)})` : `encerrar o contrato com a ${SUPPLIER_NAME[k.supplier]} ao fim de ${c.year}`;
    if (!(await askConfirm(`Negociar a rescisão para ${what}? Multa de ${fmtM(fee)}. A relação com o fabricante será prejudicada.`))) return;
    const r = mutate((cc) => rescindEngineContract(cc, k.id));
    if (r) toast(r.msg, r.ok ? 'ok' : 'err');
  };

  const rows: [string, string][] = [
    ['Fornecedor atual', `${SUPPLIER_NAME[team.engine]} · ${team.engineLabel}${team.works ? ' (fábrica)' : ''}`],
    ['Temporada atual', String(c.year)],
    ['Próximo fornecedor', Y > LAST_YEAR ? '— (fim da era histórica)' : next ? SUPPLIER_NAME[next.supplier] : `A definir · sem contrato, segue ${nextSupplier ? SUPPLIER_NAME[nextSupplier] : '—'} (histórico)`],
  ];
  if (next) {
    rows.push(['Contrato assinado', next.origin === 'historico' ? 'Fornecimento histórico' : next.origin === 'proprio' ? 'Fabricação própria' : `${next.signedYear} (etapa ${next.signedRound + 1})`]);
    rows.push(['Início da vigência', String(next.startYear)]);
    rows.push(['Duração', `${plural(next.years)} (${period(next)})`]);
    rows.push(['Custo anual', fmtM(next.cost)]);
    rows.push(['Situação', `${statusText(c, next)}.`]);
  } else if (current) {
    rows.push(['Contrato atual', `${SUPPLIER_NAME[current.supplier]} · ${period(current)} · ${fmtM(current.cost)}/ano`]);
    rows.push(['Situação', Y > LAST_YEAR ? statusText(c, current) : `Sem contrato para ${Y}: negocie até o fim da temporada.`]);
  }

  return (
    <div className="space-y-4">
      <PageTitle title="Motores" sub={`Contratos negociados em ${c.year} valem a partir da temporada seguinte · motor próprio leva no mínimo 3 temporadas`}
        right={<Tabs value={tab} onChange={setTab} tabs={[{ id: 'contratos', label: 'Contratos' }, { id: 'proprio', label: 'Motor próprio' }]} />} />
      {tab === 'proprio' ? <OwnEngine /> : <>

      <div className="grid xl:grid-cols-[380px_1fr] gap-4">
        <Panel title="Seu fornecimento">
          <table className="tbl"><tbody>
            {rows.map(([l, v]) => <tr key={l}><td className="text-muted whitespace-nowrap">{l}</td><td className="font-semibold">{v}</td></tr>)}
          </tbody></table>
          <p className="text-xs text-muted mt-2">Contratos fechados agora nunca alteram o motor das corridas de {c.year}: a troca acontece automaticamente na virada para {Y}.</p>
        </Panel>

        <Panel title={open ? `Negociação · vigência a partir de ${start}` : 'Negociação encerrada'} right={open ? <Tabs value={years} onChange={setYears} tabs={Array.from({ length: MAX_ENGINE_YEARS }, (_, i) => ({ id: String(i + 1) as '1' | '2' | '3', label: plural(i + 1) }))} /> : undefined} pad={false}>
          {!open ? <div className="px-4 pb-4"><Empty>{start > LAST_YEAR ? 'Não há temporadas futuras disponíveis na era histórica.' : 'Período de negociação encerrado.'}</Empty></div> : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Fabricante</th><th>Clientes em {c.year}</th><th>Condições</th><th className="text-right">Custo/ano</th><th className="text-right">Desemp.</th><th className="text-right">Confiab.</th><th className="text-right">Relação</th><th>Situação</th><th /></tr></thead>
                <tbody>
                  {SUPPLIERS.filter((s) => supplierAvailable(s, c.year) || supplierAvailable(s, start)).map((s) => {
                    const q = engineQuote(c, pt, s, Number(years));
                    const clients = supplierClients(c, s, c.year);
                    return (
                      <tr key={s}>
                        <td className="font-semibold whitespace-nowrap">{SUPPLIER_NAME[s]}</td>
                        <td><div className="flex gap-1 flex-wrap">{clients.map((id) => <span key={id} title={c.teams[id]?.name}><TeamDot color={c.teams[id]?.color ?? '#596273'} color2={c.teams[id]?.color2} /></span>)}{!clients.length && <span className="text-muted text-xs">—</span>}</div></td>
                        <td className="text-xs whitespace-nowrap">{q.works ? 'Fábrica' : 'Cliente'} · {q.startYear}{q.endYear > q.startYear ? `–${q.endYear}` : ''} · {q.clients}/{q.capacity} vagas</td>
                        <td className="num text-right">{q.cost.toFixed(1)}</td>
                        <td className="text-right"><Rating v={q.power} /></td>
                        <td className="text-right"><Rating v={q.reliability} /></td>
                        <td className="num text-right">{q.relation.toFixed(0)}</td>
                        <td><span className={`chip text-[11px] ${DEAL_CLASS[q.status]}`} title={q.note}>{DEAL_LABEL[q.status]}</span></td>
                        <td><button className="btn-primary btn-sm" disabled={!q.ok} title={q.note} onClick={() => void sign(s)}>{q.status === 'renovacao' ? 'Renovar' : 'Assinar'}</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="text-xs text-muted px-4 py-2">Desempenho e confiabilidade esperados para {start}. Na assinatura paga-se 10% do primeiro ano; o custo anual entra nas finanças a partir do início da vigência. Com um contrato em vigor, o novo só começa depois dele, salvo rescisão negociada.</p>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Contratos da equipe" pad={false}>
        {!mine.length ? <div className="px-4 pb-4"><Empty>Nenhum contrato registrado.</Empty></div> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Fabricante</th><th>Assinado</th><th>Início</th><th>Duração</th><th className="text-right">Custo/ano</th><th>Situação</th><th /></tr></thead>
              <tbody>
                {mine.map((k) => {
                  const canRescind = k.rescindedAfter === undefined && contractEnd(k) > c.year && c.phase !== 'finished';
                  return (
                    <tr key={k.id}>
                      <td className="font-semibold">{SUPPLIER_NAME[k.supplier]}</td>
                      <td>{k.origin === 'historico' ? <span className="text-muted">histórico</span> : k.origin === 'proprio' ? <span className="text-muted">fabricação própria</span> : k.signedYear}</td>
                      <td>{k.startYear}</td>
                      <td>{plural(k.years)}{k.rescindedAfter !== undefined && contractEnd(k) >= k.startYear ? ` (até ${contractEnd(k)})` : ''}</td>
                      <td className="num text-right">{k.cost.toFixed(1)}</td>
                      <td>{statusText(c, k)}</td>
                      <td>{canRescind && <button className="btn-ghost btn-sm" onClick={() => void rescind(k)}>Rescindir ({fmtM(rescissionFee(c, k))})</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title={`Paddock: fornecedores ${c.year} → ${Y <= LAST_YEAR ? Y : '—'}`} pad={false}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Equipe</th><th>{c.year}</th><th>{Y <= LAST_YEAR ? Y : ''}</th><th>Situação</th></tr></thead>
              <tbody>
                {c.teamOrder.map((id) => {
                  const t = c.teams[id];
                  const k = Y <= LAST_YEAR ? contractFor(c, id, Y) : null;
                  const nx = Y <= LAST_YEAR ? plannedSupplier(c, id, Y) : null;
                  const change = nx && nx !== t.engine;
                  return (
                    <tr key={id} className={id === pt ? 'font-bold' : ''}>
                      <td><div className="flex items-center gap-2"><TeamDot color={t.color} color2={t.color2} /><span className="truncate">{t.name}</span></div></td>
                      <td>{SUPPLIER_NAME[t.engine]}</td>
                      <td className={change ? 'text-[#ffd60a]' : ''}>{nx ? SUPPLIER_NAME[nx] : '—'}</td>
                      <td className="text-xs text-muted">{Y > LAST_YEAR ? '—' : k ? `${k.origin === 'historico' ? 'Histórico' : `Assinado em ${k.signedYear}`} · ${statusText(c, k)}` : 'Em negociação'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="Notícias de motores">
          {!feed.length ? <Empty>Nenhuma movimentação de fornecedores ainda.</Empty> : (
            <ul className="divide-y divide-line">
              {feed.map((n) => <li key={n.id} className="py-2 text-sm">{n.text}<div className="text-[11px] text-muted">{n.year} · etapa {Math.min(n.round + 1, 30)}</div></li>)}
            </ul>
          )}
        </Panel>
      </div>
      </>}
    </div>
  );
}
