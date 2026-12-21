// Circuito navegável da pilotagem arcade, construído a partir dos traçados reais já
// existentes no jogo (src/data/trackLayouts.ts) e das características de src/data/tracks.ts.
// Nada é inventado no traçado: a linha central é a do TrackMap, suavizada e levada à escala
// do comprimento oficial (TrackDef.lengthKm). Larguras, zebras, áreas de escape, barreiras
// e boxes são uma camada de navegação/colisão gerada sobre ela.
import { TRACK_LAYOUTS } from '../../data/trackLayouts';
import { getTrack } from '../../data/tracks';
import { catmullClosed, closedLength, resampleClosed, signedArea, smoothClosed } from './geometry';

export type Surface = 'asphalt' | 'kerb' | 'grass' | 'gravel' | 'runoff' | 'barrier' | 'pit' | 'pitwall';

/** Circuitos de rua cercados por muros (área de escape mínima). */
const WALLED = new Set(['monaco', 'marina_bay', 'valencia', 'baku', 'jeddah']);
/** Circuitos semipermanentes: muros mais próximos, mas com caixas de brita. */
const SEMI = new Set(['albert_park', 'montreal', 'sochi']);
/** Limite de velocidade nos boxes (km/h). Os circuitos mais apertados usam 60 km/h. */
const PIT_LIMIT_60 = new Set(['monaco', 'marina_bay']);

export interface PitLane {
  /** Lado da pista em que fica o pit lane (+1 / −1, no sentido da normal). */
  side: 1 | -1;
  /** Posição (m) onde a entrada se separa da pista e onde a saída volta a ela. */
  entry: number;
  exit: number;
  /** Comprimento total, da entrada à saída (no sentido da corrida). */
  length: number;
  /** Trecho com limitador obrigatório (linhas de controle de velocidade). */
  limitStart: number;
  limitEnd: number;
  limitKmh: number;
  /** Comprimento das rampas de entrada e saída (sem muro). */
  ramp: number;
  /** Distância lateral do centro do pit lane até a linha central da pista. */
  laneOffset: number;
  laneWidth: number;
  /** Posição dos boxes (m), na ordem das equipes. */
  boxes: number[];
  /** Linha de liberação: depois dela o piloto reassume o controle. */
  release: number;
}

export interface DrsZone { start: number; end: number }
