import { useState } from 'react';
import { SUPPLIER_NAME } from '../../data/regulations';
import { LAST_YEAR } from '../../data/seasons';
import {
  DEAL_LABEL, MAX_ENGINE_YEARS, SUPPLIERS, contractEnd, contractFor, contractStatus, engineContracts, engineQuote, nextFreeYear,
  plannedSupplier, rescindEngineContract, rescissionFee, signEngineContract, supplierAvailable, supplierClients, type EngineDealStatus,
} from '../../engine/engines';
import type { Career, EngineContract } from '../../engine/types';
import { useGame } from '../../store/game';
import { useCareer } from '../App';
import { Empty, PageTitle, Panel, Rating, Tabs, TeamDot, fmtM } from '../components/ui';

const DEAL_CLASS: Record<EngineDealStatus, string> = {
  disponivel: 'bg-[#30d158]/15 text-[#30d158]', renovacao: 'bg-accent/15 text-accent-soft', 'sem-vagas': 'bg-[#ffd60a]/15 text-[#ffd60a]',
  indisponivel: 'bg-panel2 text-muted', recusa: 'bg-[#ff453a]/15 text-[#ff453a]', 'fim-da-era': 'bg-panel2 text-muted',
};

const plural = (n: number) => `${n} temporada${n > 1 ? 's' : ''}`;
const period = (k: EngineContract) => (contractEnd(k) > k.startYear ? `${k.startYear}–${contractEnd(k)}` : `${k.startYear}`);

/** Texto da situação do contrato, como no exemplo "Confirmado para 2011". */
export function statusText(c: Career, k: EngineContract) {
  const s = contractStatus(c, k);
  if (s === 'confirmado') return `Confirmado para ${k.startYear}`;
  if (s === 'vigente') return contractEnd(k) > c.year ? `Vigente até ${contractEnd(k)}` : `Vigente (termina em ${c.year})`;
  if (s === 'cancelado') return 'Cancelado (rescisão)';
  return `Encerrado em ${contractEnd(k)}`;
}
