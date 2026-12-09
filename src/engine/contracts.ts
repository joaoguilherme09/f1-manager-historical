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

/** Valor determinístico entre 0 e 1 a partir de um texto. */
export function hash01(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

/** Personalidade fixa de cada piloto: ambição, ego e lealdade (0 a 1). */
export function personality(id: string) {
  return { ambition: hash01(`${id}|ambicao`), ego: hash01(`${id}|ego`), loyalty: hash01(`${id}|lealdade`) };
}

/** Nível competitivo da equipe pela qualidade do carro (rank 0 = melhor carro). */
export function teamTier(career: Career, teamId: string, order = expectedOrder(career)) {
  const n = order.length;
  const rank = Math.max(0, order.indexOf(teamId));
  const tier: 'top' | 'mid' | 'small' = rank < 3 ? 'top' : rank < Math.ceil(n * 0.6) ? 'mid' : 'small';
  return { rank, n, tier, f: 1 - rank / Math.max(1, n - 1) };
}

const KIND_WEIGHT: Record<GoalKind, number> = { top10: 1, points: 1, beatMate: 0.8, champPos: 1.2, podiums: 1.3, wins: 1.6 };
