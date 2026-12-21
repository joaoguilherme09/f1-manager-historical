// Testes da pilotagem arcade 2D (Etapas 1–3). Rodam sem navegador: o "piloto" dos testes
// é o piloto automático, que usa os mesmos comandos (acelerador, freio, direção) e a mesma física do jogador.
import { getRegs } from '../src/data/regulations';
import { SEASONS } from '../src/data/seasons';
import { getTrack } from '../src/data/tracks';
import {
  type ArcadeSession, type KV, type SessionSetup, ARCADE_KEYS, arcadeTracks, buildCircuit, createSession, defaultHud, drivableTracks, drive,
  effects, finish, freshDamage, idealLap, integrity, kmh, loadLog, loadRecords, loadSettings, locate, planService, recordKey, releaseCar,
  requestPit, restartLap, sanitizeHud, saveSession, saveSettings, setPaused, stepSession, summarize, surfaceAt, toggleWidget, widgetMode,
  applyImpact, checkFailures, buildSpec, seasonTeam, initCar, stepCar, NO_INPUT,
} from '../src/engine/arcade';
import { Rng } from '../src/engine/rng';
import { createCareer } from '../src/engine/career';
import { simulateWeekend } from '../src/engine/flow';
import { ratingsOf, teamDrivers } from '../src/engine/people';
import { readControls } from '../src/ui/arcade/input';

let failures = 0, checks = 0;
const assert = (cond: unknown, msg: string) => { checks++; if (!cond) { failures++; console.error('FALHA:', msg); } };
const DT = 1 / 120;

const setupFor = (year: number, trackId: string, teamIdx = 3, o: Partial<SessionSetup> = {}): SessionSetup => {
  const t = SEASONS[year].teams[teamIdx];
  return { year, trackId, teamId: t.id, driverId: t.drivers[0], compound: getRegs(year).dryCompounds[0], fuel: 30, gearMode: 'auto', pitAssist: true, minutes: 30, seed: 7, ...o };
};

/** Piloto de teste: segue a linha central, deixando os boxes com a assistência. */
const bot = (S: ArcadeSession) => (S.pit.auto || S.pit.phase === 'hold' || S.pit.phase === 'service' ? { ...NO_INPUT } : drive(S.spec, S.circuit, S.car, S.profile));
function run(S: ArcadeSession, secs: number, until?: (S: ArcadeSession) => boolean) {
  for (let k = 0; k < secs / DT; k++) {
    stepSession(S, bot(S), DT);
    if (until?.(S)) return true;
  }
  return false;
}
const timedLaps = (S: ArcadeSession) => S.timing.laps.filter((l) => !l.out);

function memKV(): KV & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return { data, get: async <T>(k: string) => data.get(k) as T | undefined, set: async (k, v) => { data.set(k, JSON.parse(JSON.stringify(v))); } };
}

// ---------- circuitos: construídos a partir dos traçados reais ----------
{
  const ids = drivableTracks();
  assert(ids.length >= 19, `circuitos pilotáveis: ${ids.length}`);
  for (const id of ids) {
    const c = buildCircuit(id);
    const L = getTrack(id).lengthKm * 1000;
    assert(Math.abs(c.length - L) / L < 0.01, `${id}: comprimento ${c.length.toFixed(0)} m ≈ oficial ${L} m`);
    assert(c.pit.length > 300 && c.pit.boxes.length >= 12, `${id}: pit lane com boxes`);
    assert(c.sectors[0] > 0 && c.sectors[1] > c.sectors[0] && c.sectors[1] < c.length, `${id}: setores`);
    const p = locate(c, c.x[10], c.y[10]);
    assert(p.i === 10 && Math.abs(p.d) < 0.01, `${id}: localizar um ponto da linha central`);
    assert(surfaceAt(c, 10, p.s, 0) === 'asphalt', `${id}: linha central é asfalto`);
    let barrier = 0;
    for (let i = 0; i < c.n; i += 5) if (surfaceAt(c, i, i * c.ds, (c.pit.side > 0 ? -1 : 1) * (c.edgeNeg[i] + 0.5)) === 'barrier' || surfaceAt(c, i, i * c.ds, -(c.edgeNeg[i] + 0.5)) === 'barrier') barrier++;
    assert(barrier > c.n / 5 / 2, `${id}: barreiras além da área de escape`);
  }
  assert(arcadeTracks(2012).length >= 15 && arcadeTracks(2021).length >= 8, 'circuitos por temporada');
}

