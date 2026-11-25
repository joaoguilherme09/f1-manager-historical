import { useState } from 'react';
import { fireStaff, hireStaff, renewStaff } from '../../engine/career';
import { ROLE_DESC, ROLE_NAME, staffAsk } from '../../engine/people';
import type { StaffRole } from '../../engine/types';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { PageTitle, Panel, Rating, Tabs, fmtM } from '../components/ui';

const ROLES: StaffRole[] = ['td', 'aero', 'design', 'power', 'engineer', 'pit', 'commercial'];

export default function Staff() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  const [role, setRole] = useState<StaffRole | 'all'>('all');
  const mine = Object.values(c.staff).filter((s) => s.teamId === c.playerTeamId);
  const pool = Object.values(c.staff).filter((s) => !s.teamId && (role === 'all' || s.role === role)).sort((a, b) => b.rating - a.rating);
  const total = mine.reduce((a, s) => a + s.salary, 0);
  const rivalsAvg = (r: StaffRole) => {
    const xs = Object.values(c.staff).filter((s) => s.teamId && s.teamId !== c.playerTeamId && s.role === r);
    return xs.length ? xs.reduce((a, s) => a + s.rating, 0) / xs.length : 0;
  };

  return (
    <div className="space-y-4">
      <PageTitle title="Equipe técnica" sub={`Folha anual: ${fmtM(total)} · Funcionários são fictícios, gerados pelo jogo`} />
      <Panel title="Seus funcionários" pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Função</th><th>Nome</th><th className="text-center">Avaliação</th><th className="text-center hidden sm:table-cell">Média rivais</th><th className="text-right">Salário</th><th className="text-center">Contrato</th><th></th></tr></thead>
            <tbody>
              {ROLES.flatMap((r) => mine.filter((s) => s.role === r)).map((s) => (
                <tr key={s.id}>
                  <td><div className="font-semibold">{ROLE_NAME[s.role]}</div><div className="text-[11px] text-muted max-w-[220px] whitespace-normal">{ROLE_DESC[s.role]}</div></td>
                  <td>{s.nat} {s.name} <span className="text-muted text-xs">({s.age})</span></td>
                  <td className="text-center"><Rating v={s.rating} /></td>
                  <td className="text-center num text-muted hidden sm:table-cell">{rivalsAvg(s.role).toFixed(0)}</td>
                  <td className="num text-right">{fmtM(s.salary)}</td>
                  <td className="num text-center">{s.contractEnd}</td>
                  <td className="whitespace-nowrap">
                    <button className="btn-ghost btn-sm" onClick={() => { mutate((cc) => renewStaff(cc, s.id)); toast(`Contrato de ${s.name} renovado.`, 'ok'); }}>Renovar</button>{' '}
                    <button className="btn-ghost btn-sm text-accent-soft" onClick={async () => { if (await useGame.getState().askConfirm(`Demitir ${s.name}? Haverá indenização.`)) { mutate((cc) => fireStaff(cc, s.id)); toast(`${s.name} demitido(a).`, 'ok'); } }}>Demitir</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Mercado de profissionais">
        <Tabs value={role} onChange={setRole} tabs={[{ id: 'all', label: 'Todos' }, ...ROLES.map((r) => ({ id: r, label: ROLE_NAME[r] }))]} />
        <p className="text-xs text-muted mt-2">Ao contratar para uma função já ocupada, o profissional de menor avaliação nessa função é dispensado (com indenização). Luvas de 25% do salário anual.</p>
        <div className="overflow-x-auto -mx-4 px-4 mt-2">
          <table className="tbl">
            <thead><tr><th>Função</th><th>Nome</th><th className="text-center">Avaliação</th><th className="text-right">Pede</th><th></th></tr></thead>
            <tbody>
              {pool.map((s) => (
                <tr key={s.id}>
                  <td>{ROLE_NAME[s.role]}</td>
                  <td>{s.nat} {s.name} <span className="text-muted text-xs">({s.age})</span></td>
                  <td className="text-center"><Rating v={s.rating} /></td>
                  <td className="num text-right">{fmtM(staffAsk(s))}</td>
                  <td><button className="btn-primary btn-sm" onClick={() => { const r = mutate((cc) => hireStaff(cc, s.id, staffAsk(s))); if (r) toast(r.msg, r.ok ? 'ok' : 'err'); }}>Contratar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!pool.length && <p className="text-muted text-sm py-3">Ninguém disponível nesta função no momento.</p>}
        </div>
      </Panel>
    </div>
  );
}
