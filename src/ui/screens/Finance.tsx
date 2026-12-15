import { getRegs } from '../../data/regulations';
import { capRemaining } from '../../engine/car';
import { raceFinance } from '../../engine/career';
import { SUPPLIER_NAME } from '../../data/regulations';
import { LAST_YEAR } from '../../data/seasons';
import { contractFor, plannedSupplier } from '../../engine/engines';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { LineChart } from '../components/Charts';
import { Meter, PageTitle, Panel, Stat, TeamDot, fmtM } from '../components/ui';

export default function Finance() {
  const c = useCareer();
  const team = c.teams[c.playerTeamId];
  const f = raceFinance(c, team);
  const regs = getRegs(c.year);
  const cap = capRemaining(c, team);
  const races = c.calendar.length;
  const labels = team.ledger.map((l) => c.calendar[l.round]?.track ? `E${l.round + 1}` : '');
  const items: [string, number, boolean][] = [
    ['Patrocinadores', f.items.sponsors, true], ['Premiação (posição do ano anterior)', f.items.prize, true], ['Aporte dos donos/fábrica', f.items.owner, true],
    ['Operações e logística', -f.items.ops, false], ['Salários da equipe técnica', -f.items.staff, false], ['Salários dos pilotos', -f.items.drivers, false],
    ['Fornecimento de motor', -f.items.engine, false], ['Manutenção das instalações', -f.items.upkeep, false],
    ...(f.items.ownEngine ? [['Motor próprio (P&D e manutenção)', -f.items.ownEngine, false] as [string, number, boolean]] : []),
  ];
  const budgets = c.teamOrder.map((t) => c.teams[t]).sort((a, b) => b.budget - a.budget);
  const setScreen = useGame((s) => s.setScreen);
  const engNow = contractFor(c, team.id, c.year);
  const engNext = c.year < LAST_YEAR ? contractFor(c, team.id, c.year + 1) : null;
  const nextSup = c.year < LAST_YEAR ? plannedSupplier(c, team.id, c.year + 1) : null;
  return (
    <div className="space-y-4">
      <PageTitle title="Finanças" sub="Valores em milhões de dólares" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Saldo" value={fmtM(team.balance)} accent={team.balance < 0} />
        <Stat label="Orçamento anual" value={fmtM(team.budget)} sub={`Prestígio ${team.prestige.toFixed(0)}`} />
        <Stat label="Resultado por GP" value={fmtM(f.income - f.expense)} sub="antes de P&D e obras" />
        <Stat label="Projeção até o fim" value={fmtM(team.balance + (f.income - f.expense) * (races - c.round))} sub={`${races - c.round} GPs restantes`} />
      </div>
      {cap !== null && (
        <Panel title={`Teto orçamentário ${c.year}`}>
          <Meter label={`Gasto contabilizado: ${fmtM(team.seasonSpend)} de ${fmtM(regs.budgetCap!)}`} value={team.seasonSpend} max={regs.budgetCap!} showValue={false} color={cap < 10 ? '#ff453a' : '#e10600'} />
          <p className="text-xs text-muted mt-2">Contam no teto: operações, salários da equipe técnica, manutenção, projetos de P&D e obras. Salários de pilotos e motor ficam de fora. Sem margem no teto, novos projetos são bloqueados.</p>
        </Panel>
      )}
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Fluxo por GP">
          <table className="tbl"><tbody>
            {items.map(([l, v, inc]) => <tr key={l}><td>{l}</td><td className={`num text-right ${inc ? 'text-[#30d158]' : 'text-accent-soft'}`}>{v >= 0 ? '+' : ''}{v.toFixed(2)}</td></tr>)}
            <tr><td className="font-bold">Saldo por GP</td><td className="num text-right font-bold">{(f.income - f.expense).toFixed(2)}</td></tr>
          </tbody></table>
          <p className="text-xs text-muted mt-2">Projetos de desenvolvimento e obras são pagos no início. Acidentes geram custos de reparo.</p>
        </Panel>
        <Panel title="Contratos de motor" right={<button className="btn-ghost btn-sm" onClick={() => setScreen('engines')}>Negociar</button>}>
          <table className="tbl"><tbody>
            <tr><td>{c.year} · {SUPPLIER_NAME[team.engine]}</td><td className="num text-right">{engNow ? fmtM(engNow.cost) : '—'}/ano</td></tr>
            {c.year < LAST_YEAR && <tr><td>{c.year + 1} · {nextSup ? SUPPLIER_NAME[nextSup] : '—'}{engNext ? '' : ' (sem contrato)'}</td><td className="num text-right">{engNext ? `${fmtM(engNext.cost)}/ano` : 'a negociar'}</td></tr>}
          </tbody></table>
          <p className="text-xs text-muted mt-2">O custo do motor é cobrado por GP conforme o contrato vigente; o contrato assinado para a próxima temporada só pesa no caixa a partir dela.</p>
        </Panel>
        <Panel title="Evolução do saldo">
          <LineChart series={[{ name: 'Saldo', color: '#e10600', values: team.ledger.map((l) => l.balance) }]} labels={labels} unit="mi" />
        </Panel>
      </div>
      <Panel title="Orçamentos do grid">
        <div className="space-y-1.5">
          {budgets.map((t) => (
            <div key={t.id} className={`flex items-center gap-2 text-sm ${t.id === c.playerTeamId ? 'font-bold' : ''}`}>
              <TeamDot color={t.color} /><span className="w-40 truncate">{t.name}</span>
              <div className="flex-1 h-2.5 bg-panel2 rounded-full"><div className="h-full rounded-full" style={{ width: `${(t.budget / budgets[0].budget) * 100}%`, background: t.id === c.playerTeamId ? '#e10600' : '#596273' }} /></div>
              <span className="num w-14 text-right">{t.budget.toFixed(0)}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