// ---------- 1. acelera e freia ----------
{
  const spec = buildSpec({ year: 2012, trackId: 'monza', team: seasonTeam(2012, 'mclaren'), driverId: 'hamilton' });
  const c = buildCircuit('monza');
  const fx = effects(freshDamage(), 1);
  const env = { circuit: c, effects: fx, tyreGrip: 1, gearMode: 'auto' as const, limiterKmh: null };
  // começo da maior reta de Monza (a zona de DRS começa 110 m depois dele)
  const s0 = c.drs[0].start - 110;
  const car = initCar(spec, c, s0, 0, 30);
  let t100 = 0, t200 = 0, t = 0;
  // a direção vem do piloto automático (a reta tem leves curvas); pedais no máximo
  const steerOf = (k: typeof car) => drive(spec, c, k, new Float64Array(c.n).fill(999)).steer;
  while (t < 20 && kmh(car) < 300) { stepCar(spec, car, { throttle: 1, brake: 0, steer: steerOf(car) }, env, DT); t += DT; if (!t100 && kmh(car) >= 100) t100 = t; if (!t200 && kmh(car) >= 200) t200 = t; }
  assert(t100 > 1.6 && t100 < 3.8, `0–100 km/h em ${t100.toFixed(2)} s`);
  assert(t200 > 3.5 && t200 < 8, `0–200 km/h em ${t200.toFixed(2)} s`);
  assert(car.gear >= 6, `câmbio automático subiu as marchas (marcha ${car.gear})`);
  const v0 = kmh(car), x0 = car.odometer;
  let tb = 0;
  while (kmh(car) > 100 && tb < 10) { stepCar(spec, car, { throttle: 0, brake: 1, steer: steerOf(car) }, env, DT); tb += DT; }
  const dist = car.odometer - x0;
  assert(tb < 3.5 && dist < 190, `frenagem ${v0.toFixed(0)}→100 km/h em ${tb.toFixed(2)} s / ${dist.toFixed(0)} m`);
  // sem frear (só soltando o acelerador) o carro perde velocidade bem mais devagar
  const car2 = initCar(spec, c, s0, 0, 30);
  for (let k = 0; k < 12 / DT && kmh(car2) < kmh(car) + v0 - 100; k++) stepCar(spec, car2, { throttle: 1, brake: 0, steer: steerOf(car2) }, env, DT);
  const x1 = car2.odometer;
  while (kmh(car2) > 100 && car2.odometer - x1 < 2000) stepCar(spec, car2, { ...NO_INPUT, steer: steerOf(car2) }, env, DT);
  assert(car2.odometer - x1 > dist * 2, 'freio desacelera muito mais do que tirar o pé');
  // velocidade máxima limitada pelo arrasto
  const car3 = initCar(spec, c, s0, 0, 30);
  for (let k = 0; k < 14 / DT; k++) stepCar(spec, car3, { throttle: 1, brake: 0, steer: steerOf(car3) }, env, DT);
  assert(kmh(car3) < spec.vmax * 3.6 * 1.03 + 1, `velocidade máxima ${kmh(car3).toFixed(0)} km/h ≤ ${(spec.vmax * 3.6).toFixed(0)}`);
  // câmbio manual: recusa redução que estouraria o giro
  const man = { ...env, gearMode: 'manual' as const };
  const car4 = initCar(spec, c, s0, 0, 30);
  for (let k = 0; k < 3.5 / DT; k++) stepCar(spec, car4, { throttle: 1, brake: 0, steer: steerOf(car4) }, man, DT);
  assert(car4.gear === 1 && car4.rpm >= spec.rpmMax * 0.99, 'manual: fica na marcha até o jogador trocar (limitador de giro)');
  const r = stepCar(spec, car4, { throttle: 1, brake: 0, steer: 0, shiftUp: true }, man, DT);
  assert(car4.gear === 2 && r.shifts === 1, 'manual: E sobe a marcha');
  for (let k = 0; k < 1.5 / DT; k++) stepCar(spec, car4, { throttle: 1, brake: 0, steer: steerOf(car4) }, man, DT);
  const down = stepCar(spec, car4, { throttle: 1, brake: 0, steer: 0, shiftDown: true }, man, DT);
  assert(car4.gear === 2 && !!down.refused, 'manual: redução recusada com giro alto');
}

