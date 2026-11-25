import type { CalendarEntry, EngineSupplier, SeasonDef, SeasonTeamDef } from '../engine/types';

// ===== Grids e calendários históricos (formação do início de cada temporada) =====
// chassisRating/aeroBias/reliability são avaliações do jogo baseadas no desempenho
// histórico relativo de cada carro. Pilotos = dupla que abriu a temporada.

const tm = (
  id: string, name: string, short: string, chassis: string, engine: EngineSupplier, engineLabel: string,
  works: boolean, color: string, color2: string, chassisRating: number, aeroBias: number, reliability: number,
  budget: number, prestige: number, d1: string, d2: string, engineOverride?: number,
): SeasonTeamDef => ({ id, name, short, chassis, engine, engineLabel, works, color, color2, chassisRating, aeroBias, reliability, budget, prestige, drivers: [d1, d2], engineOverride });

const GP: Record<string, string> = {
  bahrain: 'GP do Bahrein', bahrain_end: 'GP do Bahrein', sakhir_outer: 'GP de Sakhir', albert_park: 'GP da Austrália',
  sepang: 'GP da Malásia', shanghai: 'GP da China', catalunya: 'GP da Espanha', monaco: 'GP de Mônaco',
  istanbul: 'GP da Turquia', montreal: 'GP do Canadá', valencia: 'GP da Europa', silverstone: 'GP da Grã-Bretanha',
  hockenheim: 'GP da Alemanha', nurburgring: 'GP da Alemanha', hungaroring: 'GP da Hungria', spa: 'GP da Bélgica',
  monza: 'GP da Itália', marina_bay: 'GP de Singapura', suzuka: 'GP do Japão', yeongam: 'GP da Coreia',
  interlagos: 'GP do Brasil', yas_marina: 'GP de Abu Dhabi', buddh: 'GP da Índia', cota: 'GP dos Estados Unidos',
  red_bull_ring: 'GP da Áustria', sochi: 'GP da Rússia', hermanos_rodriguez: 'GP do México', baku: 'GP do Azerbaijão',
  paul_ricard: 'GP da França', mugello: 'GP da Toscana', portimao: 'GP de Portugal', imola: 'GP da Emília-Romanha',
  zandvoort: 'GP dos Países Baixos', losail: 'GP do Catar', jeddah: 'GP da Arábia Saudita',
};

const cal = (...items: (string | [string, string] | [string, string, number])[]): CalendarEntry[] =>
  items.map((it) => {
    if (typeof it === 'string') return { track: it, gp: GP[it] };
    const [track, gp, sprintLaps] = it;
    return sprintLaps ? { track, gp, sprint: true, sprintLaps } : { track, gp };
  });

// Cores
const C = {
  rbr: ['#1e3a8a', '#e8002d'], mcl: ['#b9bfc6', '#e10600'], mclDark: ['#3a3d42', '#e10600'], mclPapaya: ['#ff8000', '#1d9bf0'],
  mclOrange: ['#ff8000', '#1a1a1a'], fer: ['#dc0000', '#fff200'], merSil: ['#c8ccce', '#00d2be'], merBlk: ['#1f1f1f', '#00d2be'],
  ren: ['#ffd800', '#1a1a1a'], lotus: ['#1a1a1a', '#c9a227'], alpine: ['#0a5bd7', '#ff4fa3'], wil: ['#f2f2f2', '#0a2c6c'],
  wilMartini: ['#ffffff', '#00a0de'], wilBlue: ['#0a5bd7', '#ffffff'], fi: ['#ffffff', '#f58020'], fiPink: ['#f596c8', '#ffffff'],
  rp: ['#f596c8', '#1e5bc6'], am: ['#00665e', '#cedc00'], str: ['#1e2a78', '#e20613'], at: ['#f4f4f4', '#1a2b4a'],
  atNavy: ['#1a2b4a', '#f4f4f4'], sau: ['#f2f2f2', '#3c3c3c'], sauBlue: ['#1e3a8a', '#ffd700'], sauRed: ['#f2f2f2', '#9b0000'],
  alfa: ['#9b0000', '#f2f2f2'], lotGreen: ['#004225', '#ffd800'], hrt: ['#c9c9c9', '#b22222'], vir: ['#1a1a1a', '#e10600'],
  mar: ['#c8102e', '#1a1a1a'], manor: ['#e10600', '#1e3a8a'], haas: ['#6e6e6e', '#e10600'], haasBlk: ['#1a1a1a', '#c9a227'],
  haasWhite: ['#f2f2f2', '#1e3a8a'],
};

const S = (year: number, teams: SeasonTeamDef[], calendar: CalendarEntry[]): SeasonDef => ({ year, teams, calendar });

