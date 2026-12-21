// Piloto automático: segue uma linha (a central ou a dos boxes) com os mesmos comandos do jogador
// (acelerador, freio e direção). Usado na entrada/saída assistida dos boxes, nos testes e como
// base da futura IA dos adversários — sem velocidade artificial: a física é a mesma do jogador.
import { clamp } from '../rng';
import { type Circuit, idx, pointAt } from './circuit';
import { wrapAngle } from './geometry';
import { type CarState, type Controls, maxSteerAt } from './physics';
import { G, type CarSpec } from './spec';

/** Velocidade-alvo (m/s) em cada amostra: limite de aderência na curva + distância de frenagem. */
export function speedProfile(spec: CarSpec, c: Circuit, margin = 0.86): Float64Array {
  const mu = spec.mu * spec.mods.grip * margin;
  const v = new Float64Array(c.n);
  for (let i = 0; i < c.n; i++) {
    const k = Math.abs(c.curv[i]);
    const denom = k - mu * spec.kDown;
    const vc = denom <= 0 ? spec.vmax : Math.sqrt((mu * G) / denom);
    v[i] = Math.min(spec.vmax * 1.02, vc);
  }
  // passagem para trás: só chega à curva quem consegue frear a tempo (duas voltas fecham o circuito)
  for (let pass = 0; pass < 2; pass++) {
    for (let k = c.n - 1; k >= 0; k--) {
      const i = k, j = idx(c, k + 1);
      const vj = v[j];
      const dec = Math.min(spec.brakeMax * 0.85, mu * (G + spec.kDown * vj * vj)) * 0.8;
      v[i] = Math.min(v[i], Math.sqrt(vj * vj + 2 * dec * c.ds));
    }
  }
  return v;
}

export interface DriveOpts {
  /** Deslocamento lateral desejado em função de s (linha dos boxes, por exemplo). */
  offset?: (s: number) => number;
  /** Limite de velocidade (km/h), ex.: limitador dos boxes, válido a partir de `limitFrom` (m). */
  limitKmh?: number | null;
  limitFrom?: number | null;
  /** Parar em `stopAt` (m), ex.: na vaga do box. */
  stopAt?: number | null;
  /** Fração da velocidade-alvo (cautela). */
  pace?: number;
}

/** Comandos que levam o carro pela linha desejada. */
export function drive(spec: CarSpec, c: Circuit, car: CarState, profile: Float64Array, o: DriveOpts = {}): Controls {
  const u = Math.max(0, car.u);
  const look = 5 + u * 0.24;
  const ts = car.s + look;
  const tgt = pointAt(c, ts, o.offset ? o.offset(ts) : 0);
  const alpha = wrapAngle(Math.atan2(tgt.y - car.y, tgt.x - car.x) - car.h);
  const kappa = (2 * Math.sin(alpha)) / look;
  const delta = Math.atan(kappa * spec.wheelbase);
  const maxSteer = maxSteerAt(u);
  const steer = clamp(delta / maxSteer, -1, 1);

  let vt = Infinity;
  const i0 = Math.floor(car.s / c.ds);
  for (let k = 0; k <= 3; k++) vt = Math.min(vt, profile[idx(c, i0 + k)]);
  vt *= o.pace ?? 1;
  if (o.limitKmh) {
    const lim = o.limitKmh / 3.6 - 0.6;
    const gap = o.limitFrom === undefined || o.limitFrom === null ? 0 : ((o.limitFrom - car.s) % c.length + c.length) % c.length;
    // freia antes da linha do limitador (chega nela já dentro do limite)
    vt = Math.min(vt, gap > 400 ? Infinity : Math.sqrt(lim * lim + 2 * 7 * Math.max(0, gap - 15)));
  }
  if (o.stopAt !== undefined && o.stopAt !== null) {
    const gap = ((o.stopAt - car.s) % c.length + c.length) % c.length;
    if (gap < 120) vt = Math.min(vt, Math.sqrt(2 * 4 * Math.max(0, gap - 0.5)));
  }
  // no meio da curva (direção carregada) acelera com cuidado: tração rouba aderência lateral
  const full = Math.abs(steer) > 0.75 ? 0.45 : 1;
  const throttle = u < vt - 0.6 ? full : u < vt ? 0.3 : 0;
  const brake = u > vt + 0.8 ? clamp((u - vt) / 6, 0.15, 1) : 0;
  return { throttle, brake, steer };
}
