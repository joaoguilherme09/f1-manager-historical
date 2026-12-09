// ===== Mercado de pilotos da IA =====
// Na segunda metade da temporada as equipes da IA negociam pré-contratos para o ano seguinte:
// substituem pilotos fracos, disputam destaques, apostam em jovens e renovam quem fica.
// Cada equipe tem um perfil (ponta, intermediária, pequena) e só gasta o que pode pagar.
// O número de mudanças fora do roteiro histórico é limitado por temporada.
import { DRIVERS } from '../data/drivers';
import { LAST_YEAR, SEASONS } from '../data/seasons';
import { expectedOrder, news, playerTeam, standings } from './career';
import { driverDemands, evaluateContract, goalLabel, hash01, pitLabel, seatLabel, suggestGoal, teamTier } from './contracts';
import { contractTeam, driverAge, driverAsk, isEligible, ratingsOf, reputation, teamAttractiveness } from './people';
import { Rng, clamp, round1 } from './rng';
import { marketValue } from './transfer';
import type { Career, ContractTerms, MarketEvent, TeamState } from './types';

const MAX_MOVES = 3; // pré-contratos fora do roteiro histórico por temporada
const MAX_BIDS = 2; // propostas por pilotos do jogador por temporada
const MAX_RENEWALS = 4;
const SHARE = { top: 0.22, mid: 0.14, small: 0.09 }; // fatia do orçamento para um salário

interface Ctx { order: string[]; pts: Map<string, number>; leader: number; attr: Map<string, number>; nextTeams: Set<string> }

interface Offer { teamId: string; driverId: string; salary: number; years: number; terms: ContractTerms; fee: number; replaces: string | null }

/** Equipe em que o piloto corre na próxima temporada segundo a história. */
export function historicalNext(career: Career, id: string): string | null {
  return SEASONS[career.year + 1]?.teams.find((t) => t.drivers.includes(id))?.id ?? null;
}

function makeCtx(career: Career): Ctx {
  const st = standings(career);
  const pts = new Map(st.drivers.map((d) => [d.d, d.pts]));
  const attr = new Map(Object.values(career.teams).map((t) => [t.id, teamAttractiveness(career, t)]));
  const nextTeams = new Set((SEASONS[career.year + 1]?.teams ?? []).map((t) => t.id));
  return { order: expectedOrder(career), pts, leader: st.drivers[0]?.pts ?? 0, attr, nextTeams };
}

const tierOf = (career: Career, ctx: Ctx, teamId: string) => teamTier(career, teamId, ctx.order);
