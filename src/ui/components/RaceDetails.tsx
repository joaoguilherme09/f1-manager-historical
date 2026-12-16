import { useState, type ReactNode } from 'react';
import { DRIVERS } from '../../data/drivers';
import { getRegs } from '../../data/regulations';
import { eventRegs } from '../../engine/tyres';
import { COMPOUND_NAMES } from '../../data/tyres';
import { SEASONS } from '../../data/seasons';
import { TRACK_INFO } from '../../data/trackInfo';
import { getTrack } from '../../data/tracks';
import { computeAttrs, overallScore, trackScore } from '../../engine/car';
import { fmtLap, tyreModel } from '../../engine/race';
import type { Career } from '../../engine/types';
import { useGame } from '../../store/game';
import { EventSummary, ResultRows } from './ResultTable';
import TrackArt, { isSchematic } from './TrackArt';
import { Empty, Meter, Tabs, TeamDot, Tyre } from './ui';

type Tab = 'track' | 'team' | 'result' | 'history';

const km = (v: number, digits: number) => `${v.toFixed(digits).replace('.', ',')} km`;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bg-panel2 rounded-lg px-3 py-2 min-w-0">
      <div className="text-[11px] uppercase tracking-wider text-muted font-semibold">{label}</div>
      <div className="font-bold text-sm">{children}</div>
    </div>
  );
}

// Vencedores neste circuito ao longo da carreira (temporadas anteriores + atual), do mais recente ao mais antigo.
function pastWinners(c: Career, trackId: string) {
  const out: { key: string; year: number; gp: string; d: string; team: string; mine: boolean }[] = [];
  for (const h of c.history) {
    if (h.year === c.year) continue; // a temporada atual vem de c.results
    const def = SEASONS[h.year]; // nome da equipe: o da época (resumo da temporada), inclusive de novas equipes
    h.winners.forEach((w, i) => {
      if (def?.calendar[i]?.track !== trackId) return;
      out.push({ key: `${h.year}-${i}`, year: h.year, gp: w.gp, d: w.d, team: h.constructors.find((t) => t.t === w.t)?.name ?? def.teams.find((t) => t.id === w.t)?.name ?? w.t, mine: w.t === h.teamId });
    });
  }
  for (const r of c.results) {
    if (r.track !== trackId) continue;
    const w = r.race[0];
    out.push({ key: `${c.year}-${r.round}`, year: c.year, gp: r.gp, d: w.d, team: c.teams[w.t]?.name ?? w.t, mine: w.t === c.playerTeamId });
  }
  return out.reverse();
}

