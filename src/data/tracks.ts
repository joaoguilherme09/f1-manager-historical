import type { TrackDef } from '../engine/types';

// Características dos circuitos. Tempos-base são referências do simulador
// (ajustados pela era em regulations.lapFactor), não recordes oficiais.
const T = (
  id: string, name: string, country: string, flag: string, laps: number, lengthKm: number,
  baseLap: number, pitLoss: number, power: number, downforce: number, tyreWear: number,
  overtaking: number, rain: number, sc: number, street = false,
): TrackDef => ({ id, name, country, flag, laps, lengthKm, baseLap, pitLoss, power, downforce, tyreWear, overtaking, rain, sc, street, seed: hash(id) });

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const TRACKS: Record<string, TrackDef> = Object.fromEntries([
  T('bahrain', 'Bahrain International Circuit', 'Bahrein', '🇧🇭', 57, 5.412, 97, 22, 0.6, 0.5, 1.2, 0.7, 0.02, 0.35),
  T('bahrain_end', 'Bahrain (traçado Endurance)', 'Bahrein', '🇧🇭', 49, 6.299, 119, 22, 0.6, 0.5, 1.1, 0.45, 0.02, 0.3),
  T('sakhir_outer', 'Bahrain (anel externo)', 'Bahrein', '🇧🇭', 87, 3.543, 59, 21, 0.8, 0.3, 0.9, 0.7, 0.02, 0.4),
  T('albert_park', 'Albert Park', 'Austrália', '🇦🇺', 58, 5.303, 89, 21, 0.55, 0.55, 0.9, 0.4, 0.2, 0.6, true),
  T('sepang', 'Sepang International Circuit', 'Malásia', '🇲🇾', 56, 5.543, 99, 22, 0.55, 0.6, 1.3, 0.65, 0.5, 0.35),
  T('shanghai', 'Shanghai International Circuit', 'China', '🇨🇳', 56, 5.451, 99, 23, 0.6, 0.55, 1.15, 0.7, 0.25, 0.35),
  T('catalunya', 'Circuit de Barcelona-Catalunya', 'Espanha', '🇪🇸', 66, 4.655, 82, 22, 0.45, 0.75, 1.25, 0.3, 0.08, 0.3),
  T('monaco', 'Circuit de Monaco', 'Mônaco', '🇲🇨', 78, 3.337, 77, 19, 0.2, 0.95, 0.6, 0.05, 0.15, 0.7, true),
  T('istanbul', 'Istanbul Park', 'Turquia', '🇹🇷', 58, 5.338, 90, 21, 0.55, 0.65, 1.2, 0.6, 0.15, 0.3),
  T('montreal', 'Circuit Gilles Villeneuve', 'Canadá', '🇨🇦', 70, 4.361, 77, 19, 0.8, 0.35, 0.9, 0.7, 0.2, 0.75),
  T('valencia', 'Valencia Street Circuit', 'Espanha', '🇪🇸', 57, 5.419, 102, 20, 0.55, 0.55, 0.85, 0.2, 0.05, 0.5, true),
  T('silverstone', 'Silverstone', 'Reino Unido', '🇬🇧', 52, 5.891, 92, 21, 0.55, 0.75, 1.25, 0.55, 0.35, 0.4),
  T('hockenheim', 'Hockenheimring', 'Alemanha', '🇩🇪', 67, 4.574, 77, 18, 0.65, 0.5, 1.0, 0.55, 0.3, 0.45),
  T('nurburgring', 'Nürburgring', 'Alemanha', '🇩🇪', 60, 5.148, 93, 21, 0.5, 0.6, 1.0, 0.5, 0.3, 0.35),
  T('hungaroring', 'Hungaroring', 'Hungria', '🇭🇺', 70, 4.381, 82, 20, 0.3, 0.9, 1.05, 0.2, 0.2, 0.3),
  T('spa', 'Spa-Francorchamps', 'Bélgica', '🇧🇪', 44, 7.004, 111, 20, 0.75, 0.5, 1.15, 0.7, 0.45, 0.5),
  T('monza', 'Autodromo Nazionale Monza', 'Itália', '🇮🇹', 53, 5.793, 85, 23, 0.95, 0.2, 0.85, 0.65, 0.15, 0.4),
  T('marina_bay', 'Marina Bay', 'Singapura', '🇸🇬', 61, 5.073, 106, 28, 0.3, 0.9, 1.0, 0.25, 0.2, 0.9, true),
  T('suzuka', 'Suzuka', 'Japão', '🇯🇵', 53, 5.807, 95, 21, 0.55, 0.75, 1.15, 0.4, 0.3, 0.35),
  T('yeongam', 'Korea International Circuit', 'Coreia do Sul', '🇰🇷', 55, 5.615, 104, 20, 0.65, 0.55, 1.05, 0.6, 0.25, 0.45),
  T('interlagos', 'Autódromo José Carlos Pace', 'Brasil', '🇧🇷', 71, 4.309, 74, 21, 0.6, 0.6, 1.05, 0.7, 0.4, 0.55),
  T('yas_marina', 'Yas Marina', 'Emirados Árabes', '🇦🇪', 55, 5.554, 104, 21, 0.55, 0.6, 0.85, 0.4, 0.01, 0.3),
  T('buddh', 'Buddh International Circuit', 'Índia', '🇮🇳', 60, 5.125, 89, 21, 0.65, 0.55, 1.0, 0.6, 0.02, 0.3),
  T('cota', 'Circuit of the Americas', 'Estados Unidos', '🇺🇸', 56, 5.513, 101, 21, 0.6, 0.65, 1.05, 0.6, 0.15, 0.35),
  T('red_bull_ring', 'Red Bull Ring', 'Áustria', '🇦🇹', 71, 4.318, 70, 20, 0.75, 0.45, 0.95, 0.65, 0.25, 0.45),
  T('sochi', 'Sochi Autodrom', 'Rússia', '🇷🇺', 53, 5.848, 100, 25, 0.65, 0.5, 0.7, 0.45, 0.1, 0.5),
  T('hermanos_rodriguez', 'Autódromo Hermanos Rodríguez', 'México', '🇲🇽', 71, 4.304, 81, 22, 0.75, 0.55, 0.9, 0.5, 0.1, 0.4),
  T('baku', 'Baku City Circuit', 'Azerbaijão', '🇦🇿', 51, 6.003, 107, 20, 0.85, 0.4, 0.8, 0.7, 0.05, 0.8, true),
  T('paul_ricard', 'Circuit Paul Ricard', 'França', '🇫🇷', 53, 5.842, 96, 24, 0.6, 0.6, 1.0, 0.4, 0.15, 0.25),
  T('mugello', 'Mugello', 'Itália', '🇮🇹', 59, 5.245, 82, 26, 0.55, 0.8, 1.2, 0.35, 0.15, 0.6),
  T('portimao', 'Autódromo Internacional do Algarve', 'Portugal', '🇵🇹', 66, 4.653, 83, 21, 0.55, 0.65, 0.95, 0.45, 0.1, 0.35),
  T('imola', 'Autodromo Enzo e Dino Ferrari', 'Itália', '🇮🇹', 63, 4.909, 80, 27, 0.55, 0.6, 0.9, 0.2, 0.3, 0.5),
  T('zandvoort', 'Circuit Zandvoort', 'Países Baixos', '🇳🇱', 72, 4.259, 75, 20, 0.35, 0.85, 1.05, 0.15, 0.3, 0.35),
  T('losail', 'Losail International Circuit', 'Catar', '🇶🇦', 57, 5.380, 87, 25, 0.55, 0.7, 1.3, 0.45, 0.01, 0.3),
  T('jeddah', 'Jeddah Corniche Circuit', 'Arábia Saudita', '🇸🇦', 50, 6.174, 94, 20, 0.85, 0.4, 0.8, 0.6, 0.01, 0.85, true),
].map((t) => [t.id, t]));

export const getTrack = (id: string) => TRACKS[id];
