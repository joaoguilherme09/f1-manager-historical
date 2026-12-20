import type { DriverDef } from '../engine/types';

// Base de pilotos da era 2010–2021. "peak" é a avaliação no auge da carreira
// (escala do jogo); a avaliação de cada ano é derivada pela idade/experiência.
// avail = anos em que o piloto esteve (ou poderia estar) no grid.
const D = (
  id: string, name: string, code: string, nat: string, born: number, peak: number,
  avail: [number, number][], mods: Partial<DriverDef> = {},
): DriverDef => ({ id, name, code, nat, born, peak, avail, ...mods });

export const DRIVERS: Record<string, DriverDef> = Object.fromEntries([
  D('vettel', 'Sebastian Vettel', 'VET', '🇩🇪', 1987, 94, [[2007, 2022]], { q: 2, c: 1 }),
  D('webber', 'Mark Webber', 'WEB', '🇦🇺', 1976, 87, [[2002, 2013]], { r: -1 }),
  D('hamilton', 'Lewis Hamilton', 'HAM', '🇬🇧', 1985, 96, [[2007, 2030]], { q: 2, w: 4, r: 2 }),
  D('button', 'Jenson Button', 'BUT', '🇬🇧', 1980, 89, [[2000, 2016]], { w: 5, t: 4, q: -2 }),
  D('alonso', 'Fernando Alonso', 'ALO', '🇪🇸', 1981, 96, [[2001, 2018], [2021, 2030]], { r: 4, c: 2 }),
  D('massa', 'Felipe Massa', 'MAS', '🇧🇷', 1981, 86, [[2002, 2017]], { w: -3 }),
  D('mschumacher', 'Michael Schumacher', 'MSC', '🇩🇪', 1969, 92, [[2010, 2012]], { w: 4, r: 1 }),
  D('rosberg', 'Nico Rosberg', 'ROS', '🇩🇪', 1985, 91, [[2006, 2016]], { q: 2 }),
  D('kubica', 'Robert Kubica', 'KUB', '🇵🇱', 1984, 90, [[2006, 2010], [2019, 2019]], { yearAdj: { 2019: -10, 2018: -10, 2020: -10 } }),
  D('petrov', 'Vitaly Petrov', 'PET', '🇷🇺', 1984, 79, [[2010, 2012]], { pay: 15, c: -2 }),
  D('barrichello', 'Rubens Barrichello', 'BAR', '🇧🇷', 1972, 86, [[1993, 2011]], { c: 2, w: 2 }),
  D('hulkenberg', 'Nico Hülkenberg', 'HUL', '🇩🇪', 1987, 87, [[2010, 2020]], { q: 2, w: 2 }),
  D('sutil', 'Adrian Sutil', 'SUT', '🇩🇪', 1983, 82, [[2007, 2011], [2013, 2014]], { w: 2 }),
  D('liuzzi', 'Vitantonio Liuzzi', 'LIU', '🇮🇹', 1981, 78, [[2005, 2011]], { c: -2 }),
  D('buemi', 'Sébastien Buemi', 'BUE', '🇨🇭', 1988, 81, [[2009, 2011]]),
  D('alguersuari', 'Jaime Alguersuari', 'ALG', '🇪🇸', 1990, 80, [[2009, 2011]], { t: 2 }),
  D('trulli', 'Jarno Trulli', 'TRU', '🇮🇹', 1974, 84, [[1997, 2011]], { q: 3, r: -3 }),
  D('kovalainen', 'Heikki Kovalainen', 'KOV', '🇫🇮', 1981, 83, [[2007, 2013]]),
  D('bsenna', 'Bruno Senna', 'SEN', '🇧🇷', 1983, 77, [[2010, 2012]], { pay: 8 }),
  D('chandhok', 'Karun Chandhok', 'CHA', '🇮🇳', 1984, 72, [[2010, 2011]], { pay: 5 }),
  D('klien', 'Christian Klien', 'KLI', '🇦🇹', 1983, 74, [[2004, 2010]]),
  D('yamamoto', 'Sakon Yamamoto', 'YAM', '🇯🇵', 1982, 68, [[2007, 2010]], { pay: 5 }),
  D('kobayashi', 'Kamui Kobayashi', 'KOB', '🇯🇵', 1986, 83, [[2009, 2012], [2014, 2014]], { r: 5, c: -2 }),
  D('delarosa', 'Pedro de la Rosa', 'DLR', '🇪🇸', 1971, 79, [[2010, 2012]], { c: 2 }),
  D('heidfeld', 'Nick Heidfeld', 'HEI', '🇩🇪', 1977, 84, [[2000, 2011]], { c: 3 }),
  D('glock', 'Timo Glock', 'GLO', '🇩🇪', 1982, 82, [[2008, 2012]]),
  D('digrassi', 'Lucas di Grassi', 'DIG', '🇧🇷', 1984, 76, [[2010, 2010]]),
  D('diresta', 'Paul di Resta', 'DIR', '🇬🇧', 1986, 82, [[2011, 2013]], { t: 2 }),
  D('perez', 'Sergio Pérez', 'PER', '🇲🇽', 1990, 88, [[2011, 2030]], { t: 6, r: 2, q: -2, pay: 10 }),
  D('maldonado', 'Pastor Maldonado', 'MAL', '🇻🇪', 1985, 80, [[2011, 2015]], { q: 3, c: -8, pay: 40 }),
  D('karthikeyan', 'Narain Karthikeyan', 'KAR', '🇮🇳', 1977, 70, [[2011, 2012]], { pay: 5 }),
  D('ricciardo', 'Daniel Ricciardo', 'RIC', '🇦🇺', 1989, 91, [[2011, 2030]], { r: 6, q: 1 }),
  D('dambrosio', "Jérôme d'Ambrosio", 'DAM', '🇧🇪', 1985, 74, [[2011, 2012]], { pay: 5 }),
  D('raikkonen', 'Kimi Räikkönen', 'RAI', '🇫🇮', 1979, 91, [[2012, 2021]], { c: 3, t: 2, q: -2 }),
  D('grosjean', 'Romain Grosjean', 'GRO', '🇫🇷', 1986, 85, [[2012, 2020]], { q: 2, c: -4 }),
  D('vergne', 'Jean-Éric Vergne', 'VER', '🇫🇷', 1990, 82, [[2012, 2014]]),
  D('pic', 'Charles Pic', 'PIC', '🇫🇷', 1990, 74, [[2012, 2013]], { pay: 8 }),
  D('bottas', 'Valtteri Bottas', 'BOT', '🇫🇮', 1989, 89, [[2013, 2030]], { q: 3, r: -3 }),
  D('gutierrez', 'Esteban Gutiérrez', 'GUT', '🇲🇽', 1991, 76, [[2013, 2014], [2016, 2016]], { pay: 10 }),
  D('chilton', 'Max Chilton', 'CHI', '🇬🇧', 1991, 72, [[2013, 2014]], { c: 4, pay: 10 }),
  D('bianchi', 'Jules Bianchi', 'BIA', '🇫🇷', 1989, 84, [[2013, 2014]]),
  D('vandergarde', 'Giedo van der Garde', 'VDG', '🇳🇱', 1985, 74, [[2013, 2013]], { pay: 10 }),
  D('magnussen', 'Kevin Magnussen', 'MAG', '🇩🇰', 1992, 84, [[2014, 2014], [2016, 2020]], { r: 3 }),
  D('kvyat', 'Daniil Kvyat', 'KVY', '🇷🇺', 1994, 84, [[2014, 2017], [2019, 2020]]),
  D('ericsson', 'Marcus Ericsson', 'ERI', '🇸🇪', 1990, 77, [[2014, 2018]], { pay: 15 }),
  D('verstappen', 'Max Verstappen', 'VER', '🇳🇱', 1997, 96, [[2015, 2030]], { w: 5, r: 4 }),
  D('sainz', 'Carlos Sainz', 'SAI', '🇪🇸', 1994, 89, [[2015, 2030]], { c: 2 }),
  D('nasr', 'Felipe Nasr', 'NAS', '🇧🇷', 1992, 79, [[2015, 2016]], { pay: 15 }),
  D('stevens', 'Will Stevens', 'STE', '🇬🇧', 1991, 72, [[2015, 2015]], { pay: 4 }),
  D('merhi', 'Roberto Merhi', 'MER', '🇪🇸', 1991, 72, [[2015, 2015]], { pay: 3 }),
  D('arossi', 'Alexander Rossi', 'RSS', '🇺🇸', 1991, 74, [[2015, 2015]], { pay: 3 }),
  D('wehrlein', 'Pascal Wehrlein', 'WEH', '🇩🇪', 1994, 81, [[2016, 2017]]),
  D('haryanto', 'Rio Haryanto', 'HAR', '🇮🇩', 1993, 70, [[2016, 2016]], { pay: 10 }),
  D('palmer', 'Jolyon Palmer', 'PAL', '🇬🇧', 1991, 76, [[2016, 2017]], { pay: 5 }),
  D('ocon', 'Esteban Ocon', 'OCO', '🇫🇷', 1996, 86, [[2016, 2018], [2020, 2030]]),
  D('vandoorne', 'Stoffel Vandoorne', 'VAN', '🇧🇪', 1992, 83, [[2017, 2018]]),
  D('stroll', 'Lance Stroll', 'STR', '🇨🇦', 1998, 82, [[2017, 2030]], { w: 3, pay: 30 }),
  D('gasly', 'Pierre Gasly', 'GAS', '🇫🇷', 1996, 86, [[2017, 2030]]),
  D('hartley', 'Brendon Hartley', 'HAR', '🇳🇿', 1989, 77, [[2017, 2018]]),
  D('leclerc', 'Charles Leclerc', 'LEC', '🇲🇨', 1997, 92, [[2018, 2030]], { q: 4 }),
  D('sirotkin', 'Sergey Sirotkin', 'SIR', '🇷🇺', 1995, 77, [[2018, 2018]], { pay: 15 }),
  D('norris', 'Lando Norris', 'NOR', '🇬🇧', 1999, 90, [[2019, 2030]], { q: 2 }),
  D('russell', 'George Russell', 'RUS', '🇬🇧', 1998, 91, [[2019, 2030]], { q: 3 }),
  D('albon', 'Alexander Albon', 'ALB', '🇹🇭', 1996, 84, [[2019, 2020]]),
  D('giovinazzi', 'Antonio Giovinazzi', 'GIO', '🇮🇹', 1993, 81, [[2019, 2021]]),
  D('latifi', 'Nicholas Latifi', 'LAT', '🇨🇦', 1995, 76, [[2020, 2021]], { pay: 15 }),
  D('tsunoda', 'Yuki Tsunoda', 'TSU', '🇯🇵', 2000, 84, [[2021, 2030]], { c: -3 }),
  D('mickschumacher', 'Mick Schumacher', 'MSC', '🇩🇪', 1999, 80, [[2021, 2030]], { pay: 5 }),
  D('mazepin', 'Nikita Mazepin', 'MAZ', '🇷🇺', 1999, 72, [[2021, 2021]], { c: -4, pay: 25 }),
  D('aitken', 'Jack Aitken', 'AIT', '🇬🇧', 1995, 74, [[2020, 2020]]),
  D('pfittipaldi', 'Pietro Fittipaldi', 'FIT', '🇧🇷', 1996, 73, [[2020, 2020]]),
].map((d) => [d.id, d]));

/** Troca os pilotos criados em DRIVERS pelos da carreira atual (a base histórica não muda). */
export function registerCustomDrivers(list: DriverDef[] = []) {
  // remove os criados de outra carreira (Team Management ou Driver Career) antes de registrar os desta
  for (const id of Object.keys(DRIVERS)) if (DRIVERS[id].custom || DRIVERS[id].dc) delete DRIVERS[id];
  for (const d of list) DRIVERS[d.id] = d;
}

export const getDriverDef = (id: string) => DRIVERS[id];
