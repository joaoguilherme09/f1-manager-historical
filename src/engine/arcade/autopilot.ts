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
