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

function context(career: Career, role: PressRole, subject: string): Ctx {
  const team = role === 'piloto' ? career.drivers[subject]?.teamId ?? career.playerTeamId : career.playerTeamId;
  const st = standings(career);
  const pos = st.constructors.findIndex((c) => c.t === team) + 1 || career.teamOrder.indexOf(team) + 1;
  const objective = career.board.objective;
  const lastRes = career.results[career.results.length - 1];
  const mine = lastRes?.race.filter((r) => r.t === team) ?? [];
  const last = lastRes ? {
    best: mine.filter((r) => r.pos).sort((a, b) => a.pos! - b.pos!)[0]?.pos ?? null, points: mine.reduce((a, r) => a + r.pts, 0),
    dnfs: mine.filter((r) => r.status === 'DNF').length, gp: lastRes.gp, win: mine.some((r) => r.pos === 1), podium: mine.some((r) => r.pos && r.pos <= 3),
  } : undefined;
  const drivers = teamDrivers(career, team);
  const pts = (d: string) => st.drivers.find((x) => x.d === d)?.pts ?? 0;
  const sorted = [...drivers].sort((a, b) => pts(b) - pts(a));
  const idx = st.constructors.findIndex((c) => c.t === team);
  const rival = st.constructors[idx > 0 ? idx - 1 : idx + 1]?.t;
  const riv = activeRivalries(career).find((r) => (r.kind === 'pilotos' || r.kind === 'companheiros') && (r.a === subject || r.b === subject));
  return {
    career, team, pos, objective, doingWell: pos <= objective, last, drivers, strong: sorted[0], weak: sorted[sorted.length - 1],
    rival, rivalDriver: riv ? (riv.a === subject ? riv.b : riv.a) : undefined, mate: role === 'piloto' ? drivers.find((d) => d !== subject) : undefined,
  };
}

// ---------- Banco de perguntas ----------
type QGen = (x: Ctx, rng: Rng, portal: PortalId) => Omit<PressQuestion, 'id' | 'portal' | 'journalist'> | null;

const O = (tone: AnswerTone, text: string): PressOption => ({ tone, text });
