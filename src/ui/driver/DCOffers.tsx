import { acceptOffer, endSeason } from '../../engine/driverCareer';
import { f1Benchmark } from '../../engine/driverCareer/offers';
import type { DCOffer, DCSeasonRecord } from '../../engine/driverCareer/types';
import { useGame } from '../../store/game';
import { useDC } from '../../store/driverCareer';
import { PageTitle, Panel, Rating, Stat } from '../components/ui';
import { AttrList, useDCareer } from './components';

const KIND: Record<DCOffer['kind'], string> = { renovacao: 'Permanecer', 'equipe-f2': 'Outra equipe', f1: 'Fórmula 1', 'vaga-f2': 'Seguir na categoria' };

function Summary({ s }: { s: DCSeasonRecord }) {
  const m = s.teammate;
  return (
    <Panel title={`Resumo ${s.series} ${s.year}`}>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <Stat label="Campeonato" value={`${s.champPos}º`} sub={`de ${s.field}`} accent />
        <Stat label="Pontos" value={s.points} />
        <Stat label="Vitórias" value={s.wins} />
        <Stat label="Pódios" value={s.podiums} />
        <Stat label="Poles" value={s.poles} />
      </div>
      <div className="grid lg:grid-cols-2 gap-4 mt-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-muted font-semibold mb-2">Evolução dos atributos</div>
          <AttrList attrs={s.attrsEnd} base={s.attrsStart} />
        </div>
        <div>
          <div className="text-xs uppercase tracking-wider text-muted font-semibold mb-2">Contra o companheiro de equipe</div>
          {m ? (
            <div className="bg-panel2 rounded-lg p-3 text-sm space-y-1">
              <div className="font-semibold">{m.name}</div>
              <div>Campeonato: <b>{s.champPos}º</b> × {m.champPos}º</div>
              <div>Pontos: <b>{s.points}</b> × {m.points}</div>
              <div>Classificação: <b>{m.quali[0]}</b> × {m.quali[1]}</div>
              <div>Corridas (à frente): <b>{m.race[0]}</b> × {m.race[1]}</div>
            </div>
          ) : <p className="text-sm text-muted">Sem companheiro fixo nesta temporada.</p>}
          <div className="text-xs text-muted mt-3">Campeão: {s.champion.name} ({s.champion.team}, {s.champion.pts} pts) · Equipes: {s.teamChampion.name}</div>
          <div className="text-xs text-muted">{s.races} corridas · {s.fastestLaps} voltas mais rápidas · {s.dnfs} abandonos · melhor resultado {s.bestFinish ? `${s.bestFinish}º` : '—'}</div>
        </div>
      </div>
    </Panel>
  );
}