// ---------- 2. a direção responde ao teclado ----------
{
  const held = { throttle: false, brake: false, left: false, right: true, drs: false, boost: false };
  const ctl = readControls({ held, touch: {}, queue: ['shiftUp'] }, false);
  assert(ctl.steer === 1 && ctl.throttle === 0 && ctl.shiftUp, 'D vira à direita e E sobe marcha');
  const ctl2 = readControls({ held: { ...held, right: false, left: true, throttle: true }, touch: {}, queue: [] }, true);
  assert(ctl2.steer === -1 && ctl2.throttle === 1 && ctl2.boost === true, 'A vira à esquerda, W acelera, ERS automático');
  const spec = buildSpec({ year: 2012, trackId: 'monza', team: seasonTeam(2012, 'mclaren'), driverId: 'hamilton' });
  const c = buildCircuit('monza');
  const env = { circuit: c, effects: effects(freshDamage(), 1), tyreGrip: 1, gearMode: 'auto' as const, limiterKmh: null };
  const turn = (steer: number) => {
    const car = initCar(spec, c, c.drs[0].start - 110, 0, 30);
    for (let k = 0; k < 3 / DT; k++) stepCar(spec, car, { throttle: 1, brake: 0, steer: 0 }, env, DT);
    const h0 = car.h;
    for (let k = 0; k < 0.6 / DT; k++) stepCar(spec, car, { throttle: 0.3, brake: 0, steer }, env, DT);
    return car.h - h0;
  };
  const right = turn(1), left = turn(-1), none = turn(0);
  assert(right > 0.1 && left < -0.1, `direita gira para um lado (${right.toFixed(2)}), esquerda para o outro (${left.toFixed(2)})`);
  assert(Math.abs(none) < 0.05, 'sem direção, segue reto');
}

// ---------- 3. o carro completa uma volta em todos os circuitos ----------
{
  for (const id of drivableTracks()) {
    const year = id === 'bahrain_end' ? 2010 : 2012;
    if (!SEASONS[year].calendar.some((e) => e.track === id) && id !== 'bahrain_end') continue;
    const S = createSession(setupFor(year, id));
    releaseCar(S);
    run(S, 400, (s) => timedLaps(s).length >= 1);
    const lap = timedLaps(S)[0];
    const ref = getTrack(id).baseLap * getRegs(year).lapFactor * 0.975;
    assert(!!lap, `${id}: completou uma volta`);
    if (lap) assert(lap.time > ref * 0.85 && lap.time < ref * 1.2, `${id}: volta ${lap.time.toFixed(1)} s perto da referência ${ref.toFixed(1)} s`);
    assert(!S.retired, `${id}: sem abandono na volta do piloto automático (${S.retired})`);
  }
}

