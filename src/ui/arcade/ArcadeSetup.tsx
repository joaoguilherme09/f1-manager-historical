import { useEffect, useMemo, useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { getRegs } from '../../data/regulations';
import {
  type GearMode, type Records, arcadeCompounds, arcadeTracks, arcadeYears, buildSpec, fmtLap, loadRecords, missingTracks, practiceMinutes,
  recordKey, seasonEntries, seasonTeam, tyreContext,
} from '../../engine/arcade';
import { arcadeKV, useArcade } from '../../store/arcade';
import { Panel, TeamDot, Tyre } from '../components/ui';
import CarPreview from './CarPreview';
import { KEY_HELP } from './input';

const clampChoice = <T,>(list: T[], v: T | undefined, fb: T) => (v !== undefined && list.includes(v) ? v : fb);

/** Seleção do treino livre: temporada, circuito, carro, piloto, pneus, combustível e assistências. */
export default function ArcadeSetup() {
  const settings = useArcade((s) => s.settings), career = useArcade((s) => s.career), start = useArcade((s) => s.start);
  const last = settings.last ?? {};
  const years = arcadeYears();
  const [year, setYear] = useState<number>(career?.year ?? clampChoice(years, last.year, years[years.length - 1]));
  const tracks = useMemo(() => arcadeTracks(year), [year]);
  const [trackId, setTrackId] = useState<string>(career?.trackId ?? clampChoice(tracks.map((t) => t.id), last.trackId, tracks[0]?.id));
  const teams = useMemo(() => seasonEntries(year), [year]);
  const [teamId, setTeamId] = useState<string>(career?.teamId ?? clampChoice(teams.map((t) => t.id), last.teamId, teams[0]?.id));
  const team = teams.find((t) => t.id === teamId) ?? teams[0];
  const driverList = career?.drivers ?? team?.drivers ?? [];
  const [driverId, setDriverId] = useState<string>(clampChoice(driverList, last.driverId, driverList[0]));
  const compounds = useMemo(() => (trackId ? arcadeCompounds(year, trackId) : []), [year, trackId]);
  const [compound, setCompound] = useState(clampChoice(compounds, last.compound, compounds[0]));
  const [fuel, setFuel] = useState(last.fuel ?? 30);
  const [gearMode, setGearMode] = useState<GearMode>(settings.gearMode);
  const [pitAssist, setPitAssist] = useState(settings.pitAssist);
  const [minutes, setMinutes] = useState(settings.minutes);
  const [records, setRecords] = useState<Records>({});

  useEffect(() => { void loadRecords(arcadeKV).then(setRecords).catch(() => undefined); }, []);
  // mantém as escolhas válidas quando a temporada/circuito/equipe mudam
  useEffect(() => { if (!tracks.some((t) => t.id === trackId)) setTrackId(tracks[0]?.id); }, [tracks]);
  useEffect(() => { if (!teams.some((t) => t.id === teamId)) setTeamId(teams[0]?.id); }, [teams]);
  useEffect(() => { if (!driverList.includes(driverId)) setDriverId(driverList[0]); }, [driverList.join()]);
  useEffect(() => { if (!compounds.includes(compound)) setCompound(compounds[0]); }, [compounds.join()]);

  const spec = useMemo(() => {
    if (!trackId || !teamId || !driverId || !DRIVERS[driverId]) return null;
    try {
      const t = career?.overrides.team ?? seasonTeam(year, teamId);
      return buildSpec({ year, trackId, team: t, driverId, ratings: career?.overrides.ratings ?? career?.overrides.ratingsBy?.[driverId] });
    } catch { return null; }
  }, [year, trackId, teamId, driverId, career]);
  const regs = getRegs(year);
  const rec = trackId && teamId ? records[recordKey(year, trackId, teamId)] : undefined;
  const missing = missingTracks(year);
  const tyreRegs = useMemo(() => (trackId ? tyreContext(year, trackId).regs : undefined), [year, trackId]);

  const go = () => {
    if (!spec || !compound) return;
    start({
      setup: { year, trackId, teamId, driverId, compound, fuel, gearMode, pitAssist, minutes, source: career?.source ?? { kind: 'free' } },
      overrides: career?.overrides,
    });
  };

  const sel = 'w-full rounded-lg bg-panel2 border border-line px-3 py-2 text-sm';
  return (
    <div className="grid lg:grid-cols-[1fr_340px] gap-4">
      <div className="space-y-4">
        <Panel title="Sessão">
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-xs text-muted">Temporada
              <select className={sel} value={year} disabled={!!career} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
            </label>
            <label className="text-xs text-muted">Circuito
              <select className={sel} value={trackId} disabled={!!career} onChange={(e) => setTrackId(e.target.value)}>{tracks.map((t) => <option key={t.id} value={t.id}>{t.flag} {t.gp} — {t.name}</option>)}</select>
            </label>
            <label className="text-xs text-muted">Equipe e carro
              <select className={sel} value={teamId} disabled={!!career} onChange={(e) => setTeamId(e.target.value)}>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            </label>
            <label className="text-xs text-muted">Piloto
              <select className={sel} value={driverId} onChange={(e) => setDriverId(e.target.value)}>{driverList.map((d) => <option key={d} value={d}>{DRIVERS[d]?.nat} {DRIVERS[d]?.name ?? d}</option>)}</select>
            </label>
          </div>
          {missing.length > 0 && <p className="text-[11px] text-muted mt-2">Sem traçado navegável nesta versão: {missing.join(', ')}.</p>}
          {career && <p className="text-[11px] text-[#ffd60a] mt-2">Aberto a partir da sua carreira: carro com o desenvolvimento atual. Nesta etapa, os tempos ficam no histórico da pilotagem e não alteram o fim de semana simulado.</p>}
        </Panel>
        <Panel title="Carro na garagem">
          <div className="text-xs text-muted mb-1">Pneus (seleção do GP)</div>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {compounds.map((c) => (
              <button key={c} onClick={() => setCompound(c)} className={`rounded-lg px-2 py-1 border ${compound === c ? 'border-accent bg-accent/15' : 'border-line bg-panel2'}`}>
                <Tyre c={c} regs={tyreRegs} size={24} />
              </button>
            ))}
          </div>
          <div className="text-xs text-muted flex justify-between"><span>Combustível</span><span className="num">{fuel} kg</span></div>
          <input type="range" min={10} max={regs.fuelKg} value={fuel} onChange={(e) => setFuel(Number(e.target.value))} className="w-full" />
          <div className="grid sm:grid-cols-3 gap-3 mt-3">
            <div>
              <div className="text-xs text-muted mb-1">Câmbio</div>
              <div className="flex gap-1">{(['auto', 'manual'] as GearMode[]).map((g) => <button key={g} className={`btn-sm btn flex-1 ${gearMode === g ? 'bg-accent text-white' : 'bg-panel2 border border-line'}`} onClick={() => setGearMode(g)}>{g === 'auto' ? 'Automático' : 'Manual'}</button>)}</div>
            </div>
            <div>
              <div className="text-xs text-muted mb-1">Boxes</div>
              <div className="flex gap-1">{[true, false].map((v) => <button key={String(v)} className={`btn-sm btn flex-1 ${pitAssist === v ? 'bg-accent text-white' : 'bg-panel2 border border-line'}`} onClick={() => setPitAssist(v)}>{v ? 'Assistido' : 'Manual'}</button>)}</div>
            </div>
            <div>
              <div className="text-xs text-muted mb-1">Duração</div>
              <select className={sel} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                {[...new Set([10, 20, 30, 60, practiceMinutes(year)])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} min{m === practiceMinutes(year) ? ' (oficial)' : ''}</option>)}
              </select>
            </div>
          </div>
        </Panel>
        <button className="btn-primary w-full text-base py-3" disabled={!spec} onClick={go}>Entrar na pista</button>
      </div>
      <div className="space-y-4">
        {spec && team && (
          <Panel title="Ficha" right={<TeamDot color={team.color} color2={team.color2} size={14} />}>
            <div className="text-sm font-bold">{spec.teamName} · {spec.driverName}</div>
            <CarPreview teamId={spec.teamId} year={year} color={spec.color} color2={spec.color2} length={spec.length} width={spec.width} />
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs mt-2">
              <span className="text-muted">Motor</span><span className="num">{Math.round(spec.power / 745.7)} cv{spec.hybrid === 'ers' ? ' + ERS 161 cv' : spec.hybrid === 'kers' ? ' + KERS 80 cv' : ''}</span>
              <span className="text-muted">Velocidade máx.</span><span className="num">≈ {Math.round(spec.vmax * 3.6)} km/h</span>
              <span className="text-muted">Massa mínima</span><span className="num">{spec.mass} kg</span>
              <span className="text-muted">Câmbio</span><span className="num">{spec.gears} marchas</span>
              <span className="text-muted">DRS</span><span>{spec.drs ? (spec.drsFree ? 'Livre nos treinos' : 'Zonas') : 'Não existe'}</span>
            </div>
            <div className="text-xs text-muted mt-3 mb-1">Piloto (influência na pilotagem)</div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
              <span>Ritmo de classificação</span><b className="num text-right">{spec.ratings.pace.toFixed(0)}</b>
              <span>Ritmo de corrida</span><b className="num text-right">{spec.ratings.racecraft.toFixed(0)}</b>
              <span>Consistência</span><b className="num text-right">{spec.ratings.consistency.toFixed(0)}</b>
              <span>Experiência</span><b className="num text-right">{spec.mods.experience} temp.</b>
              <span>Gestão de pneus</span><b className="num text-right">{spec.ratings.tyre.toFixed(0)}</b>
            </div>
            <div className="text-xs text-muted mt-3">Recorde pessoal: <b className="num text-white">{rec ? `${fmtLap(rec.time)} (${DRIVERS[rec.driverId]?.code ?? rec.driverName})` : '—'}</b></div>
          </Panel>
        )}
        <Panel title="Controles">
          <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">{KEY_HELP.map(([k, v]) => <div key={k} className="contents"><b className="num">{k}</b><span>{v}</span></div>)}</div>
        </Panel>
      </div>
    </div>
  );
}