/** Propostas e contratos: contrato atual, fim de temporada e oportunidades de carreira. */
export default function DCOffers() {
  const dc = useDCareer();
  const { mutate, setScreen, saveNow } = useDC();
  const toast = useGame((s) => s.toast), askConfirm = useGame((s) => s.askConfirm);
  const k = dc.contract;
  const closed = dc.seasons.find((s) => s.year === dc.year && s.category === dc.category);
  const bench = f1Benchmark(dc);
  const close = () => { const err = mutate((d) => endSeason(d)); if (err) toast(err, 'err'); };
  const accept = async (o: DCOffer) => {
    if (!(await askConfirm(`Aceitar: ${o.teamName} (${o.category === 'F1' ? 'Fórmula 1' : 'categoria de base'}) para ${o.startYear}? As outras propostas serão recusadas.`))) return;
    const err = mutate((d) => acceptOffer(d, o.id));
    if (err) { toast(err, 'err'); return; }
    try { await saveNow(); } catch (e) { toast((e as Error).message, 'err'); }
    toast(`Temporada ${dc.year} começou!`, 'ok');
    setScreen('dashboard');
  };
  return (
    <div>
      <PageTitle title="Propostas e contratos" sub={dc.phase === 'season' ? 'As oportunidades aparecem no fim da temporada' : dc.phase === 'finished' ? 'Carreira concluída' : 'Fim de temporada'} />
      <div className="grid lg:grid-cols-3 gap-3">
        <Panel title="Contrato atual" className="lg:col-span-2">
          {k ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
              <div className="bg-panel2 rounded-lg p-2"><div className="text-[11px] text-muted">Equipe</div><b>{k.teamName}</b></div>
              <div className="bg-panel2 rounded-lg p-2"><div className="text-[11px] text-muted">Categoria</div><b>{k.category === 'F1' ? 'Fórmula 1' : 'F2 / GP2'}</b></div>
              <div className="bg-panel2 rounded-lg p-2"><div className="text-[11px] text-muted">Vigência</div><b className="num">{k.startYear}–{k.endYear}</b></div>
              <div className="bg-panel2 rounded-lg p-2"><div className="text-[11px] text-muted">Salário</div><b className="num">{k.salary ? `US$ ${k.salary.toFixed(1)} mi` : '—'}</b></div>
            </div>
          ) : <p className="text-sm text-muted">Sem contrato.</p>}
        </Panel>
        <Panel title="Radar da F1">
          <div className="text-sm">Sua avaliação: <Rating v={bench.overall} /></div>
          <div className="text-xs text-muted mt-1">Grid da F1 {dc.world.year}: mais fraco <b className="num">{bench.weakest.toFixed(0)}</b> · mediana <b className="num">{bench.median.toFixed(0)}</b>. Você supera {bench.pct}% dos titulares.</div>
          <div className="text-[11px] text-muted mt-2">Vaga na F1 exige vaga real e desempenho: título sozinho não garante.</div>
        </Panel>
      </div>

      {dc.phase === 'seasonEnd' && !closed && (
        <Panel title="Temporada concluída" className="mt-4">
          <p className="text-sm text-muted">Todas as etapas foram disputadas. Encerre a temporada para ver o resumo completo, a evolução final e as propostas.</p>
          <button className="btn-primary mt-3" onClick={close}>Encerrar temporada {dc.year}</button>
        </Panel>
      )}
      {closed && <div className="mt-4"><Summary s={closed} /></div>}
      {dc.phase === 'seasonEnd' && closed && (
        <Panel title={`Oportunidades para ${dc.year + 1}`} className="mt-4">
          {!dc.offers.length && <p className="text-sm text-muted">Nenhuma proposta.</p>}
          <div className="grid md:grid-cols-2 gap-3">
            {dc.offers.map((o) => (
              <div key={o.id} className={`rounded-xl p-4 border ${o.category === 'F1' ? 'border-accent bg-accent/10' : 'border-line bg-panel2'}`}>
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-8 rounded" style={{ background: o.color }} />
                  <div className="min-w-0 flex-1"><div className="font-bold truncate">{o.teamName}</div><div className="text-[11px] text-muted">{KIND[o.kind]} · {o.category === 'F1' ? 'Fórmula 1' : 'F2 / GP2'}</div></div>
                  {o.category === 'F1' && <span className="chip bg-accent text-white">F1</span>}
                </div>
                <div className="text-sm mt-3 space-y-0.5">
                  <div><span className="text-muted">Vaga:</span> {o.seat}</div>
                  <div><span className="text-muted">Situação:</span> {o.status}</div>
                  <div><span className="text-muted">Contrato:</span> {o.years} temporada{o.years > 1 ? 's' : ''}{o.salary ? ` · US$ ${o.salary.toFixed(1)} mi/ano` : ' · sem salário'}</div>
                  <div><span className="text-muted">Início:</span> {o.startYear}</div>
                  <div className="text-xs text-muted pt-1">{o.note}</div>
                </div>
                <button className="btn-primary w-full mt-3" onClick={() => accept(o)}>Aceitar</button>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {dc.phase === 'finished' && (
        <Panel title="Fim da era histórica" className="mt-4">
          <p className="text-sm text-muted">O jogo cobre as temporadas de 2010 a 2021. Sua carreira está registrada no histórico e nas estatísticas.</p>
        </Panel>
      )}
    </div>
  );
}