// ---------- 4. limites da pista, grama, brita e barreiras ----------
{
  const S = createSession(setupFor(2012, 'catalunya'));
  releaseCar(S);
  const c = S.circuit;
  run(S, 400, (s) => timedLaps(s).length >= 1);
  // longe dos boxes, esterça tudo para o lado oposto ao pit lane e mantém
  run(S, 200, (s) => Math.abs(s.car.s - c.length / 2) < 30);
  const away = -c.pit.side;
  let sawGrass = false, hit = false, maxOut = 0, prevSpeed = kmh(S.car), sawOff = false;
  for (let k = 0; k < 6 / DT; k++) {
    stepSession(S, { throttle: 1, brake: 0, steer: away }, DT);
    const sf = S.car.surface;
    if (sf === 'grass' || sf === 'gravel' || sf === 'runoff') sawGrass = true;
    if (S.car.allOff) sawOff = true;
    if (S.stats.impacts > 0) hit = true;
    const edge = S.car.d >= 0 ? c.edgePos[S.car.hint] : c.edgeNeg[S.car.hint];
    maxOut = Math.max(maxOut, Math.abs(S.car.d) - edge);
    if (S.retired) break;
    prevSpeed = kmh(S.car);
  }
  assert(sawGrass && sawOff, 'saiu da pista: grama/brita e quatro rodas fora');
  assert(maxOut < 0.6, `nunca atravessa a barreira (passou ${maxOut.toFixed(2)} m)`);
  assert(S.penalties.some((p) => p.kind === 'volta-anulada') || !S.timing.valid, 'volta anulada pelos limites da pista');
  void prevSpeed; void hit;
  // batida de frente num muro (Mônaco): impacto, dano e o carro não atravessa
  const W = createSession(setupFor(2012, 'monaco'));
  releaseCar(W);
  run(W, 120, (s) => s.pit.phase === 'none' && s.car.s > 600 && s.car.s < 700);
  const wc = W.circuit, wallSide = -wc.pit.side;
  W.car.h += wallSide * Math.PI / 2.2; W.car.u = 30; W.car.v = 0; W.car.r = 0;
  let crossed = 0;
  for (let k = 0; k < 2 / DT && W.stats.impacts === 0; k++) {
    stepSession(W, NO_INPUT, DT);
    const edge = W.car.d >= 0 ? wc.edgePos[W.car.hint] : wc.edgeNeg[W.car.hint];
    crossed = Math.max(crossed, Math.abs(W.car.d) - edge);
  }
  assert(W.stats.impacts > 0, 'bateu no muro');
  assert(crossed < 0.6, `o muro segura o carro (${crossed.toFixed(2)} m)`);
  assert(integrity(W.damage.frontWing) < 90 && Object.values(W.damage).some((d) => d.damage > 0), 'a batida de frente danificou a asa dianteira');
  // grama freia e tira aderência
  const spec = S.spec;
  const env = (fx = effects(freshDamage(), 1)) => ({ circuit: c, effects: fx, tyreGrip: 1, gearMode: 'auto' as const, limiterKmh: null });
  const coast = (d: number) => {
    const car = initCar(spec, c, c.length - 600, d, 30);
    car.u = 50;
    for (let k = 0; k < 1 / DT; k++) stepCar(spec, car, NO_INPUT, env(), DT);
    return car.u;
  };
  const side = -c.pit.side;
  const onAsphalt = coast(0), onGrass = coast(side * (c.hw + 6));
  assert(onGrass < onAsphalt - 4, `grama freia (${onAsphalt.toFixed(1)} vs ${onGrass.toFixed(1)} m/s)`);
}

