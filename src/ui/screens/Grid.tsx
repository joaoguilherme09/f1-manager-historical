import { useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { ENTRANT_KIND_LABEL } from '../../data/entrants';
import { SUPPLIER_NAME } from '../../data/regulations';
import { LAST_YEAR } from '../../data/seasons';
import { contractFor } from '../../engine/engines';
import { financialHealth, gridFor, gridState, maxTeamsFor, openSlots, projectedTeams, trackCapacity } from '../../engine/grid';
import type { BidStage, Career, EntrantTeam, TeamBid, TeamRecord } from '../../engine/types';
import { useCareer } from '../App';
import { Empty, PageTitle, Panel, Scroll, Stat, Tabs, TeamDot, fmtM } from '../components/ui';

const STAGE: Record<BidStage, { label: string; cls: string }> = {
  interesse: { label: 'Interesse', cls: 'bg-panel2 text-muted' },
  candidatura: { label: 'Candidatura oficial', cls: 'bg-[#0a84ff]/15 text-[#64b5ff]' },
  aprovada: { label: 'Aprovada', cls: 'bg-[#30d158]/15 text-[#30d158]' },
  rejeitada: { label: 'Rejeitada', cls: 'bg-[#ff453a]/15 text-[#ff453a]' },
  adiada: { label: 'Adiada', cls: 'bg-[#ffd60a]/15 text-[#ffd60a]' },
  retirada: { label: 'Retirada', cls: 'bg-panel2 text-muted' },
  estreou: { label: 'Estreou', cls: 'bg-accent/15 text-accent-soft' },
};
const PATH = { compra: 'Compra de equipe', vaga: 'Vaga deixada no grid', expansao: 'Expansão do grid' } as const;

function BidRow({ b, c }: { b: TeamBid; c: Career }) {
  const target = b.targetTeamId ? c.teams[b.targetTeamId]?.name ?? b.targetTeamId : null;
  return (
    <div className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <TeamDot color={b.color} color2={b.color2} />
      <div className="flex-1 min-w-[200px]">
        <div className="font-bold">{b.nat} {b.company} <span className="text-muted font-normal">→ {b.teamName}</span></div>
        <div className="text-xs text-muted">{ENTRANT_KIND_LABEL[b.kind]} · {PATH[b.path]}{target ? ` (${target})` : ''} · orçamento previsto {fmtM(b.funds)}/ano · estreia {b.debutYear}</div>
        <div className="text-xs text-muted">Finanças {b.finance} · Estrutura {b.facilities} · Experiência {b.experience} · Comercial {b.commercial}{b.score !== undefined ? ` · Nota da organização ${b.score}` : ''}</div>
        {b.reason && <div className="text-xs text-accent-soft">{b.reason}</div>}
      </div>
      <span className={`chip ${STAGE[b.stage].cls}`}>{STAGE[b.stage].label}</span>
    </div>
  );
}
