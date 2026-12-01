import type { TrackDef } from '../../engine/types';
import TrackMap, { hasRealLayout } from './TrackMap';

// Pistas com imagem em public/tracks/<id>-2010.jpg. Ao adicionar uma imagem, inclua o id aqui.
const TRACK_IMAGES = new Set<string>([
  'bahrain_end',
  'sepang',
  'shanghai',
  'catalunya',
  'monaco',
  'istanbul',
  'montreal',
  'valencia',
  'silverstone',
  'hungaroring',
  'spa',
  'monza',
  'marina_bay',
  'suzuka',
  'interlagos',
  'yas_marina',
  'hockenheim',
  'yeongam',
]);

export const isSchematic = (id: string) => !hasRealLayout(id) && !TRACK_IMAGES.has(id);

// Mapa do circuito: traçado vetorial real > imagem real > desenho esquemático.
export default function TrackArt({ track, className = '' }: { track: TrackDef; className?: string }) {
  if (!hasRealLayout(track.id) && TRACK_IMAGES.has(track.id)) {
    // "screen" faz o fundo preto da imagem sumir sobre o painel
    return <img src={`${import.meta.env.BASE_URL}tracks/${track.id}-2010.jpg`} alt={`Traçado de ${track.name}`} className={`object-contain mix-blend-screen ${className}`} />;
  }
  return <TrackMap seed={track.seed} trackId={track.id} className={`${isSchematic(track.id) ? '' : 'brightness-[2.4]'} ${className}`} />;
}