// ---------- 5. tempos registrados corretamente ----------
{
  const S = createSession(setupFor(2013, 'hungaroring'));
  releaseCar(S);
  run(S, 600, (s) => timedLaps(s).length >= 2);
  const laps = timedLaps(S);
  assert(laps.length >= 2, 'duas voltas cronometradas');
  assert(S.timing.laps[0].out, 'a primeira passagem é a volta de saída (não conta)');
  for (const l of laps) {
    const sum = l.sectors[0] + l.sectors[1] + l.sectors[2];
    assert(Math.abs(sum - l.time) < 0.02, `volta ${l.n}: setores somam o tempo (${sum.toFixed(3)} vs ${l.time.toFixed(3)})`);
    assert(l.sectors.every((x) => x > 5), `volta ${l.n}: três setores`);
  }
  const best = Math.min(...laps.filter((l) => l.valid).map((l) => l.time));
  assert(S.timing.best !== null && Math.abs(S.timing.best - best) < 1e-9, 'melhor volta = menor volta válida');
  const ideal = idealLap(S.timing);
  assert(ideal !== null && ideal <= best + 1e-6, 'volta ideal ≤ melhor volta');
  // pausa congela tudo
  setPaused(S, true);
  const snap = JSON.stringify({ c: S.clock, x: S.car.x, w: S.damage.tyres.wear });
  for (let k = 0; k < 240; k++) stepSession(S, { throttle: 1, brake: 0, steer: 0 }, DT);
  assert(JSON.stringify({ c: S.clock, x: S.car.x, w: S.damage.tyres.wear }) === snap, 'pausa: carro, cronômetro e desgaste parados');
  setPaused(S, false);
  // reiniciar a volta: volta ao estado da linha, sem apagar as voltas anteriores
  const before = S.timing.laps.length;
  run(S, 20);
  assert(restartLap(S), 'reiniciar volta');
  const nearLine = S.car.s < 60 || S.car.s > S.circuit.length - 60;
  assert(S.timing.laps.length === before && nearLine, 'reiniciar volta mantém as voltas anteriores e volta à linha');
  // sessão termina com a quadriculada
  const short = createSession(setupFor(2013, 'hungaroring', 3, { minutes: 1 }));
  releaseCar(short);
  run(short, 400, (s) => s.phase === 'finished');
  assert(short.phase === 'finished', 'bandeira quadriculada encerra a sessão');
}

// ---------- 6. danos alteram o desempenho; desgaste e abandono ----------
{
  const lapWith = (mut?: (S: ArcadeSession) => void) => {
    const S = createSession(setupFor(2012, 'catalunya'));
    mut?.(S);
    S.fx = effects(S.damage, S.pullSide);
    releaseCar(S);
    run(S, 500, (s) => timedLaps(s).length >= 1);
    return timedLaps(S)[0]?.time ?? Infinity;
  };
  const clean = lapWith();
  const hurt = lapWith((S) => { S.damage.frontWing.damage = 55; S.damage.floor.damage = 50; S.damage.engine.damage = 40; });
  assert(hurt > clean + 1, `danos deixam a volta mais lenta (${clean.toFixed(2)} → ${hurt.toFixed(2)})`);
  const fx0 = effects(freshDamage(), 1);
  const dm = freshDamage(); dm.engine.damage = 60; dm.rearWing.damage = 50; dm.brakes.damage = 50; dm.gearbox.damage = 70;
  const fx1 = effects(dm, 1);
  assert(fx1.power < fx0.power && fx1.rearGrip < fx0.rearGrip && fx1.brake < fx0.brake && fx1.lostGears >= 1, 'efeitos por componente');
  // desgaste natural, menor no treino livre, separado dos danos
  const S = createSession(setupFor(2012, 'catalunya'));
  releaseCar(S);
  run(S, 500, (s) => timedLaps(s).length >= 2);
  assert(S.damage.engine.wear > 0 && S.damage.brakes.wear > 0 && S.damage.tyres.wear > 0, 'componentes se desgastam com o uso');
  assert(S.damage.engine.damage === 0, 'desgaste natural não conta como dano de acidente');
  assert(S.wearMul < 1, 'desgaste mecânico reduzido no treino livre');
  // batidas: impacto mais forte, mais dano
  const a = freshDamage(), b = freshDamage();
  applyImpact(a, 4, 'front', new Rng(1)); applyImpact(b, 30, 'front', new Rng(1));
  assert(integrity(b.frontWing) < integrity(a.frontWing) && integrity(a.frontWing) > 85, 'impacto forte danifica mais a asa dianteira');
  // nada quebra sem justificativa: peças acima do limite crítico nunca falham
  const healthy = freshDamage();
  for (const c of Object.values(healthy)) c.wear = 80; // 20% de integridade
  let fails = 0;
  const rng = new Rng(3);
  for (let k = 0; k < 3600 * 120 / 10; k++) fails += checkFailures(healthy, DT * 10, rng).length;
  assert(fails === 0, 'sem falhas aleatórias em peças acima de 15%');
  // peça essencial crítica: falha e abandono
  const R = createSession(setupFor(2012, 'catalunya'));
  releaseCar(R);
  run(R, 30);
  R.damage.engine.wear = 99.5;
  run(R, 120, (s) => !!s.retired);
  assert(R.retired === 'Falha de motor' && R.phase === 'retired', `motor no fim: abandono (${R.retired})`);
  // suspensão crítica: box obrigatório (bandeira preta e laranja)
  const P = createSession(setupFor(2012, 'catalunya'));
  releaseCar(P);
  run(P, 30);
  P.damage.suspension.damage = 100;
  run(P, 5, (s) => !!s.mustPit);
  assert(!!P.mustPit && P.flag === 'blackOrange', 'falha de suspensão obriga a entrar nos boxes');
}

