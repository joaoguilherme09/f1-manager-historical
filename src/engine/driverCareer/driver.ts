// Piloto criado pelo jogador: validação, DriverDef usado pela simulação e registro na base de pilotos.
import { DRIVERS, registerCustomDrivers } from '../../data/drivers';
import type { DriverDef } from '../types';
import { CREATION, overallOf, ratingsFromAttrs, validateAttrs } from './attributes';
import { validateLook } from './look';
import type { DCAttrs, DCLook, DCPlayer, DriverCareer } from './types';

/** Id do piloto do jogador (o mesmo nos dois campeonatos: base e F1). */
export const PLAYER_ID = 'dcpilot';

export interface DCDriverInput {
  first: string;
  last: string;
  nat: string;
  age: number;
  number: number;
  look: DCLook;
  attrs: DCAttrs;
}

export const NATIONS: { flag: string; name: string }[] = [
  { flag: '🇧🇷', name: 'Brasil' }, { flag: '🇵🇹', name: 'Portugal' }, { flag: '🇦🇷', name: 'Argentina' }, { flag: '🇲🇽', name: 'México' },
  { flag: '🇺🇸', name: 'Estados Unidos' }, { flag: '🇨🇦', name: 'Canadá' }, { flag: '🇬🇧', name: 'Reino Unido' }, { flag: '🇮🇪', name: 'Irlanda' },
  { flag: '🇫🇷', name: 'França' }, { flag: '🇩🇪', name: 'Alemanha' }, { flag: '🇮🇹', name: 'Itália' }, { flag: '🇪🇸', name: 'Espanha' },
  { flag: '🇳🇱', name: 'Países Baixos' }, { flag: '🇧🇪', name: 'Bélgica' }, { flag: '🇨🇭', name: 'Suíça' }, { flag: '🇦🇹', name: 'Áustria' },
  { flag: '🇩🇰', name: 'Dinamarca' }, { flag: '🇸🇪', name: 'Suécia' }, { flag: '🇫🇮', name: 'Finlândia' }, { flag: '🇳🇴', name: 'Noruega' },
  { flag: '🇵🇱', name: 'Polônia' }, { flag: '🇷🇺', name: 'Rússia' }, { flag: '🇯🇵', name: 'Japão' }, { flag: '🇨🇳', name: 'China' },
  { flag: '🇮🇳', name: 'Índia' }, { flag: '🇦🇺', name: 'Austrália' }, { flag: '🇳🇿', name: 'Nova Zelândia' }, { flag: '🇹🇭', name: 'Tailândia' },
  { flag: '🇨🇴', name: 'Colômbia' }, { flag: '🇻🇪', name: 'Venezuela' }, { flag: '🇺🇾', name: 'Uruguai' }, { flag: '🇿🇦', name: 'África do Sul' },
];

export function validateDriverInput(i: DCDriverInput): string | null {
  if (!i.first.trim()) return 'Informe o nome do piloto.';
  if (!i.last.trim()) return 'Informe o sobrenome do piloto.';
  if (`${i.first} ${i.last}`.trim().length > 32) return 'Nome muito longo (máximo de 32 letras).';
  if (!i.nat) return 'Escolha a nacionalidade.';
  if (!Number.isInteger(i.age) || i.age < CREATION.minAge || i.age > CREATION.maxAge) return `A idade deve ficar entre ${CREATION.minAge} e ${CREATION.maxAge} anos.`;
  if (!Number.isInteger(i.number) || i.number < CREATION.minNumber || i.number > CREATION.maxNumber) return `O número do carro deve ficar entre ${CREATION.minNumber} e ${CREATION.maxNumber}.`;
  return validateLook(i.look) ?? validateAttrs(i.attrs, i.age);
}

export function makePlayer(i: DCDriverInput, year: number): DCPlayer {
  const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
  return {
    id: PLAYER_ID, first: clean(i.first), last: clean(i.last), nat: i.nat, born: year - i.age, startAge: i.age, number: i.number,
    look: { ...i.look }, attrs: { ...i.attrs }, seasonStart: { ...i.attrs },
  };
}

export const fullName = (p: DCPlayer) => `${p.first} ${p.last}`;
export const playerAge = (dc: DriverCareer) => dc.year - dc.player.born;

/** Sigla de três letras a partir do sobrenome (como nas transmissões). */
export function driverCode(last: string) {
  const letters = last.normalize('NFD').replace(/[^a-zA-Z]/g, '').toUpperCase();
  return (letters || 'PIL').slice(0, 3).padEnd(3, 'X');
}

/** DriverDef do piloto do jogador: as avaliações vêm direto dos atributos atuais. */
export function playerDef(dc: DriverCareer): DriverDef {
  const p = dc.player;
  return {
    id: PLAYER_ID, name: fullName(p), code: driverCode(p.last), nat: p.nat, born: p.born, peak: overallOf(p.attrs),
    avail: [[dc.startYear, 2030]], dc: { ratings: ratingsFromAttrs(p.attrs) },
  };
}

/** Atualiza o piloto do jogador na base (depois de qualquer evolução de atributos). */
export function syncPlayer(dc: DriverCareer) {
  DRIVERS[PLAYER_ID] = playerDef(dc);
}

/**
 * Registra os pilotos desta carreira na base global: limpa os de outra carreira (Team Management
 * ou outro Driver Career), registra os gerados da categoria de base e o piloto do jogador.
 */
export function registerDriverCareer(dc: DriverCareer) {
  registerCustomDrivers(dc.world.customDrivers);
  for (const d of [...(dc.series?.customDrivers ?? []), ...(dc.nextSeries?.customDrivers ?? [])]) DRIVERS[d.id] = d;
  syncPlayer(dc);
}
