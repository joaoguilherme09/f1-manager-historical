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

export function goalLabel(g: ContractGoal) {
  switch (g.kind) {
    case 'top10': return `Top 10 em ${g.target}% das corridas`;
    case 'points': return `Marcar ${g.target} ponto${g.target > 1 ? 's' : ''}`;
    case 'beatMate': return 'Terminar à frente do companheiro';
    case 'champPos': return `Terminar o campeonato em ${g.target}º ou melhor`;
    case 'podiums': return `${g.target} pódio${g.target > 1 ? 's' : ''}`;
    case 'wins': return `${g.target} vitória${g.target > 1 ? 's' : ''}`;
  }
}

export const seatLabel = (s: 1 | 2 | null) => (s === 1 ? 'Piloto 1' : s === 2 ? 'Piloto 2' : 'Sem definição');
export const pitLabel = (p: PitTerm) => (p === 'p1' ? 'Prioridade do piloto 1' : p === 'p2' ? 'Prioridade do piloto 2' : 'Estratégia independente');