export const SEASONS: Record<number, SeasonDef> = {
  2010: S(2010, [
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB6', 'renault', 'Renault RS27', false, C.rbr[0], C.rbr[1], 97, 0.8, 80, 380, 90, 'vettel', 'webber'),
    tm('mclaren', 'McLaren', 'MCL', 'MP4-25', 'mercedes', 'Mercedes FO108X', false, C.mcl[0], C.mcl[1], 90, 0.2, 88, 350, 92, 'button', 'hamilton'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'F10', 'ferrari', 'Ferrari 056', true, C.fer[0], C.fer[1], 91, 0.3, 86, 400, 98, 'massa', 'alonso'),
    tm('mercedes', 'Mercedes GP', 'MER', 'MGP W01', 'mercedes', 'Mercedes FO108X', true, C.merSil[0], C.merSil[1], 86, -0.1, 88, 330, 82, 'mschumacher', 'rosberg'),
    tm('enstone', 'Renault F1 Team', 'REN', 'R30', 'renault', 'Renault RS27', true, C.ren[0], C.ren[1], 84, 0.2, 85, 220, 75, 'kubica', 'petrov'),
    tm('williams', 'Williams', 'WIL', 'FW32', 'cosworth', 'Cosworth CA2010', false, C.wil[0], C.wil[1], 80, 0, 85, 150, 72, 'barrichello', 'hulkenberg'),
    tm('silverstone', 'Force India', 'FIN', 'VJM03', 'mercedes', 'Mercedes FO108X', false, C.fi[0], C.fi[1], 81, -0.4, 85, 110, 58, 'sutil', 'liuzzi'),
    tm('faenza', 'Toro Rosso', 'STR', 'STR5', 'ferrari', 'Ferrari 056', false, C.str[0], C.str[1], 76, 0.1, 83, 140, 55, 'buemi', 'alguersuari'),
    tm('caterham', 'Lotus Racing', 'LOT', 'T127', 'cosworth', 'Cosworth CA2010', false, C.lotGreen[0], C.lotGreen[1], 66, 0, 75, 80, 40, 'trulli', 'kovalainen'),
    tm('hrt', 'HRT F1 Team', 'HRT', 'F110', 'cosworth', 'Cosworth CA2010', false, C.hrt[0], C.hrt[1], 60, 0, 70, 50, 30, 'bsenna', 'chandhok'),
    tm('hinwil', 'BMW Sauber', 'SAU', 'C29', 'ferrari', 'Ferrari 056', false, C.sau[0], C.sau[1], 79, 0.1, 76, 120, 62, 'delarosa', 'kobayashi'),
    tm('marussia', 'Virgin Racing', 'VIR', 'VR-01', 'cosworth', 'Cosworth CA2010', false, C.vir[0], C.vir[1], 64, -0.2, 70, 65, 35, 'glock', 'digrassi'),
  ], cal('bahrain_end', 'albert_park', 'sepang', 'shanghai', 'catalunya', 'monaco', 'istanbul', 'montreal', 'valencia', 'silverstone', 'hockenheim', 'hungaroring', 'spa', 'monza', 'marina_bay', 'suzuka', 'yeongam', 'interlagos', 'yas_marina')),

  2011: S(2011, [
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB7', 'renault', 'Renault RS27', false, C.rbr[0], C.rbr[1], 98, 0.9, 85, 380, 94, 'vettel', 'webber'),
    tm('mclaren', 'McLaren', 'MCL', 'MP4-26', 'mercedes', 'Mercedes FO108Y', false, C.mcl[0], C.mcl[1], 93, 0.3, 88, 350, 92, 'hamilton', 'button'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', '150° Italia', 'ferrari', 'Ferrari 056', true, C.fer[0], C.fer[1], 89, 0.1, 89, 400, 97, 'alonso', 'massa'),
    tm('mercedes', 'Mercedes GP', 'MER', 'MGP W02', 'mercedes', 'Mercedes FO108Y', true, C.merSil[0], C.merSil[1], 86, -0.2, 86, 330, 82, 'mschumacher', 'rosberg'),
    tm('enstone', 'Lotus Renault GP', 'LRG', 'R31', 'renault', 'Renault RS27', true, C.lotus[0], C.lotus[1], 83, 0, 82, 210, 72, 'heidfeld', 'petrov'),
    tm('silverstone', 'Force India', 'FIN', 'VJM04', 'mercedes', 'Mercedes FO108Y', false, C.fi[0], C.fi[1], 81, -0.3, 86, 110, 58, 'sutil', 'diresta'),
    tm('hinwil', 'Sauber', 'SAU', 'C30', 'ferrari', 'Ferrari 056', false, C.sau[0], C.sau[1], 80, 0, 84, 120, 60, 'kobayashi', 'perez'),
    tm('faenza', 'Toro Rosso', 'STR', 'STR6', 'ferrari', 'Ferrari 056', false, C.str[0], C.str[1], 80, 0, 85, 140, 55, 'buemi', 'alguersuari'),
    tm('williams', 'Williams', 'WIL', 'FW33', 'cosworth', 'Cosworth CA2011', false, C.wil[0], C.wil[1], 74, -0.1, 80, 140, 68, 'barrichello', 'maldonado'),
    tm('caterham', 'Team Lotus', 'LOT', 'T128', 'renault', 'Renault RS27', false, C.lotGreen[0], C.lotGreen[1], 69, 0, 80, 85, 42, 'trulli', 'kovalainen'),
    tm('hrt', 'HRT F1 Team', 'HRT', 'F111', 'cosworth', 'Cosworth CA2011', false, C.hrt[0], C.hrt[1], 62, 0, 76, 50, 30, 'liuzzi', 'karthikeyan'),
    tm('marussia', 'Marussia Virgin Racing', 'VIR', 'MVR-02', 'cosworth', 'Cosworth CA2011', false, C.vir[0], C.vir[1], 64, -0.2, 76, 65, 34, 'glock', 'dambrosio'),
  ], cal('albert_park', 'sepang', 'shanghai', 'istanbul', 'catalunya', 'monaco', 'montreal', 'valencia', 'silverstone', 'nurburgring', 'hungaroring', 'spa', 'monza', 'marina_bay', 'suzuka', 'yeongam', 'buddh', 'yas_marina', 'interlagos')),

  2012: S(2012, [
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB8', 'renault', 'Renault RS27', false, C.rbr[0], C.rbr[1], 94, 0.8, 83, 380, 95, 'vettel', 'webber'),
    tm('mclaren', 'McLaren', 'MCL', 'MP4-27', 'mercedes', 'Mercedes FO108Z', false, C.mcl[0], C.mcl[1], 93, 0.2, 82, 350, 92, 'button', 'hamilton'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'F2012', 'ferrari', 'Ferrari 056', true, C.fer[0], C.fer[1], 89, 0, 90, 400, 97, 'alonso', 'massa'),
    tm('mercedes', 'Mercedes AMG', 'MER', 'F1 W03', 'mercedes', 'Mercedes FO108Z', true, C.merSil[0], C.merSil[1], 87, -0.3, 84, 330, 82, 'mschumacher', 'rosberg'),
    tm('enstone', 'Lotus F1 Team', 'LOT', 'E20', 'renault', 'Renault RS27', false, C.lotus[0], C.lotus[1], 91, 0.4, 86, 200, 74, 'raikkonen', 'grosjean'),
    tm('silverstone', 'Force India', 'FIN', 'VJM05', 'mercedes', 'Mercedes FO108Z', false, C.fi[0], C.fi[1], 84, -0.3, 87, 110, 58, 'diresta', 'hulkenberg'),
    tm('hinwil', 'Sauber', 'SAU', 'C31', 'ferrari', 'Ferrari 056', false, C.sau[0], C.sau[1], 87, 0.1, 86, 120, 60, 'kobayashi', 'perez'),
    tm('faenza', 'Toro Rosso', 'STR', 'STR7', 'ferrari', 'Ferrari 056', false, C.str[0], C.str[1], 80, 0, 85, 140, 55, 'ricciardo', 'vergne'),
    tm('williams', 'Williams', 'WIL', 'FW34', 'renault', 'Renault RS27', false, C.wil[0], C.wil[1], 85, 0.1, 82, 150, 68, 'maldonado', 'bsenna'),
    tm('caterham', 'Caterham F1 Team', 'CAT', 'CT01', 'renault', 'Renault RS27', false, C.lotGreen[0], C.lotGreen[1], 71, 0, 82, 85, 42, 'kovalainen', 'petrov'),
    tm('hrt', 'HRT F1 Team', 'HRT', 'F112', 'cosworth', 'Cosworth CA2012', false, C.hrt[0], C.hrt[1], 64, 0, 76, 45, 28, 'delarosa', 'karthikeyan'),
    tm('marussia', 'Marussia F1 Team', 'MAR', 'MR01', 'cosworth', 'Cosworth CA2012', false, C.mar[0], C.mar[1], 67, -0.2, 80, 65, 34, 'glock', 'pic'),
  ], cal('albert_park', 'sepang', 'shanghai', 'bahrain', 'catalunya', 'monaco', 'montreal', 'valencia', 'silverstone', 'hockenheim', 'hungaroring', 'spa', 'monza', 'marina_bay', 'suzuka', 'yeongam', 'buddh', 'yas_marina', 'cota', 'interlagos')),

  2013: S(2013, [
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB9', 'renault', 'Renault RS27', false, C.rbr[0], C.rbr[1], 97, 0.9, 86, 390, 96, 'vettel', 'webber'),
    tm('mercedes', 'Mercedes AMG', 'MER', 'F1 W04', 'mercedes', 'Mercedes FO108F', true, C.merSil[0], C.merSil[1], 92, 0, 86, 350, 85, 'hamilton', 'rosberg'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'F138', 'ferrari', 'Ferrari 056', true, C.fer[0], C.fer[1], 90, 0, 90, 400, 96, 'alonso', 'massa'),
    tm('enstone', 'Lotus F1 Team', 'LOT', 'E21', 'renault', 'Renault RS27', false, C.lotus[0], C.lotus[1], 91, 0.4, 86, 190, 74, 'raikkonen', 'grosjean'),
    tm('mclaren', 'McLaren', 'MCL', 'MP4-28', 'mercedes', 'Mercedes FO108F', false, C.mcl[0], C.mcl[1], 85, 0.1, 86, 340, 90, 'button', 'perez'),
    tm('silverstone', 'Force India', 'FIN', 'VJM06', 'mercedes', 'Mercedes FO108F', false, C.fi[0], C.fi[1], 84, -0.3, 87, 110, 58, 'sutil', 'diresta'),
    tm('hinwil', 'Sauber', 'SAU', 'C32', 'ferrari', 'Ferrari 056', false, C.sau[0], C.sau[1], 82, 0, 85, 110, 58, 'hulkenberg', 'gutierrez'),
    tm('faenza', 'Toro Rosso', 'STR', 'STR8', 'ferrari', 'Ferrari 056', false, C.str[0], C.str[1], 82, 0, 86, 140, 55, 'vergne', 'ricciardo'),
    tm('williams', 'Williams', 'WIL', 'FW35', 'renault', 'Renault RS27', false, C.wil[0], C.wil[1], 77, 0, 84, 140, 66, 'maldonado', 'bottas'),
    tm('marussia', 'Marussia F1 Team', 'MAR', 'MR02', 'cosworth', 'Cosworth CA2013', false, C.mar[0], C.mar[1], 68, -0.2, 82, 65, 34, 'chilton', 'bianchi'),
    tm('caterham', 'Caterham F1 Team', 'CAT', 'CT03', 'renault', 'Renault RS27', false, C.lotGreen[0], C.lotGreen[1], 67, 0, 82, 80, 40, 'pic', 'vandergarde'),
  ], cal('albert_park', 'sepang', 'shanghai', 'bahrain', 'catalunya', 'monaco', 'montreal', 'silverstone', 'nurburgring', 'hungaroring', 'spa', 'monza', 'marina_bay', 'yeongam', 'suzuka', 'buddh', 'yas_marina', 'cota', 'interlagos')),

  2014: S(2014, [
    tm('mercedes', 'Mercedes AMG Petronas', 'MER', 'F1 W05 Hybrid', 'mercedes', 'Mercedes PU106A Hybrid', true, C.merSil[0], C.merSil[1], 96, 0.2, 84, 380, 92, 'hamilton', 'rosberg'),
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB10', 'renault', 'Renault Energy F1-2014', false, C.rbr[0], C.rbr[1], 95, 0.9, 82, 380, 95, 'vettel', 'ricciardo'),
    tm('williams', 'Williams Martini Racing', 'WIL', 'FW36', 'mercedes', 'Mercedes PU106A Hybrid', false, C.wilMartini[0], C.wilMartini[1], 86, -0.6, 86, 150, 68, 'massa', 'bottas'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'F14 T', 'ferrari', 'Ferrari 059/3', true, C.fer[0], C.fer[1], 86, 0, 86, 400, 95, 'alonso', 'raikkonen'),
    tm('mclaren', 'McLaren Mercedes', 'MCL', 'MP4-29', 'mercedes', 'Mercedes PU106A Hybrid', false, C.mcl[0], C.mcl[1], 84, 0, 85, 330, 86, 'button', 'magnussen'),
    tm('silverstone', 'Force India', 'FIN', 'VJM07', 'mercedes', 'Mercedes PU106A Hybrid', false, C.fi[0], C.fi[1], 83, -0.4, 87, 110, 58, 'hulkenberg', 'perez'),
    tm('faenza', 'Toro Rosso', 'STR', 'STR9', 'renault', 'Renault Energy F1-2014', false, C.str[0], C.str[1], 81, 0.1, 80, 140, 55, 'vergne', 'kvyat'),
    tm('enstone', 'Lotus F1 Team', 'LOT', 'E22', 'renault', 'Renault Energy F1-2014', false, C.lotus[0], C.lotus[1], 77, 0.2, 76, 160, 66, 'grosjean', 'maldonado'),
    tm('marussia', 'Marussia F1 Team', 'MAR', 'MR03', 'ferrari', 'Ferrari 059/3', false, C.mar[0], C.mar[1], 74, 0, 84, 65, 34, 'chilton', 'bianchi'),
    tm('hinwil', 'Sauber', 'SAU', 'C33', 'ferrari', 'Ferrari 059/3', false, C.sau[0], C.sau[1], 74, 0, 83, 100, 55, 'sutil', 'gutierrez'),
    tm('caterham', 'Caterham F1 Team', 'CAT', 'CT05', 'renault', 'Renault Energy F1-2014', false, C.lotGreen[0], C.lotGreen[1], 70, 0, 78, 70, 36, 'kobayashi', 'ericsson'),
  ], cal('albert_park', 'sepang', 'bahrain', 'shanghai', 'catalunya', 'monaco', 'montreal', 'red_bull_ring', 'silverstone', 'hockenheim', 'hungaroring', 'spa', 'monza', 'marina_bay', 'suzuka', 'sochi', 'cota', 'interlagos', 'yas_marina')),

  2015: S(2015, [
    tm('mercedes', 'Mercedes AMG Petronas', 'MER', 'F1 W06 Hybrid', 'mercedes', 'Mercedes PU106B Hybrid', true, C.merSil[0], C.merSil[1], 97, 0.3, 88, 400, 96, 'hamilton', 'rosberg'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'SF15-T', 'ferrari', 'Ferrari 059/4', true, C.fer[0], C.fer[1], 92, 0.2, 88, 400, 95, 'vettel', 'raikkonen'),
    tm('williams', 'Williams Martini Racing', 'WIL', 'FW37', 'mercedes', 'Mercedes PU106B Hybrid', false, C.wilMartini[0], C.wilMartini[1], 86, -0.6, 88, 160, 70, 'massa', 'bottas'),
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB11', 'renault', 'Renault Energy F1-2015', false, C.rbr[0], C.rbr[1], 91, 0.9, 80, 370, 92, 'ricciardo', 'kvyat'),
    tm('silverstone', 'Force India', 'FIN', 'VJM08', 'mercedes', 'Mercedes PU106B Hybrid', false, C.fi[0], C.fi[1], 85, -0.3, 88, 100, 58, 'hulkenberg', 'perez'),
    tm('enstone', 'Lotus F1 Team', 'LOT', 'E23 Hybrid', 'mercedes', 'Mercedes PU106B Hybrid', false, C.lotus[0], C.lotus[1], 85, 0.1, 84, 120, 60, 'grosjean', 'maldonado'),
    tm('faenza', 'Toro Rosso', 'STR', 'STR10', 'renault', 'Renault Energy F1-2015', false, C.str[0], C.str[1], 86, 0.3, 78, 140, 56, 'verstappen', 'sainz'),
    tm('hinwil', 'Sauber', 'SAU', 'C34', 'ferrari', 'Ferrari 059/4', false, C.sauBlue[0], C.sauBlue[1], 80, 0, 86, 100, 52, 'ericsson', 'nasr'),
    tm('mclaren', 'McLaren Honda', 'MCL', 'MP4-30', 'honda', 'Honda RA615H', false, C.mclDark[0], C.mclDark[1], 83, 0.3, 80, 330, 84, 'alonso', 'button'),
    tm('marussia', 'Manor Marussia', 'MAN', 'MR03B', 'ferrari', 'Ferrari 059/3 (2014)', false, C.mar[0], C.mar[1], 66, 0, 84, 60, 30, 'stevens', 'merhi', 85),
  ], cal('albert_park', 'sepang', 'shanghai', 'bahrain', 'catalunya', 'monaco', 'montreal', 'red_bull_ring', 'silverstone', 'hungaroring', 'spa', 'monza', 'marina_bay', 'suzuka', 'sochi', 'cota', 'hermanos_rodriguez', 'interlagos', 'yas_marina')),

  2016: S(2016, [
    tm('mercedes', 'Mercedes AMG Petronas', 'MER', 'F1 W07 Hybrid', 'mercedes', 'Mercedes PU106C Hybrid', true, C.merSil[0], C.merSil[1], 97, 0.3, 87, 400, 97, 'hamilton', 'rosberg'),
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB12', 'renault', 'TAG Heuer (Renault)', false, C.rbr[0], C.rbr[1], 96, 0.9, 85, 370, 92, 'ricciardo', 'kvyat'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'SF16-H', 'ferrari', 'Ferrari 061', true, C.fer[0], C.fer[1], 90, 0.1, 86, 410, 95, 'vettel', 'raikkonen'),
    tm('silverstone', 'Force India', 'FIN', 'VJM09', 'mercedes', 'Mercedes PU106C Hybrid', false, C.fi[0], C.fi[1], 87, -0.2, 89, 105, 60, 'hulkenberg', 'perez'),
    tm('williams', 'Williams Martini Racing', 'WIL', 'FW38', 'mercedes', 'Mercedes PU106C Hybrid', false, C.wilMartini[0], C.wilMartini[1], 84, -0.6, 88, 150, 68, 'massa', 'bottas'),
    tm('mclaren', 'McLaren Honda', 'MCL', 'MP4-31', 'honda', 'Honda RA616H', false, C.mclDark[0], C.mclDark[1], 86, 0.3, 84, 320, 82, 'alonso', 'button'),
    tm('faenza', 'Toro Rosso', 'STR', 'STR11', 'ferrari', 'Ferrari 060 (2015)', false, C.str[0], C.str[1], 85, 0.4, 84, 130, 56, 'verstappen', 'sainz', 87),
    tm('haas', 'Haas F1 Team', 'HAA', 'VF-16', 'ferrari', 'Ferrari 061', false, C.haas[0], C.haas[1], 82, 0, 82, 120, 50, 'grosjean', 'gutierrez'),
    tm('enstone', 'Renault Sport F1', 'REN', 'R.S.16', 'renault', 'Renault R.E.16', true, C.ren[0], C.ren[1], 79, 0, 82, 210, 66, 'magnussen', 'palmer'),
    tm('hinwil', 'Sauber', 'SAU', 'C35', 'ferrari', 'Ferrari 061', false, C.sauBlue[0], C.sauBlue[1], 77, 0, 84, 80, 48, 'ericsson', 'nasr'),
    tm('marussia', 'Manor Racing', 'MRT', 'MRT05', 'mercedes', 'Mercedes PU106C Hybrid', false, C.manor[0], C.manor[1], 76, -0.4, 85, 65, 32, 'wehrlein', 'haryanto'),
  ], cal('albert_park', 'bahrain', 'shanghai', 'sochi', 'catalunya', 'monaco', 'montreal', ['baku', 'GP da Europa'], 'red_bull_ring', 'silverstone', 'hungaroring', 'hockenheim', 'spa', 'monza', 'marina_bay', 'sepang', 'suzuka', 'cota', 'hermanos_rodriguez', 'interlagos', 'yas_marina')),

  2017: S(2017, [
    tm('mercedes', 'Mercedes AMG Petronas', 'MER', 'F1 W08 EQ Power+', 'mercedes', 'Mercedes M08 EQ Power+', true, C.merSil[0], C.merSil[1], 97, 0.2, 90, 410, 97, 'hamilton', 'bottas'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'SF70H', 'ferrari', 'Ferrari 062', true, C.fer[0], C.fer[1], 96, 0.5, 87, 410, 96, 'vettel', 'raikkonen'),
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB13', 'renault', 'TAG Heuer (Renault)', false, C.rbr[0], C.rbr[1], 94, 0.9, 80, 360, 92, 'ricciardo', 'verstappen'),
    tm('silverstone', 'Force India', 'FIN', 'VJM10', 'mercedes', 'Mercedes M08 EQ Power+', false, C.fiPink[0], C.fiPink[1], 86, -0.2, 90, 110, 62, 'perez', 'ocon'),
    tm('williams', 'Williams Martini Racing', 'WIL', 'FW40', 'mercedes', 'Mercedes M08 EQ Power+', false, C.wilMartini[0], C.wilMartini[1], 82, -0.5, 88, 150, 64, 'massa', 'stroll'),
    tm('enstone', 'Renault Sport F1', 'REN', 'R.S.17', 'renault', 'Renault R.E.17', true, C.ren[0], C.ren[1], 85, 0.1, 80, 230, 68, 'hulkenberg', 'palmer'),
    tm('faenza', 'Toro Rosso', 'STR', 'STR12', 'renault', 'Renault R.E.17', false, C.str[0], C.str[1], 83, 0.3, 78, 130, 55, 'kvyat', 'sainz'),
    tm('haas', 'Haas F1 Team', 'HAA', 'VF-17', 'ferrari', 'Ferrari 062', false, C.haas[0], C.haas[1], 83, 0, 84, 120, 52, 'grosjean', 'magnussen'),
    tm('mclaren', 'McLaren Honda', 'MCL', 'MCL32', 'honda', 'Honda RA617H', false, C.mclOrange[0], C.mclOrange[1], 87, 0.5, 74, 300, 80, 'alonso', 'vandoorne'),
    tm('hinwil', 'Sauber', 'SAU', 'C36', 'ferrari', 'Ferrari 061 (2016)', false, C.sauBlue[0], C.sauBlue[1], 76, 0, 84, 80, 46, 'ericsson', 'wehrlein', 91),
  ], cal('albert_park', 'shanghai', 'bahrain', 'sochi', 'catalunya', 'monaco', 'montreal', 'baku', 'red_bull_ring', 'silverstone', 'hungaroring', 'spa', 'monza', 'marina_bay', 'sepang', 'suzuka', 'cota', 'hermanos_rodriguez', 'interlagos', 'yas_marina')),

  2018: S(2018, [
    tm('mercedes', 'Mercedes AMG Petronas', 'MER', 'F1 W09 EQ Power+', 'mercedes', 'Mercedes M09 EQ Power+', true, C.merSil[0], C.merSil[1], 97, 0.2, 90, 420, 97, 'hamilton', 'bottas'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'SF71H', 'ferrari', 'Ferrari 062 EVO', true, C.fer[0], C.fer[1], 96, 0.4, 88, 420, 96, 'vettel', 'raikkonen'),
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB14', 'renault', 'TAG Heuer (Renault)', false, C.rbr[0], C.rbr[1], 96, 0.9, 80, 360, 92, 'ricciardo', 'verstappen'),
    tm('enstone', 'Renault Sport F1', 'REN', 'R.S.18', 'renault', 'Renault R.E.18', true, C.ren[0], C.ren[1], 86, 0.1, 84, 250, 70, 'hulkenberg', 'sainz'),
    tm('haas', 'Haas F1 Team', 'HAA', 'VF-18', 'ferrari', 'Ferrari 062 EVO', false, C.haas[0], C.haas[1], 87, 0, 86, 125, 54, 'grosjean', 'magnussen'),
    tm('mclaren', 'McLaren', 'MCL', 'MCL33', 'renault', 'Renault R.E.18', false, C.mclPapaya[0], C.mclPapaya[1], 82, 0.2, 82, 280, 78, 'alonso', 'vandoorne'),
    tm('silverstone', 'Force India', 'FIN', 'VJM11', 'mercedes', 'Mercedes M09 EQ Power+', false, C.fiPink[0], C.fiPink[1], 86, -0.2, 90, 100, 60, 'perez', 'ocon'),
    tm('hinwil', 'Alfa Romeo Sauber', 'SAU', 'C37', 'ferrari', 'Ferrari 062 EVO', false, C.sauRed[0], C.sauRed[1], 83, 0, 86, 100, 52, 'ericsson', 'leclerc'),
    tm('faenza', 'Toro Rosso', 'STR', 'STR13', 'honda', 'Honda RA618H', false, C.str[0], C.str[1], 81, 0.2, 80, 130, 55, 'gasly', 'hartley'),
    tm('williams', 'Williams Martini Racing', 'WIL', 'FW41', 'mercedes', 'Mercedes M09 EQ Power+', false, '#ffffff', '#0a1f44', 76, -0.3, 86, 140, 60, 'stroll', 'sirotkin'),
  ], cal('albert_park', 'bahrain', 'shanghai', 'baku', 'catalunya', 'monaco', 'montreal', 'paul_ricard', 'red_bull_ring', 'silverstone', 'hockenheim', 'hungaroring', 'spa', 'monza', 'marina_bay', 'sochi', 'suzuka', 'cota', 'hermanos_rodriguez', 'interlagos', 'yas_marina')),

  2019: S(2019, [
    tm('mercedes', 'Mercedes AMG Petronas', 'MER', 'F1 W10 EQ Power+', 'mercedes', 'Mercedes M10 EQ Power+', true, C.merSil[0], C.merSil[1], 98, 0.4, 92, 420, 98, 'hamilton', 'bottas'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'SF90', 'ferrari', 'Ferrari 064', true, C.fer[0], C.fer[1], 93, -0.4, 88, 420, 96, 'vettel', 'leclerc'),
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB15', 'honda', 'Honda RA619H', false, C.rbr[0], C.rbr[1], 94, 0.8, 86, 360, 92, 'verstappen', 'gasly'),
    tm('mclaren', 'McLaren', 'MCL', 'MCL34', 'renault', 'Renault E-Tech 19', false, C.mclPapaya[0], C.mclPapaya[1], 88, 0.2, 84, 280, 78, 'sainz', 'norris'),
    tm('enstone', 'Renault F1 Team', 'REN', 'R.S.19', 'renault', 'Renault E-Tech 19', true, C.ren[0], C.ren[1], 86, -0.2, 80, 260, 70, 'ricciardo', 'hulkenberg'),
    tm('faenza', 'Toro Rosso', 'STR', 'STR14', 'honda', 'Honda RA619H', false, C.str[0], C.str[1], 85, 0.2, 86, 130, 56, 'kvyat', 'albon'),
    tm('silverstone', 'Racing Point', 'RPT', 'RP19', 'mercedes', 'BWT Mercedes M10', false, C.rp[0], C.rp[1], 85, -0.2, 90, 140, 60, 'perez', 'stroll'),
    tm('hinwil', 'Alfa Romeo Racing', 'ALF', 'C38', 'ferrari', 'Ferrari 064', false, C.alfa[0], C.alfa[1], 85, 0, 86, 130, 56, 'raikkonen', 'giovinazzi'),
    tm('haas', 'Haas F1 Team', 'HAA', 'VF-19', 'ferrari', 'Ferrari 064', false, C.haasBlk[0], C.haasBlk[1], 84, 0.2, 86, 130, 54, 'grosjean', 'magnussen'),
    tm('williams', 'Williams Racing', 'WIL', 'FW42', 'mercedes', 'Mercedes M10 EQ Power+', false, C.wilBlue[0], C.wilBlue[1], 74, 0, 88, 130, 58, 'russell', 'kubica'),
  ], cal('albert_park', 'bahrain', 'shanghai', 'baku', 'catalunya', 'monaco', 'montreal', 'paul_ricard', 'red_bull_ring', 'silverstone', 'hockenheim', 'hungaroring', 'spa', 'monza', 'marina_bay', 'sochi', 'suzuka', 'hermanos_rodriguez', 'cota', 'interlagos', 'yas_marina')),

  2020: S(2020, [
    tm('mercedes', 'Mercedes-AMG Petronas', 'MER', 'F1 W11 EQ Performance', 'mercedes', 'Mercedes M11 EQ Performance', true, C.merBlk[0], C.merBlk[1], 99, 0.4, 92, 420, 98, 'hamilton', 'bottas'),
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB16', 'honda', 'Honda RA620H', false, C.rbr[0], C.rbr[1], 95, 0.8, 87, 360, 92, 'verstappen', 'albon'),
    tm('mclaren', 'McLaren', 'MCL', 'MCL35', 'renault', 'Renault E-Tech 20', false, C.mclPapaya[0], C.mclPapaya[1], 90, 0.2, 86, 270, 80, 'sainz', 'norris'),
    tm('silverstone', 'Racing Point', 'RPT', 'RP20', 'mercedes', 'BWT Mercedes M11', false, C.rp[0], C.rp[1], 92, 0.3, 90, 150, 62, 'perez', 'stroll'),
    tm('enstone', 'Renault DP World F1', 'REN', 'R.S.20', 'renault', 'Renault E-Tech 20', true, C.ren[0], C.ren[1], 89, -0.2, 86, 250, 70, 'ricciardo', 'ocon'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'SF1000', 'ferrari', 'Ferrari 065', true, C.fer[0], C.fer[1], 88, 0.2, 88, 400, 95, 'leclerc', 'vettel'),
    tm('faenza', 'AlphaTauri', 'AT', 'AT01', 'honda', 'Honda RA620H', false, C.at[0], C.at[1], 88, 0.2, 87, 135, 58, 'gasly', 'kvyat'),
    tm('hinwil', 'Alfa Romeo Racing', 'ALF', 'C39', 'ferrari', 'Ferrari 065', false, C.alfa[0], C.alfa[1], 81, 0, 87, 130, 54, 'raikkonen', 'giovinazzi'),
    tm('haas', 'Haas F1 Team', 'HAA', 'VF-20', 'ferrari', 'Ferrari 065', false, C.haasWhite[0], '#e10600', 80, 0.1, 86, 120, 52, 'grosjean', 'magnussen'),
    tm('williams', 'Williams Racing', 'WIL', 'FW43', 'mercedes', 'Mercedes M11 EQ Performance', false, C.wilBlue[0], C.wilBlue[1], 79, -0.2, 88, 120, 56, 'russell', 'latifi'),
  ], cal(['red_bull_ring', 'GP da Áustria'], ['red_bull_ring', 'GP da Estíria'], 'hungaroring', 'silverstone', ['silverstone', 'GP do 70º Aniversário'], 'catalunya', 'spa', 'monza', 'mugello', 'sochi', ['nurburgring', 'GP de Eifel'], 'portimao', 'imola', 'istanbul', 'bahrain', 'sakhir_outer', 'yas_marina')),

  2021: S(2021, [
    tm('rbr', 'Red Bull Racing', 'RBR', 'RB16B', 'honda', 'Honda RA621H', false, C.rbr[0], C.rbr[1], 97, 0.6, 87, 330, 94, 'verstappen', 'perez'),
    tm('mercedes', 'Mercedes-AMG Petronas', 'MER', 'F1 W12 E Performance', 'mercedes', 'Mercedes M12 E Performance', true, C.merBlk[0], C.merBlk[1], 97, 0, 90, 340, 98, 'hamilton', 'bottas'),
    tm('mclaren', 'McLaren', 'MCL', 'MCL35M', 'mercedes', 'Mercedes M12 E Performance', false, C.mclPapaya[0], C.mclPapaya[1], 91, -0.1, 88, 260, 82, 'ricciardo', 'norris'),
    tm('ferrari', 'Scuderia Ferrari', 'FER', 'SF21', 'ferrari', 'Ferrari 065/6', true, C.fer[0], C.fer[1], 92, 0.4, 88, 340, 95, 'leclerc', 'sainz'),
    tm('enstone', 'Alpine F1 Team', 'ALP', 'A521', 'renault', 'Renault E-Tech 20B', true, C.alpine[0], C.alpine[1], 88, -0.2, 86, 250, 70, 'alonso', 'ocon'),
    tm('faenza', 'Scuderia AlphaTauri', 'AT', 'AT02', 'honda', 'Honda RA621H', false, C.atNavy[0], C.atNavy[1], 89, 0.2, 86, 150, 60, 'gasly', 'tsunoda'),
    tm('silverstone', 'Aston Martin', 'AMR', 'AMR21', 'mercedes', 'Mercedes M12 E Performance', false, C.am[0], C.am[1], 86, -0.3, 88, 200, 66, 'vettel', 'stroll'),
    tm('williams', 'Williams Racing', 'WIL', 'FW43B', 'mercedes', 'Mercedes M12 E Performance', false, '#0a2a6e', '#00a0de', 84, -0.3, 88, 150, 56, 'russell', 'latifi'),
    tm('hinwil', 'Alfa Romeo Racing', 'ALF', 'C41', 'ferrari', 'Ferrari 065/6', false, C.alfa[0], C.alfa[1], 84, 0, 87, 140, 54, 'raikkonen', 'giovinazzi'),
    tm('haas', 'Haas F1 Team', 'HAA', 'VF-21', 'ferrari', 'Ferrari 065/6', false, C.haasWhite[0], C.haasWhite[1], 75, 0, 86, 120, 50, 'mickschumacher', 'mazepin'),
  ], cal('bahrain', 'imola', 'portimao', 'catalunya', 'monaco', 'baku', 'paul_ricard', ['red_bull_ring', 'GP da Estíria'], 'red_bull_ring', ['silverstone', 'GP da Grã-Bretanha', 17], 'hungaroring', 'spa', 'zandvoort', ['monza', 'GP da Itália', 18], 'sochi', 'istanbul', 'cota', ['hermanos_rodriguez', 'GP da Cidade do México'], ['interlagos', 'GP de São Paulo', 24], 'losail', 'jeddah', 'yas_marina')),
};

export const YEARS = Object.keys(SEASONS).map(Number).sort((a, b) => a - b);
export const FIRST_YEAR = 2010;
export const LAST_YEAR = 2021;

// Lista de teams que existiram em cada ano (para obter linhagem → nome)
export function teamDef(year: number, id: string) {
  return SEASONS[year]?.teams.find((t) => t.id === id);
}

// Ano final em que um piloto permaneceu na mesma linhagem de equipe (contrato histórico)
export function historicalContractEnd(driverId: string, teamId: string, fromYear: number): number {
  let y = fromYear;
  while (y + 1 <= LAST_YEAR && SEASONS[y + 1]?.teams.some((t) => t.id === teamId && t.drivers.includes(driverId))) y++;
  return Math.min(y, fromYear + 3);
}
