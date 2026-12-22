// Pilotagem arcade 2D — fachada do módulo. A física, a pista, os danos, os boxes e a
// cronometragem ficam em arquivos separados; a interface (canvas, teclado, HUD) fica em src/ui/arcade.
import { SEASONS, YEARS } from '../../data/seasons';
import { getTrack } from '../../data/tracks';
import { isDrivable } from './circuit';
import { roundOf, tyreContext } from './tyres';

export * from './boards';
export * from './circuit';
export * from './damage';
export * from './gearbox';
export * from './hud';
export * from './messages';
export * from './physics';
export * from './pit';
export * from './records';
export * from './session';
export * from './spec';
export * from './timing';
export { drive, speedProfile } from './autopilot';
export { wrapAngle } from './geometry';
export { compoundGrip, tyreContext, wearGrip } from './tyres';

/** Temporadas com pelo menos um circuito pilotável. */
export const arcadeYears = () => YEARS.filter((y) => arcadeTracks(y).length > 0);

/** Circuitos pilotáveis de uma temporada, na ordem do calendário (sem repetir). */
export function arcadeTracks(year: number) {
  const seen = new Set<string>();
  const out: { id: string; gp: string; round: number; name: string; flag: string }[] = [];
  (SEASONS[year]?.calendar ?? []).forEach((e, round) => {
    if (seen.has(e.track) || !isDrivable(e.track)) return;
    seen.add(e.track);
    const t = getTrack(e.track);
    out.push({ id: e.track, gp: e.gp, round, name: t.name, flag: t.flag });
  });
  return out;
}

/** Circuitos do calendário que ainda não têm traçado navegável (aparecem desabilitados). */
export function missingTracks(year: number) {
  const ids = new Set((SEASONS[year]?.calendar ?? []).map((e) => e.track).filter((t) => !isDrivable(t)));
  return [...ids].map((id) => getTrack(id)?.name ?? id);
}

/** Compostos do GP no circuito (seleção histórica da etapa) — o primeiro é o mais macio. */
export const arcadeCompounds = (year: number, trackId: string) => tyreContext(year, trackId).compounds;

/** Duração padrão dos treinos livres da época (min). */
export const practiceMinutes = (year: number) => (year >= 2021 ? 60 : 90);

export { roundOf };
