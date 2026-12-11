import type { Compound, EngineSupplier, Regulations } from '../engine/types';
import { COMPOUND_NAMES, TYRE_RANGE, TYRE_STYLE } from './tyres';

const P10 = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const N2 = { SS: 'Supermacio', S: 'Opção (macio)', M: 'Médio', H: 'Prime (duro)', I: 'Intermediário', W: 'Chuva' } as Record<Compound, string>;
const N3 = { SS: 'Supermacio', S: 'Macio', M: 'Médio', H: 'Duro', I: 'Intermediário', W: 'Chuva' } as Record<Compound, string>;
// 2011: gama completa da Pirelli (quatro secos + intermediário + chuva extrema)
const N4 = { SS: 'Supermacio', S: 'Macio', M: 'Médio', H: 'Duro', I: 'Intermediário', W: 'Chuva extrema' } as Record<Compound, string>;
// Marcações Pirelli 2011: supermacio vermelho, macio amarelo, médio branco, duro prata
const C2011: Partial<Record<Compound, string>> = { SS: '#ff3b30', S: '#ffd60a', M: '#f2f2f2', H: '#9ea3ad' };

const base = (year: number, o: Partial<Regulations>): Regulations => ({
  year,
  engineType: 'V8', engineLabel: 'V8 2.4L aspirado',
  drs: true, kers: true, ers: false, halo: false, wideCars: false, vsc: false,
  fastestLapPoint: false, budgetCap: null, tyreSupplier: 'Pirelli',
  dryCompounds: ['S', 'H'], compoundNames: N2,
  degMult: 1, overtakeMult: 1, dirtyAir: 1, lapFactor: 1, fuelKg: 160,
  engineAllocation: 8, engineDevMult: 0.25, points: P10, doubleLastRace: false, carryOver: 0.5,
  notes: [], ...o,
});

export const REGS: Record<number, Regulations> = {
  2010: base(2010, { drs: false, kers: false, tyreSupplier: 'Bridgestone', degMult: 0.6, overtakeMult: 0.75, lapFactor: 1.0,
    notes: ['Motores V8 2.4L congelados', 'Fim do reabastecimento — largada com tanque cheio', 'Pneus Bridgestone duráveis', 'Sem DRS e sem KERS', 'Duto-F (F-duct) e difusor duplo'] }),
  2011: base(2011, { dryCompounds: ['SS', 'S', 'M', 'H'], compoundNames: N4, compoundColors: C2011, degMult: 1.4, overtakeMult: 1.15, lapFactor: 1.0,
    notes: ['Introdução da asa traseira móvel (DRS)', 'Retorno do KERS', 'Chegada da Pirelli: pneus de alta degradação', 'Difusor duplo banido; escapamento soprado em alta'] }),
  2012: base(2012, { degMult: 1.3, overtakeMult: 1.15, lapFactor: 0.995, carryOver: 0.55,
    notes: ['Escapamento soprado limitado', 'Bicos em "degrau" na maioria dos carros', 'Pneus Pirelli mais sensíveis à temperatura'] }),
  2013: base(2013, { degMult: 1.35, overtakeMult: 1.15, lapFactor: 0.993, carryOver: 0.55,
    notes: ['Última temporada da era V8', 'Pneus Pirelli de construção alterada no meio do ano', 'Uso do DRS limitado às zonas também nos treinos'] }),
  2014: base(2014, { engineType: 'V6H', engineLabel: 'V6 1.6L turbo híbrido', kers: false, ers: true, degMult: 0.9, overtakeMult: 1.1,
    lapFactor: 1.012, fuelKg: 100, engineAllocation: 5, engineDevMult: 0.7, doubleLastRace: true, carryOver: 0.2,
    notes: ['Início da era híbrida V6 turbo + ERS', 'Limite de 100 kg de combustível por corrida', 'Bicos baixos obrigatórios', 'Pontuação dobrada na última etapa', 'Penalidades de grid por excesso de unidades de potência'] }),
  2015: base(2015, { engineType: 'V6H', engineLabel: 'V6 1.6L turbo híbrido', kers: false, ers: true, vsc: true, degMult: 0.9, overtakeMult: 1.1,
    lapFactor: 1.0, fuelKg: 100, engineAllocation: 4, engineDevMult: 0.7,
    notes: ['Introdução do Virtual Safety Car', 'Sistema de "tokens" para desenvolvimento de motores', 'Quatro unidades de potência por piloto'] }),
  2016: base(2016, { engineType: 'V6H', engineLabel: 'V6 1.6L turbo híbrido', kers: false, ers: true, vsc: true, degMult: 0.95, overtakeMult: 1.1,
    dryCompounds: ['S', 'M', 'H'], compoundNames: N3, lapFactor: 0.99, fuelKg: 100, engineAllocation: 5, engineDevMult: 0.7,
    notes: ['Três compostos secos por fim de semana (ultramacio estreia)', 'Classificação "eliminatória" abandonada após 2 etapas', 'Novo escapamento e wastegates separadas'] }),
  2017: base(2017, { engineType: 'V6H', engineLabel: 'V6 1.6L turbo híbrido', kers: false, ers: true, vsc: true, wideCars: true, degMult: 0.6,
    overtakeMult: 0.85, dirtyAir: 1.35, dryCompounds: ['S', 'M', 'H'], compoundNames: N3, lapFactor: 0.965, fuelKg: 105,
    engineAllocation: 4, engineDevMult: 1, carryOver: 0.25,
    notes: ['Carros mais largos (2,0 m) e pneus 25% mais largos', 'Grande aumento de downforce — voltas até 3 s mais rápidas', 'Barbatanas de tubarão e T-wings', 'Ultrapassagens mais difíceis por ar sujo'] }),
  2018: base(2018, { engineType: 'V6H', engineLabel: 'V6 1.6L turbo híbrido', kers: false, ers: true, vsc: true, wideCars: true, halo: true,
    degMult: 0.75, overtakeMult: 0.9, dirtyAir: 1.35, dryCompounds: ['S', 'M', 'H'], compoundNames: N3, lapFactor: 0.955, fuelKg: 105,
    engineAllocation: 3, engineDevMult: 1,
    notes: ['Introdução do Halo', 'Barbatanas de tubarão e T-wings banidas', 'Três unidades de potência por piloto', 'Hipermacio e superduro na gama Pirelli'] }),
  2019: base(2019, { engineType: 'V6H', engineLabel: 'V6 1.6L turbo híbrido', kers: false, ers: true, vsc: true, wideCars: true, halo: true,
    fastestLapPoint: true, degMult: 0.8, overtakeMult: 1.0, dirtyAir: 1.25, dryCompounds: ['S', 'M', 'H'], compoundNames: N3,
    lapFactor: 0.95, fuelKg: 110, engineAllocation: 3, engineDevMult: 1, carryOver: 0.4,
    notes: ['Asas dianteiras mais simples e largas', 'Asa traseira mais alta e larga (DRS mais forte)', 'Ponto extra pela volta mais rápida', 'Compostos C1–C5 rotulados Macio/Médio/Duro'] }),
  2020: base(2020, { engineType: 'V6H', engineLabel: 'V6 1.6L turbo híbrido', kers: false, ers: true, vsc: true, wideCars: true, halo: true,
    fastestLapPoint: true, degMult: 0.75, overtakeMult: 1.0, dirtyAir: 1.25, dryCompounds: ['S', 'M', 'H'], compoundNames: N3,
    lapFactor: 0.945, fuelKg: 110, engineAllocation: 3, engineDevMult: 1, carryOver: 0.6,
    notes: ['Continuidade do regulamento', 'Calendário reorganizado com 17 etapas', 'Chassis congelados para 2021 (tokens)'] }),
  2021: base(2021, { engineType: 'V6H', engineLabel: 'V6 1.6L turbo híbrido', kers: false, ers: true, vsc: true, wideCars: true, halo: true,
    fastestLapPoint: true, budgetCap: 145, degMult: 0.85, overtakeMult: 1.0, dirtyAir: 1.25, dryCompounds: ['S', 'M', 'H'], compoundNames: N3,
    lapFactor: 0.95, fuelKg: 110, engineAllocation: 3, engineDevMult: 1, carryOver: 0.4,
    notes: ['Teto orçamentário de US$ 145 milhões', 'Corte no assoalho e difusor para reduzir downforce', 'Restrição de testes aerodinâmicos por posição (ATR)', 'Sprint em Silverstone, Monza e Interlagos'] }),
};