// ---------- boxes: entrada assistida, limitador, vaga, troca de pneus e saída ----------
{
  const S = createSession(setupFor(2012, 'yas_marina'));
  releaseCar(S);
  const sawExit = run(S, 60, (s) => s.pit.phase === 'none');
  assert(sawExit, 'saiu da garagem pela linha dos boxes');
  run(S, 300, (s) => timedLaps(s).length >= 1);
  requestPit(S);
  const old = S.compound;
  const next = S.tyres.compounds.find((x) => x !== old && x !== 'I' && x !== 'W')!;
  let limiterSeen = false, maxPit = 0;
  const stopped = run(S, 300, (s) => {
    if (s.car.limiter) { limiterSeen = true; maxPit = Math.max(maxPit, kmh(s.car)); }
    if (s.pit.phase === 'service' && s.pit.service.compound !== next) planService(s, { compound: next });
    return s.pit.stops >= 1;
  });
  assert(stopped, 'parou no box com a entrada assistida');
  assert(limiterSeen && maxPit <= S.circuit.pit.limitKmh + 1, `limitador automático (${maxPit.toFixed(0)} km/h)`);
  assert(S.compound === next && S.damage.tyres.wear === 0, 'pneus novos do composto escolhido');
  assert(S.penalties.length === 0, 'sem penalidade com o limitador');
  const back = run(S, 120, (s) => s.pit.phase === 'none');
  assert(back && !S.pit.auto, 'voltou à pista e o piloto reassumiu');
  // entrada manual rápida demais: multa por excesso de velocidade
  const M = createSession(setupFor(2012, 'yas_marina', 3, { pitAssist: false }));
  releaseCar(M);
  run(M, 300, (s) => timedLaps(s).length >= 1);
  const c = M.circuit;
  let fined = false;
  for (let k = 0; k < 120 / DT && !fined; k++) {
    const toEntry = ((c.pit.entry - M.car.s) % c.length + c.length) % c.length;
    const ctl = toEntry < 150 || M.pit.phase !== 'none'
      ? drive(M.spec, c, M.car, M.profile, { offset: (s) => c.pit.side * (c.hw + 2.6 + c.pit.laneWidth / 2) * Math.min(1, Math.max(0, (((s - c.pit.entry) % c.length + c.length) % c.length) / c.pit.ramp)), pace: 0.5 })
      : drive(M.spec, c, M.car, M.profile);
    stepSession(M, ctl, DT);
    fined = M.penalties.some((p) => p.kind === 'multa');
  }
  assert(fined, 'excesso de velocidade na entrada dos boxes gera multa');
}

