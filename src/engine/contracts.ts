// ===== Contratos: assento, prioridade nos boxes e metas de desempenho =====
// Condições negociadas junto com salário e duração. As exigências de cada piloto dependem
// da reputação, da personalidade (fixa por piloto), da idade e da força do companheiro.
import { DRIVERS } from '../data/drivers';
import { expectedOrder, news, standings } from './career';
import { contractTeam, driverAge, evaluateDriverOffer, ratingsOf, reputation, teamAttractiveness, teamDrivers } from './people';
import { clamp, round1 } from './rng';
import type { Career, ContractGoal, ContractTerms, DriverState, GoalKind, PitTerm } from './types';

export const noTerms = (): ContractTerms => ({ seat: null, pit: 'free', goal: null });

export const GOAL_KINDS: GoalKind[] = ['top10', 'points', 'beatMate', 'champPos', 'podiums', 'wins'];

export const GOAL_SHORT: Record<GoalKind, string> = {
  top10: 'top 10 frequente', points: 'pontos', beatMate: 'bater o companheiro', champPos: 'posição no campeonato', podiums: 'pódios', wins: 'vitórias',
};