export const getRegs = (year: number) => REGS[year];

// Potência / confiabilidade dos fornecedores por ano (escala do jogo)
export const ENGINES: Record<number, Partial<Record<EngineSupplier, [number, number]>>> = {
  2010: { mercedes: [92, 90], ferrari: [90, 88], renault: [87, 90], cosworth: [85, 86] },
  2011: { mercedes: [92, 90], ferrari: [90, 89], renault: [88, 89], cosworth: [84, 86] },
  2012: { mercedes: [92, 90], ferrari: [91, 90], renault: [89, 88], cosworth: [84, 86] },
  2013: { mercedes: [92, 90], ferrari: [91, 90], renault: [89, 88], cosworth: [84, 86] },
  2014: { mercedes: [97, 86], ferrari: [84, 82], renault: [82, 72] },
  2015: { mercedes: [97, 88], ferrari: [90, 84], renault: [83, 74], honda: [70, 60] },
  2016: { mercedes: [97, 88], ferrari: [92, 85], renault: [88, 80], honda: [82, 74] },
  2017: { mercedes: [97, 90], ferrari: [95, 86], renault: [89, 76], honda: [80, 60] },
  2018: { mercedes: [97, 90], ferrari: [97, 87], renault: [90, 80], honda: [88, 78] },
  2019: { mercedes: [97, 91], ferrari: [98, 86], renault: [92, 82], honda: [93, 86] },
  2020: { mercedes: [98, 92], ferrari: [88, 88], renault: [93, 86], honda: [94, 88] },
  2021: { mercedes: [97, 88], ferrari: [93, 88], renault: [91, 86], honda: [97, 88] },
};

export const SUPPLIER_NAME: Record<EngineSupplier, string> = {
  mercedes: 'Mercedes', ferrari: 'Ferrari', renault: 'Renault', cosworth: 'Cosworth', honda: 'Honda',
};

export function eraName(year: number) {
  if (year <= 2013) return 'Era V8';
  if (year <= 2016) return 'Era Híbrida (1ª fase)';
  return 'Era Híbrida (carros largos)';
}
