import { DRIVERS } from '../../data/drivers';
import { getRegs } from '../../data/regulations';
import { closeSeason, standings, startNextSeason } from '../../engine/career';
import { gridFor } from '../../engine/grid';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import CarSvg from '../components/CarSvg';
import { PageTitle, Panel, Stat, TeamDot, ord } from '../components/ui';

export default function SeasonEnd() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), setScreen = useGame((s) => s.setScreen);
  const closed = c.history.some((h) => h.year === c.year);
  const st = standings(c);
  const pos = st.constructors.findIndex((x) => x.t === c.playerTeamId) + 1;

  if (c.phase === 'finished') {
    const s = c.stats;
    return (
      <div className="space-y-4">
        <PageTitle title="🏆 Fim da Era Histórica" sub={`${c.name} · ${c.startYear}–${c.year}`} />
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <Stat label="Temporadas" value={c.history.length} /><Stat label="GPs" value={s.races} /><Stat label="Vitórias" value={s.wins} />
          <Stat label="Pódios" value={s.podiums} /><Stat label="Títulos pilotos" value={s.titles} /><Stat label="Títulos construtores" value={s.cTitles} />
        </div>
        <Panel title="Sua trajetória">
          {c.history.map((h) => <div key={h.year} className="flex justify-between text-sm py-1 border-b border-line/50"><span>{h.year} · {h.teamName}</span><span>{ord(h.playerPos)} · {h.playerPoints} pts</span></div>)}
        </Panel>
        <button className="btn-primary" onClick={() => setScreen('history')}>Ver histórico completo</button>
      </div>
    );
  }

  if (!closed) {
    const champ = st.drivers[0], cc = st.constructors[0];
    return (
      <div className="space-y-4">
        <PageTitle title={`Temporada ${c.year} encerrada`} sub="Classificação final" />
        <div className="grid sm:grid-cols-3 gap-3">
          <Stat label="Campeão mundial" value={DRIVERS[champ.d].name} sub={`${champ.pts} pts · ${c.teams[champ.t]?.name}`} />
          <Stat label="Campeã de construtores" value={c.teams[cc.t].name} sub={`${cc.pts} pts`} />
          <Stat label="Sua equipe" value={ord(pos)} sub={`Objetivo: ${ord(c.board.objective)}`} accent={pos <= c.board.objective} />
        </div>
        <Panel title="Construtores">
          {st.constructors.map((t, i) => <div key={t.t} className={`flex items-center gap-2 py-1 text-sm ${t.t === c.playerTeamId ? 'font-bold text-accent-soft' : ''}`}><span className="num w-6">{i + 1}</span><TeamDot color={c.teams[t.t].color} />{c.teams[t.t].name}<span className="num ml-auto">{t.pts}</span></div>)}
        </Panel>
        <button className="btn-primary text-base" onClick={() => mutate((cc2) => closeSeason(cc2))}>Concluir temporada e avaliar a diretoria →</button>
      </div>
    );
  }

  if (c.phase === 'jobMarket') {
    const next = { teams: gridFor(c, c.year + 1) }; // grid dinâmico: inclui as novas equipes
    return (
      <div className="space-y-4">
        <PageTitle title="Mercado de trabalho" sub={c.pendingMessage ?? ''} />
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {(c.jobOffers ?? []).map((id) => {
            const t = next.teams.find((x) => x.id === id)!;
            return (
              <div key={id} className="panel p-3">
                <div className="font-bold">{t.name}</div>
                <div className="text-xs text-muted">{t.chassis} · {t.engineLabel} · orçamento {t.budget}</div>
                <CarSvg year={c.year + 1} teamId={t.id} color={t.color} color2={t.color2} className="w-full" />
                <button className="btn-primary w-full" onClick={() => { mutate((cc2) => startNextSeason(cc2, id)); setScreen('hq'); }}>Aceitar proposta</button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const nextRegs = getRegs(c.year + 1);
  const last = c.history[c.history.length - 1];
  return (
    <div className="space-y-4">
      <PageTitle title={`Rumo a ${c.year + 1}`} sub={`${c.teams[c.playerTeamId].name}: ${ord(last.playerPos)} em ${c.year} (objetivo ${ord(last.objective)})`} />
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title={`O que muda em ${c.year + 1}`}>
          <ul className="space-y-1 text-sm">{nextRegs.notes.map((n) => <li key={n}>▸ {n}</li>)}</ul>
          <p className="text-xs text-muted mt-3">Equipes, pilotos, chassis e calendário seguem a história de {c.year + 1}, com as mudanças desta carreira (novas equipes, compras e saídas: veja <b>Grid &amp; equipes</b>). Parte do seu desenvolvimento ({Math.round(nextRegs.carryOver * 100)}% de aproveitamento) passa para o carro novo.</p>
        </Panel>
        <Panel title="Antes de virar a temporada">
          <ul className="text-sm space-y-1 text-muted">
            <li>• Renove ou contrate pilotos em <b className="text-white">Pilotos</b>/<b className="text-white">Mercado</b> (vagas vazias são preenchidas automaticamente).</li>
            <li>• Contratos de funcionários vencidos são renovados com +5%.</li>
            <li>• Projetos de P&D em andamento são descartados no carro novo.</li>
          </ul>
          <div className="flex flex-wrap gap-2 mt-4">
            <button className="btn-ghost" onClick={() => setScreen('drivers')}>Revisar pilotos</button>
            <button className="btn-primary" onClick={() => { mutate((cc2) => startNextSeason(cc2)); setScreen('hq'); }}>Começar temporada {c.year + 1} →</button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
