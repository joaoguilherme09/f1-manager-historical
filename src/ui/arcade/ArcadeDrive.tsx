import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ArcadeSession, type SessionSummary, brakeBoards, createSession, drsAllowed, finish, requestPit, restartLap, saveSession, seasonEntries, setPaused, stepSession, summarize,
} from '../../engine/arcade';
import { arcadeKV, useArcade } from '../../store/arcade';
import { useGame } from '../../store/game';
import { Modal } from '../components/ui';
import Hud from './Hud';
import HudSettings from './HudSettings';
import { KEY_HELP, readControls, useKeyboard } from './input';
import PitPanel from './PitPanel';
import { newCamState, updateCamera } from './camera';
import { cachedLivery, loadLivery } from './livery';
import { type Scene, buildTrackPaths, drawWorld } from './render';

const DT = 1 / 120;

interface Confirm { text: string; run: () => void }

/** Tela de pilotagem: canvas, laço com passo fixo, HUD, boxes, pausa e reinícios com confirmação. */
export default function ArcadeDrive({ onDone }: { onDone: (sum: SessionSummary | null) => void }) {
  const launch = useArcade((s) => s.launch)!;
  const settings = useArcade((s) => s.settings), update = useArcade((s) => s.updateSettings);
  const toast = useGame((s) => s.toast);
  const [S, setS] = useState<ArcadeSession>(() => createSession(launch.setup, launch.overrides));
  const [, setTick] = useState(0);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [menu, setMenu] = useState<'none' | 'pause' | 'hud' | 'keys'>('none');
  const [camera, setCamera] = useState(settings.camera);
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useKeyboard(true);
  const saved = useRef(false);
  const paths = useMemo(() => buildTrackPaths(S.circuit, S.spec.drs && !S.spec.drsFree), [S.circuit, S.spec]);
  const teams = useMemo(() => seasonEntries(S.setup.year), [S.setup.year]);
  // cena: equipes da temporada com o design histórico de cada uma e as placas de frenagem do circuito
  const scene = useMemo<Scene>(() => {
    const year = S.setup.year;
    return { teams, boards: brakeBoards(S.circuit), livery: (id, color, color2) => cachedLivery(id, year, color, color2) };
  }, [teams, S.circuit, S.setup.year]);
  useEffect(() => {
    // carrega os sprites originais uma vez por equipe/ano (fora do laço do jogo)
    for (const t of teams) void loadLivery(t.id, S.setup.year, t.color, t.color2);
    void loadLivery(S.spec.teamId, S.setup.year, S.spec.color, S.spec.color2);
  }, [teams, S.setup.year, S.spec]);
  const camState = useRef(newCamState());
  const sref = useRef(S);
  sref.current = S;
  const overlay = confirm !== null || menu !== 'none';

  const save = async (sess: ArcadeSession, status?: SessionSummary['status']) => {
    const sum = summarize(sess, status);
    try {
      const r = await saveSession(arcadeKV, sum);
      if (r.newRecord) toast('Novo recorde pessoal neste circuito com este carro!', 'ok');
    } catch { toast('Não foi possível salvar o registro da sessão.', 'err'); }
    return sum;
  };

  const ask = (text: string, run: () => void) => { setPaused(sref.current, true); setMenu('none'); setConfirm({ text, run }); };
  const resume = () => { setMenu('none'); setPaused(sref.current, false); };

  const restartSession = () => ask('Reiniciar a sessão inteira? As voltas desta sessão serão arquivadas no histórico (as sessões anteriores não são apagadas).', () => {
    const cur = sref.current;
    if (cur.timing.laps.some((l) => !l.out)) void save(cur, 'reiniciada');
    const next = createSession({ ...cur.setup, seed: undefined }, launch.overrides);
    saved.current = false;
    camState.current = newCamState();
    setS(next); setMenu('none');
  });
  const restartLapAsk = () => ask('Reiniciar a volta atual? O carro volta ao estado em que cruzou a linha de chegada.', () => { restartLap(sref.current); resume(); });
  const endSession = () => ask('Encerrar o treino agora? O resultado será salvo.', () => { finish(sref.current); setMenu('none'); });

  // laço do jogo: física em passo fixo de 1/120 s, desenho a cada quadro
  useEffect(() => {
    let raf = 0, last = performance.now(), acc = 0, hudT = 0;
    const frame = (now: number) => {
      const sess = sref.current;
      const dtReal = Math.min(0.1, (now - last) / 1000);
      last = now;
      const q = input.current.queue;
      const actions = q.filter((x) => x !== 'shiftUp' && x !== 'shiftDown');
      input.current.queue = q.filter((x) => x === 'shiftUp' || x === 'shiftDown');
      for (const a of actions) {
        if (overlay || sess.paused) continue;
        else if (a === 'pit') requestPit(sess);
        else if (a === 'restartLap') restartLapAsk();
        else if (a === 'camera') setCamera((c) => (c === 'chase' ? 'north' : 'chase'));
      }
      if (!sess.paused && sess.phase !== 'finished') {
        acc += dtReal;
        let first = true;
        while (acc >= DT) {
          const ctl = readControls(input.current, sess.spec.hybrid === 'ers');
          if (!first) { ctl.shiftUp = false; ctl.shiftDown = false; }
          stepSession(sess, ctl, DT);
          if (first) input.current.queue = input.current.queue.filter((x) => x !== 'shiftUp' && x !== 'shiftDown');
          first = false;
          acc -= DT;
        }
      } else acc = 0;
      const cv = canvas.current;
      if (cv) {
        const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
        if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
        const ctx = cv.getContext('2d');
        if (ctx) {
          const cam = updateCamera(camState.current, sess, camera, settings.zoom, cv.width, cv.height, dtReal);
          drawWorld(ctx, sess, paths, cam, cv.width, cv.height, scene, now / 1000);
        }
      }
      hudT += dtReal;
      if (hudT > 0.08) { hudT = 0; setTick((t) => t + 1); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [paths, scene, camera, settings.zoom, menu, confirm, overlay]);

  // sessão encerrada: salva automaticamente
  useEffect(() => {
    if (S.phase === 'finished' && !saved.current) {
      saved.current = true;
      void save(S).then((sum) => onDone(sum));
    }
  });

  // ESC pausa; com um diálogo aberto, quem fecha é o próprio diálogo
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || overlay || sref.current.phase === 'finished') return;
      setPaused(sref.current, true); setMenu('pause');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [overlay]);

  const touch = (k: 'throttle' | 'brake' | 'left' | 'right', on: boolean) => { input.current.touch[k] = on; };
  const tb = (k: 'throttle' | 'brake' | 'left' | 'right', label: string, cls = '') => (
    <button className={`w-16 h-16 rounded-full bg-black/50 border border-white/20 text-white text-xl font-black select-none touch-none ${cls}`}
      onPointerDown={(e) => { e.preventDefault(); touch(k, true); }} onPointerUp={() => touch(k, false)} onPointerLeave={() => touch(k, false)} onPointerCancel={() => touch(k, false)}>{label}</button>
  );

  return (
    <div className="fixed inset-0 z-40 bg-black select-none">
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" />
      <div className="absolute top-0 inset-x-0 h-12 px-2 flex items-center gap-2 bg-gradient-to-b from-black/80 to-transparent text-white">
        <button className="btn-ghost btn-sm" onClick={() => { setPaused(S, true); setMenu('pause'); }}>⏸ Pausa</button>
        <div className="min-w-0 flex-1 text-xs leading-tight truncate">
          <b>{S.spec.driverName}</b> · {S.spec.teamName} {S.setup.year} · {S.circuit.name}
          <span className="text-white/60"> · Treino livre{S.setup.source?.kind === 'career' ? ' (carreira — sem efeito no campeonato)' : ''}</span>
        </div>
        <button className="btn-ghost btn-sm" onClick={() => requestPit(S)} disabled={S.pit.phase !== 'none'}>{S.pit.requested ? 'Box pedido' : 'Box (P)'}</button>
      </div>
      <Hud S={S} cfg={settings.hud} drsAllowed={drsAllowed(S.spec, S.circuit, S.car.s)} />
      <PitPanel S={S} onChange={() => setTick((t) => t + 1)} />
      {S.phase === 'retired' && !overlay && (
        <div className="absolute inset-x-0 bottom-28 sm:bottom-10 flex justify-center">
          <div className="panel p-4 max-w-sm text-center space-y-2">
            <div className="text-lg font-black text-accent-soft">Abandono</div>
            <p className="text-sm">{S.retired}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {S.snapshot && <button className="btn-ghost" onClick={restartLapAsk}>Reiniciar volta</button>}
              <button className="btn-ghost" onClick={restartSession}>Reiniciar sessão</button>
              <button className="btn-primary" onClick={() => finish(S)}>Encerrar e salvar</button>
            </div>
          </div>
        </div>
      )}
      {/* controles de toque (celular) */}
      <div className="sm:hidden absolute bottom-3 inset-x-3 flex justify-between pointer-events-auto">
        <div className="flex gap-2">{tb('left', '◀')}{tb('right', '▶')}</div>
        <div className="flex gap-2">{tb('brake', 'F', 'bg-[#ff453a]/40')}{tb('throttle', 'A', 'bg-[#30d158]/40')}</div>
      </div>

      <Modal open={menu === 'pause'} onClose={resume} title="Pausa">
        <div className="space-y-2">
          <p className="text-xs text-muted">Tudo está congelado: carro, cronômetro, desgaste e eventos.</p>
          <button className="btn-primary w-full" onClick={resume}>Continuar</button>
          <button className="btn-ghost w-full" onClick={restartLapAsk}>Reiniciar a volta atual</button>
          <button className="btn-ghost w-full" onClick={restartSession}>Reiniciar a sessão</button>
          <button className="btn-ghost w-full" onClick={() => setMenu('hud')}>Personalizar HUD</button>
          <button className="btn-ghost w-full" onClick={() => setMenu('keys')}>Controles</button>
          <div className="flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => setCamera((c) => (c === 'chase' ? 'north' : 'chase'))}>Câmera: {camera === 'chase' ? 'atrás do carro' : 'fixa (norte)'}</button>
            <button className="btn-ghost" onClick={() => update({ zoom: Math.max(0.5, Math.round((settings.zoom - 0.25) * 100) / 100) })}>−</button>
            <button className="btn-ghost" onClick={() => update({ zoom: Math.min(2, Math.round((settings.zoom + 0.25) * 100) / 100) })}>+</button>
          </div>
          <button className="btn-ghost w-full text-accent-soft" onClick={endSession}>Encerrar treino e salvar</button>
        </div>
      </Modal>
      <Modal open={menu === 'hud'} onClose={() => setMenu('pause')} title="Personalizar HUD">
        <HudSettings cfg={settings.hud} onChange={(hud) => update({ hud })} />
      </Modal>
      <Modal open={menu === 'keys'} onClose={() => setMenu('pause')} title="Controles">
        <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">{KEY_HELP.map(([k, v]) => <Fragment key={k}><b className="num">{k}</b><span>{v}</span></Fragment>)}</div>
        <p className="text-xs text-muted mt-3">Câmbio: {S.setup.gearMode === 'auto' ? 'automático' : 'manual'} (altere na tela de seleção). Limitador dos boxes: automático.</p>
      </Modal>
      <Modal open={confirm !== null} onClose={() => { setConfirm(null); resume(); }} title="Confirmar">
        <p className="text-sm">{confirm?.text}</p>
        <div className="flex justify-end gap-2 mt-4">
          <button className="btn-ghost" onClick={() => { setConfirm(null); resume(); }}>Cancelar</button>
          <button className="btn-primary" onClick={() => { const c = confirm; setConfirm(null); c?.run(); }}>Confirmar</button>
        </div>
      </Modal>
    </div>
  );
}
