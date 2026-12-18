// ===== Paddock e imprensa =====
// Orquestra os módulos do paddock nos momentos do calendário: depois de cada GP, no fim da
// temporada e na pré-temporada. Tudo parte de acontecimentos reais da simulação:
//   detect.ts (acontecimentos) → news.ts (publicações por portal) → rumors.ts (rumores)
//   interviews.ts (coletivas e declarações) → reputation.ts / rivalries.ts (consequências)
// O paddock tem gerador aleatório próprio: ligar a imprensa não altera os resultados das corridas.
import { LAST_YEAR } from '../../data/seasons';
import { standings } from '../career';
import { gridState, openSlots, setGridRules, GRID_LIMITS } from '../grid';
import type { Rng } from '../rng';
import type { Career, PaddockDecision, PressMoment, TeamState, WeekendState } from '../types';
import { buildSnap, carRanks, diffEvents, raceEvents, regulationEvent, seasonStartEvents } from './detect';
import { aiVoices, openConference } from './interviews';
import { cover, type PEvent } from './news';
import { adjustMeter, adjustRelation, adjustRep, seasonDecay } from './reputation';
import { bumpRivalry, coolRivalries, seasonCoolRivalries, type BumpResult } from './rivalries';
import { rumorTick, settleRumors, techRumor } from './rumors';
import { paddock, prng, saveRng, surname, tshort } from './state';

export { paddock } from './state';

/** Piloto criado pelo jogador que está no grid como titular (dá entrevistas como piloto). */
export function playerDriver(career: Career): string | null {
  const d = career.customDrivers?.find((x) => career.drivers[x.id]?.teamId);
  return d?.id ?? null;
}

function coverAll(career: Career, evs: PEvent[], rng: Rng, opts: { round?: number; offset?: number } = {}) {
  for (const e of evs) cover(career, e, rng, opts);
}

function rivalryNews(career: Career, bumps: (BumpResult | null)[], rng: Rng) {
  for (const b of bumps) {
    if (!b) continue;
    const mode = b.created ? 'nova' : b.reignited ? 'reacende' : b.escalated ? 'escalada' : null;
    if (mode) cover(career, { k: 'rivalidade', r: b.rivalry, mode }, rng);
  }
}
