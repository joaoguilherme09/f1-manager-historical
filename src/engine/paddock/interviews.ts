// Entrevistas e coletivas: perguntas montadas a partir da situação real da equipe e respostas com
// consequências graduais (moral, reputação, pressão, patrocinadores, rivais, fabricantes).
// O jogador fala como chefe da equipe ou, quando tem um piloto criado no grid, como esse piloto.
import { DRIVERS } from '../../data/drivers';
import { PORTALS } from '../../data/portals';
import { SUPPLIER_NAME } from '../../data/regulations';
import { standings } from '../career';
import { personality } from '../contracts';
import { teamDrivers } from '../people';
import type { Rng } from '../rng';
import type { AnswerTone, Career, InterviewRecord, PortalId, PressConference, PressMoment, PressOption, PressQuestion, PressRole } from '../types';
import { adjustMeter, adjustRelation, adjustRep, moraleDelta } from './reputation';
import { activeRivalries, bumpRivalry, findRivalry } from './rivalries';
import { INTERVIEW_LIMIT, dn, journalist, paddock, prng, publish, saveRng, surname, tn, tshort } from './state';

export const MOMENT_LABEL: Record<PressMoment, string> = {
  'pre-corrida': 'Coletiva pré-corrida', 'pos-corrida': 'Entrevista pós-corrida', vitoria: 'Coletiva da vitória', podio: 'Entrevista do pódio',
  'resultado-ruim': 'Entrevista após resultado ruim', crise: 'Coletiva em meio à crise', contratacao: 'Coletiva de contratação',
  negociacao: 'Perguntas sobre negociações', 'fim-temporada': 'Coletiva de encerramento da temporada', pretemporada: 'Coletiva de pré-temporada',
};

export const TONE_LABEL: Record<AnswerTone, string> = {
  confianca: 'Confiança', autocritica: 'Autocrítica', 'critica-piloto': 'Crítica ao piloto', evasiva: 'Evasiva', circunstancias: 'Circunstâncias',
  'defender-piloto': 'Defender o piloto', 'provocar-rival': 'Provocar rival', 'elogiar-rival': 'Elogiar rival', prometer: 'Promessa',
  humildade: 'Humildade', ambicao: 'Ambição', insatisfacao: 'Insatisfação', 'elogiar-equipe': 'Elogiar a equipe', lealdade: 'Lealdade',
};

// ---------- Contexto ----------
interface Ctx {
  career: Career;
  team: string;
  pos: number;
  objective: number;
  doingWell: boolean;
  last?: { best: number | null; points: number; dnfs: number; gp: string; win: boolean; podium: boolean };
  drivers: string[];
  weak?: string;
  strong?: string;
  rival?: string;
  rivalDriver?: string;
  mate?: string;
}