export default function RaceDetails({ c, round, onGo }: { c: Career; round: number; onGo: (round: number) => void }) {
  const setScreen = useGame((s) => s.setScreen);
  const ev = c.calendar[round];
  const track = getTrack(ev.track);
  const info = TRACK_INFO[track.id];
  const regs = eventRegs(c.year, round);
  const res = c.results.find((r) => r.round === round);
  const [tab, setTab] = useState<Tab>(res ? 'result' : 'track');
  const next = round === c.round && c.phase === 'season';

  const tm = tyreModel(regs, track);
  const forecast = next ? c.weekend?.forecast.find((f) => f.session === 'Corrida') : undefined;
  const rain = forecast?.rainChance ?? track.rain * 0.6; // mesma base usada em createWeekend
  const scores = c.teamOrder.map((t) => {
    const a = computeAttrs(c.teams[t], c.year);
    return { t, here: trackScore(a, track), all: overallScore(a) };
  });
  const here = [...scores].sort((a, b) => b.here - a.here);
  const all = [...scores].sort((a, b) => b.all - a.all);
  const rank = here.findIndex((x) => x.t === c.playerTeamId) + 1;
  const diff = all.findIndex((x) => x.t === c.playerTeamId) + 1 - rank;
  const bias = track.power - track.downforce;
  const tips = [
    `Favorece ${bias > 0.15 ? 'velocidade de reta e aceleração' : bias < -0.15 ? 'downforce e velocidade em curva' : 'um carro equilibrado entre reta e curva'}.`,
    track.overtaking <= 0.25 ? 'Ultrapassar é muito difícil: priorize a classificação.' : track.overtaking >= 0.6 ? 'Há boas chances de ultrapassagem: largar atrás não é o fim.' : 'Ultrapassar é possível, mas exige diferença de ritmo.',
    track.tyreWear >= 1.15 ? 'Desgaste alto: a simulação de corrida nos treinos ajuda a poupar pneus.' : track.tyreWear <= 0.85 ? 'Desgaste baixo: dá para alongar os stints.' : 'Desgaste de pneus moderado.',
    ...(track.sc >= 0.55 ? ['Abandonos costumam trazer o Safety Car: fique pronto para parar nos boxes.'] : []),
    ...(track.pitLoss >= 24 ? ['Parar nos boxes custa caro: evite paradas extras.'] : []),
  ];
  const winners = tab === 'history' ? pastWinners(c, track.id) : [];
  const tabs: { id: Tab; label: string }[] = [
    ...(res ? [{ id: 'result' as const, label: '🏁 Resultado' }] : []),
    { id: 'track', label: '🗺️ Circuito' }, { id: 'team', label: '🏎️ Sua equipe aqui' }, { id: 'history', label: '🏆 Histórico' },
  ];

  return (
    <div className="space-y-4">
      <div className="relative isolate rounded-xl border border-line bg-[#0d1016] overflow-hidden">
        <div className="stripe absolute inset-0 opacity-40" />
        <TrackArt track={track} className="relative w-full h-44 sm:h-64 p-3" />
        <div className="relative flex flex-wrap items-end justify-between gap-2 px-4 pb-3">
          <div>
            <div className="text-xl font-black leading-tight">{track.name}</div>
            <div className="text-sm text-muted">{info && info.city !== track.country ? `${info.city}, ` : ''}{track.country}</div>
          </div>
          <div className="flex flex-wrap gap-1">
            {ev.sprint && <span className="chip bg-[#ff9f0a]/20 text-[#ff9f0a]">Sprint · {ev.sprintLaps} voltas</span>}
            {track.street && <span className="chip bg-panel2">Circuito de rua</span>}
            {isSchematic(track.id) && <span className="chip bg-panel2 text-muted">Mapa esquemático</span>}
          </div>
        </div>
      </div>

      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'track' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Fact label="Voltas">{track.laps}</Fact>
            <Fact label="Extensão">{km(track.lengthKm, 3)}</Fact>
            <Fact label="Distância">{km(track.laps * track.lengthKm, 1)}</Fact>
            <Fact label="Volta de ref.*">{fmtLap(track.baseLap * regs.lapFactor)}</Fact>
            {info?.corners && <Fact label="Curvas">{info.corners}</Fact>}
            {info && <Fact label="Na F1 desde">{info.since}</Fact>}
            <Fact label="Perda nos boxes">{track.pitLoss} s</Fact>
            <Fact label={forecast ? 'Previsão de chuva' : 'Chance de chuva'}>{rain >= 0.5 ? '🌧️' : rain >= 0.2 ? '🌦️' : '☀️'} {Math.round(rain * 100)}%</Fact>
            {info && <div className="col-span-2"><Fact label="Trecho famoso">{info.spot}</Fact></div>}
          </div>
          {info && <p className="text-sm border-l-2 border-accent pl-3">{info.fact}</p>}
          <div>
            <div className="font-bold mb-2">DNA da pista</div>
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-3">
              {([['Motor e reta', track.power, '#ff9f0a'], ['Downforce', track.downforce, '#0a84ff'], ['Desgaste de pneus', track.tyreWear / 1.4, '#ff453a'],
                ['Facilidade de ultrapassar', track.overtaking, '#30d158'], ['Propensão a Safety Car', track.sc, '#ffd60a']] as const).map(([label, v, color]) => (
                <Meter key={label} label={label} value={v * 100} color={color} showValue={false} />
              ))}
            </div>
          </div>
          <div>
            <div className="font-bold">Durabilidade dos pneus</div>
            <div className="text-xs text-muted mb-2">Compostos secos levados pela {regs.tyreSupplier} a este GP{regs.tyreHistorical ? '' : ' (seleção padrão da temporada — sem dado histórico cadastrado)'} · voltas até a queda brusca de rendimento</div>
            <div className="flex flex-wrap gap-4">
              {regs.dryCompounds.map((k) => (
                <div key={k} className="flex items-center gap-2 text-sm"><Tyre c={k} regs={regs} /><span>{regs.compoundNames[k]}: <b className="num">{tm.cliff[k] >= track.laps ? 'corrida toda' : `~${Math.round(tm.cliff[k])}`}</b></span></div>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-muted">Gama {c.year}: {getRegs(c.year).dryCompounds.map((k) => COMPOUND_NAMES[k]).join(', ')}, Intermediário e Chuva extrema. Intermediário e chuva extrema estão disponíveis em todos os GPs.</p>
          <p className="text-[11px] text-muted">*Tempo de referência do simulador para {c.year}, não é recorde oficial.</p>
        </div>
      )}

      {tab === 'team' && (
        <div className="space-y-4">
          <div className="bg-panel2 rounded-lg p-4">
            <div className="text-xs text-muted uppercase tracking-wider">Seu carro atual nesta pista</div>
            <div className="flex items-baseline gap-3"><span className="text-4xl font-black num">{rank}º</span><span className="text-sm text-muted">de {here.length} equipes</span></div>
            <div className={`text-sm font-semibold ${diff > 0 ? 'text-[#30d158]' : diff < 0 ? 'text-accent-soft' : 'text-muted'}`}>
              {diff === 0 ? 'Mesma posição do ranking geral de carros' : `${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'posição' : 'posições'} ${diff > 0 ? 'melhor' : 'pior'} que no ranking geral de carros`}
            </div>
          </div>
          <div className="space-y-1">
            {here.map((x, i) => (
              <div key={x.t} className={`flex items-center gap-2 text-sm px-2 py-1 rounded ${x.t === c.playerTeamId ? 'bg-accent/10 font-bold' : ''}`}>
                <span className="num w-6 text-muted">{i + 1}</span><TeamDot color={c.teams[x.t].color} color2={c.teams[x.t].color2} />
                <span className="flex-1 truncate">{c.teams[x.t].name}</span><span className="num">{x.here.toFixed(1)}</span>
              </div>
            ))}
          </div>
          <div>
            <div className="font-bold mb-2">Dicas do engenheiro</div>
            <ul className="space-y-1 text-sm">{tips.map((t) => <li key={t} className="flex gap-2"><span className="text-accent">▸</span>{t}</li>)}</ul>
          </div>
        </div>
      )}

      {tab === 'result' && res && (
        <div className="space-y-3">
          <EventSummary c={c} ev={res} />
          <ResultRows c={c} rows={res.race} />
          {res.sprint && <><div className="font-bold">Sprint</div><ResultRows c={c} rows={res.sprint} kind="sprint" /></>}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-1">
          <p className="text-xs text-muted mb-2">Vencedores neste circuito durante a sua carreira.</p>
          {!winners.length && <Empty>Nenhuma corrida disputada aqui ainda. Esta história começa com você.</Empty>}
          {winners.map((w) => (
            <div key={w.key} className={`flex items-center gap-3 text-sm rounded-lg px-3 py-2 ${w.mine ? 'bg-accent/10' : 'bg-panel2'}`}>
              <span className="num font-black">{w.year}</span>
              <div className="min-w-0 flex-1"><div className="font-bold truncate">{DRIVERS[w.d]?.nat} {DRIVERS[w.d]?.name ?? w.d}</div><div className="text-xs text-muted truncate">{w.team} · {w.gp}</div></div>
              {w.mine && <span className="chip bg-accent text-white">SUA VITÓRIA</span>}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
        <button className="btn-ghost btn-sm" disabled={round === 0} onClick={() => onGo(round - 1)} aria-label="Etapa anterior">←</button>
        {next
          ? <button className="btn-primary" onClick={() => setScreen('weekend')}>{c.weekend ? 'Continuar fim de semana' : 'Ir para o fim de semana'}</button>
          : <span className="text-xs text-muted">Etapa {round + 1} de {c.calendar.length}</span>}
        <button className="btn-ghost btn-sm" disabled={round === c.calendar.length - 1} onClick={() => onGo(round + 1)} aria-label="Próxima etapa">→</button>
      </div>
    </div>
  );
}