// ---------- 13. registros e preferências (sem tocar nos saves das carreiras) ----------
{
  const kv = memKV();
  const S = createSession(setupFor(2012, 'monza'));
  releaseCar(S);
  run(S, 400, (s) => timedLaps(s).length >= 2);
  finish(S);
  const sum = summarize(S);
  assert(sum.status === 'encerrada' && sum.best !== null, 'resumo da sessão');
  const r1 = await saveSession(kv, sum);
  assert(r1.newRecord, 'primeira sessão vira recorde');
  const rec = (await loadRecords(kv))[recordKey(2012, 'monza', sum.teamId)];
  assert(rec && rec.time === sum.best, 'recorde guardado com a melhor volta');
  const worse = { ...sum, id: 'x2', best: sum.best! + 2, laps: sum.laps.map((l) => ({ ...l, time: l.time + 2 })) };
  const r2 = await saveSession(kv, worse);
  assert(!r2.newRecord && (await loadLog(kv)).length === 2, 'sessão mais lenta entra no histórico sem apagar a anterior');
  for (const k of kv.data.keys()) assert(k.startsWith('f1m:arcade:'), `chave própria da pilotagem: ${k}`);
  assert(!Object.values(ARCADE_KEYS).some((k) => k.startsWith('f1m:career') || k.startsWith('f1m:dc')), 'nunca usa chaves de carreira');
  const st = await loadSettings(kv);
  st.gearMode = 'manual'; st.hud = toggleWidget(st.hud, 'minimap');
  await saveSettings(kv, st);
  const st2 = await loadSettings(kv);
  assert(st2.gearMode === 'manual' && st2.hud.hidden.includes('minimap'), 'preferências salvas');
  // HUD: indicadores críticos nunca somem; recursos só quando existem no regulamento
  let hud = defaultHud();
  hud = toggleWidget(hud, 'flags');
  const sp2010 = buildSpec({ year: 2010, trackId: 'monza', team: seasonTeam(2010, 'mclaren'), driverId: 'hamilton' });
  const sp2012 = buildSpec({ year: 2012, trackId: 'monza', team: seasonTeam(2012, 'mclaren'), driverId: 'hamilton' });
  const sp2015 = buildSpec({ year: 2015, trackId: 'monza', team: seasonTeam(2015, 'mclaren'), driverId: 'button' });
  assert(widgetMode(hud, sp2012, 'flags') === 'compact', 'bandeiras desligadas ficam compactas');
  assert(widgetMode(hud, sp2010, 'drs') === 'off' && widgetMode(hud, sp2010, 'hybrid') === 'off', '2010: sem DRS e sem KERS no HUD');
  assert(sp2012.hybrid === 'kers' && sp2012.drs && sp2012.drsFree, '2012: KERS e DRS livre nos treinos');
  assert(sp2015.hybrid === 'ers' && !sp2015.drsFree && sp2015.gears === 8, '2015: ERS, DRS em zonas e 8 marchas');
  assert(sanitizeHud({ order: ['speed', 'bogus' as never], hidden: ['bogus' as never] }).order.length === defaultHud().order.length, 'HUD salvo é corrigido');
}

// ---------- 12/14. carreira: abrir a pilotagem não altera o save e a simulação tradicional segue igual ----------
{
  const career = createCareer({ name: 'T', year: 2012, teamId: 'williams', difficulty: 'realista', simMode: 'rapido', slot: 'slot1' });
  const before = JSON.stringify(career);
  const pt = career.playerTeamId;
  const ds = teamDrivers(career, pt);
  const S = createSession(
    { year: career.year, trackId: career.calendar[career.round].track, teamId: pt, driverId: ds[0], compound: 'S', fuel: 30, gearMode: 'auto', pitAssist: true, minutes: 30, seed: 9, source: { kind: 'career', careerId: career.id, round: career.round } },
    { team: JSON.parse(JSON.stringify(career.teams[pt])), ratingsBy: Object.fromEntries(ds.map((d) => [d, ratingsOf(career, d)])), teamIndex: career.teamOrder.indexOf(pt) },
  );
  releaseCar(S);
  run(S, 200, (s) => timedLaps(s).length >= 1);
  assert(timedLaps(S).length >= 1, 'pilotou com o carro da carreira');
  assert(JSON.stringify(career) === before, 'a sessão pilotada não alterou a carreira');
  let g = 0;
  while (career.phase === 'season' && g++ < 3) { const e = simulateWeekend(career); assert(!e, `simulação tradicional: ${e}`); }
  assert(career.results.length === 3, 'simulação tradicional: três GPs simulados normalmente');
}

console.log(`arcade: ${checks - failures}/${checks} verificações`);
if (failures) { console.error(`${failures} falha(s) nos testes da pilotagem arcade`); process.exit(1); }
console.log('✓ pilotagem arcade 2D ok');
