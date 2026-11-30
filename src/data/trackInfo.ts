// Informações enciclopédicas dos circuitos (não influenciam a simulação).
export interface TrackInfo {
  city: string;
  since: number; // ano do primeiro GP de F1 no local
  corners?: number;
  spot: string; // trecho mais famoso
  fact: string;
}

const I = (city: string, since: number, corners: number | undefined, spot: string, fact: string): TrackInfo => ({ city, since, corners, spot, fact });

export const TRACK_INFO: Record<string, TrackInfo> = {
  bahrain: I('Sakhir', 2004, 15, 'Curva 1', 'Primeiro circuito do Oriente Médio a receber a Fórmula 1. A areia do deserto pode invadir o asfalto e mudar a aderência.'),
  bahrain_end: I('Sakhir', 2004, undefined, 'Trecho Endurance', 'Versão alongada usada pela F1 apenas em 2010, com um trecho extra lento e travado.'),
  sakhir_outer: I('Sakhir', 2004, 11, 'Curva 4', 'Anel externo curtíssimo, usado em 2020: uma volta rápida leva menos de um minuto.'),
  albert_park: I('Melbourne', 1996, 16, 'Curvas 11 e 12', 'A pista contorna o lago de um parque público e usa ruas abertas ao trânsito no resto do ano.'),
  sepang: I('Sepang', 1999, 15, 'Curva 15', 'Calor, umidade e temporais tropicais. Duas retas enormes são ligadas por um grampo.'),
  shanghai: I('Xangai', 2004, 16, 'Curva 1 em caracol', 'O traçado é inspirado no caractere chinês "shang". A primeira curva fecha cada vez mais.'),
  catalunya: I('Montmeló', 1991, 16, 'Curva 3', 'Sede tradicional de testes, por isso as equipes conhecem cada metro do asfalto.'),
  monaco: I('Monte Carlo', 1950, 19, 'Grampo do hotel', 'O circuito mais estreito e lento do calendário. Largar na frente vale quase tudo.'),
  istanbul: I('Istambul', 2005, 14, 'Curva 8', 'A Curva 8, longa e com múltiplas tangências, castiga os pneus e o pescoço dos pilotos.'),
  montreal: I('Montreal', 1978, 14, 'Muro dos Campeões', 'Fica na ilha de Notre-Dame. O muro da última chicane ganhou o apelido em 1999, após as batidas de campeões mundiais.'),
  valencia: I('Valência', 2008, 25, 'Ponte móvel do porto', 'Traçado urbano na zona portuária, com os carros cruzando uma ponte sobre a água.'),
  silverstone: I('Silverstone', 1950, 18, 'Maggotts–Becketts', 'Palco da primeira corrida do Mundial de F1, em 1950, em um antigo aeródromo militar.'),
  hockenheim: I('Hockenheim', 1970, 17, 'Motodrom', 'As longas retas na floresta sumiram na reforma de 2002. O estádio final foi preservado.'),
  nurburgring: I('Nürburg', 1951, 15, 'Arena', 'O traçado moderno foi aberto em 1984, ao lado do lendário Nordschleife.'),
  hungaroring: I('Mogyoród', 1986, 14, 'Curva 4', 'Levou a F1 para trás da Cortina de Ferro. Sinuoso, é comparado a uma pista de kart.'),
  spa: I('Stavelot', 1950, 19, 'Eau Rouge e Raidillon', 'Longo a ponto de chover em um setor e fazer sol em outro.'),
  monza: I('Monza', 1950, 11, 'Parabolica', 'O Templo da Velocidade, construído em 1922. Asas mínimas e muito tempo de aceleração plena.'),
  marina_bay: I('Singapura', 2008, 23, 'Trecho da baía', 'Palco da primeira corrida noturna da F1. O calor e os muros exigem muito dos pilotos.'),
  suzuka: I('Suzuka', 1987, 18, '130R', 'Raro circuito em formato de oito: a pista passa por cima de si mesma.'),
  yeongam: I('Yeongam', 2010, 18, 'Reta longa do setor 1', 'Circuito anti-horário que mistura retas longas e um setor final cercado por muros.'),
  interlagos: I('São Paulo', 1973, 15, 'S do Senna', 'Anti-horário, em terreno ondulado e com clima imprevisível. Já decidiu vários títulos.'),
  yas_marina: I('Abu Dhabi', 2009, 21, 'Saída dos boxes em túnel', 'A corrida começa no fim da tarde e termina à noite, sob refletores.'),
  buddh: I('Greater Noida', 2011, 16, 'Curvas 10 e 11', 'Primeiro circuito de F1 da Índia, com grandes variações de relevo.'),
  cota: I('Austin', 2012, 20, 'Subida da Curva 1', 'A freada da Curva 1 fica no alto de uma ladeira, e os esses do primeiro setor lembram Silverstone e Suzuka.'),
  red_bull_ring: I('Spielberg', 1970, undefined, 'Curva 3', 'Curto e montanhoso, nasceu como Österreichring e foi refeito ao longo das décadas.'),
  sochi: I('Sóchi', 2014, 18, 'Curva 3', 'Construído ao redor do parque olímpico dos Jogos de Inverno de 2014.'),
  hermanos_rodriguez: I('Cidade do México', 1963, 17, 'Foro Sol', 'A mais de 2.200 m de altitude, o ar rarefeito reduz a pressão aerodinâmica e o resfriamento.'),
  baku: I('Baku', 2016, 20, 'Subida do castelo', 'Um trecho estreitíssimo junto à cidade antiga antecede cerca de 2 km de aceleração plena.'),
  paul_ricard: I('Le Castellet', 1971, 15, 'Signes', 'Conhecido pelas áreas de escape em faixas azuis e vermelhas.'),
  mugello: I('Scarperia', 2020, 15, 'Arrabbiata', 'Circuito da Ferrari, famoso na MotoGP, cheio de curvas rápidas nas colinas da Toscana.'),
  portimao: I('Portimão', 2020, 15, 'Última curva', 'Uma montanha-russa: subidas, descidas e curvas cegas.'),
  imola: I('Ímola', 1980, undefined, 'Acque Minerali', 'Estreito, clássico e anti-horário. Sediou por anos o GP de San Marino.'),
  zandvoort: I('Zandvoort', 1952, 14, 'Curva Hugenholtz', 'Fica entre dunas à beira-mar e ganhou curvas fortemente inclinadas em sua reforma.'),
  losail: I('Lusail', 2021, 16, 'Curvas 12 a 14', 'Conhecido pela MotoGP, é veloz, fluido e muito exigente com os pneus.'),
  jeddah: I('Jidá', 2021, 27, 'Curva 13 inclinada', 'Circuito de rua velocíssimo à beira do Mar Vermelho, com muros por toda parte.'),
};
