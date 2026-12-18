// Rumores e fofocas: cada rumor nasce de um fato da simulação (negociação em andamento, contrato
// terminando, piloto insatisfeito, candidatura de equipe...) e se resolve pelos fatos seguintes:
// confirmado, desmentido, abandonado ou adiado. Nunca é publicado como fato confirmado.
import { DRIVERS } from '../../data/drivers';
import { PORTALS, RUMOR_LEVEL_LABEL } from '../../data/portals';
import { SUPPLIER_NAME, getRegs } from '../../data/regulations';
import { LAST_YEAR } from '../../data/seasons';
import { contractFor, engineContracts } from '../engines';
import { contractTeam, driverAge, isEligible, ratingsOf } from '../people';
import type { Rng } from '../rng';
import type { Career, PortalId, Rumor, RumorLevel, RumorStatus, RumorTopic } from '../types';
import { activeRivalries } from './rivalries';
import { RUMOR_LIMIT, dn, paddock, publish, surname, tshort } from './state';

export function rumorByKey(career: Career, key: string): Rumor | null {
  return paddock(career).rumors.find((r) => r.key === key) ?? null;
}

const TOPIC_PORTAL: Record<RumorTopic, PortalId[]> = {
  transferencia: ['fofo', 'fofoqueiro'], renovacao: ['fofo'], demissao: ['treta', 'fofoqueiro'], fabricante: ['fofo', 'treta'],
  'nova-equipe': ['fofo', 'fofoqueiro'], motor: ['fofo', 'susto'], insatisfacao: ['fofoqueiro', 'sai'], financas: ['treta', 'bob'],
  disputa: ['fofoqueiro', 'treta'], aposentadoria: ['fofo', 'ge'], regulamento: ['treta', 'bob'], tecnologia: ['treta', 'susto'], investidores: ['fofo', 'treta'],
};

const LEVEL_WORD: Record<RumorLevel, string> = {
  1: 'Especula-se no paddock que', 2: 'Segundo conversas de bastidores,', 3: 'De acordo com uma fonte próxima,', 4: 'Há uma negociação em andamento:',
  5: 'A informação é tratada como praticamente certa:', 6: 'Anúncio oficial:',
};

interface NewRumor { topic: RumorTopic; level: RumorLevel; key: string; text: string; headline: string; drivers: string[]; teams: string[]; deadline: number; secret?: boolean }

/** Cria o rumor (um por fato) e publica a matéria, salvo quando é confidencial do jogador. */
export function startRumor(career: Career, n: NewRumor, rng: Rng): Rumor | null {
  if (rumorByKey(career, n.key)) return null;
  const p = paddock(career);
  const portal = rng.pick(TOPIC_PORTAL[n.topic]);
  const r: Rumor = {
    id: `r${career.year}-${p.seq + 1}-${Math.floor(rng.next() * 1e5)}`, topic: n.topic, level: n.level, status: n.secret ? 'segredo' : 'ativo', text: n.text,
    drivers: n.drivers, teams: n.teams, portal, year: career.year, round: Math.max(0, career.round - 1), key: n.key, deadline: n.deadline,
  };
  p.rumors.unshift(r);
  if (p.rumors.length > RUMOR_LIMIT) {
    // descarta primeiro os resolvidos mais antigos
    const idx = p.rumors.map((x, i) => [x, i] as const).reverse().find(([x]) => x.status !== 'ativo' && x.status !== 'segredo')?.[1];
    if (idx !== undefined) p.rumors.splice(idx, 1); else p.rumors.length = RUMOR_LIMIT;
  }
  if (!n.secret) publishRumor(career, r, n.headline);
  return r;
}

function publishRumor(career: Career, r: Rumor, headline: string) {
  publish(career, {
    portal: r.portal, kind: 'rumor', category: r.topic === 'transferencia' || r.topic === 'renovacao' ? 'mercado' : r.topic === 'motor' ? 'motores'
      : r.topic === 'nova-equipe' || r.topic === 'fabricante' || r.topic === 'investidores' ? 'equipes' : r.topic === 'financas' ? 'financas'
      : r.topic === 'aposentadoria' ? 'aposentadorias' : r.topic === 'regulamento' ? 'regulamento' : r.topic === 'tecnologia' ? 'tecnica' : 'bastidores',
    headline, sub: `Rumor · ${RUMOR_LEVEL_LABEL[r.level]}`, body: `${LEVEL_WORD[r.level]} ${r.text} A informação não foi confirmada oficialmente.`,
    drivers: r.drivers, teams: r.teams, importance: r.level >= 4 ? 3 : 2, event: `rumor-${r.id}`, rumor: r.id,
  });
}

/** Resolve o rumor e publica o desfecho no portal que o lançou. */
export function resolveRumor(career: Career, r: Rumor, status: Exclude<RumorStatus, 'ativo' | 'segredo'>, outcome: string) {
  if (r.status !== 'ativo' && r.status !== 'segredo') return;
  const wasSecret = r.status === 'segredo';
  r.status = status;
  r.level = status === 'confirmado' ? 6 : r.level;
  r.outcome = outcome;
  r.resolvedYear = career.year;
  r.resolvedRound = Math.max(0, career.round - 1);
  if (wasSecret) return; // o paddock nunca soube
  const name = PORTALS[r.portal].name;
  const hl: Record<typeof status, string> = {
    confirmado: `Confirmado: ${outcome}`, desmentido: `Não se confirma: ${outcome}`, abandonado: `Assunto encerrado: ${outcome}`, adiado: `Fica para depois: ${outcome}`,
  };
  publish(career, {
    portal: r.portal, kind: status === 'confirmado' ? 'noticia' : 'noticia', category: 'bastidores', headline: hl[status],
    sub: status === 'confirmado' ? `O ${name} havia antecipado a informação.` : `O ${name} havia publicado o rumor em ${r.year}.`,
    body: `Rumor publicado: “${r.text}” Desfecho: ${outcome}.`, drivers: r.drivers, teams: r.teams, importance: status === 'confirmado' && r.level >= 4 ? 3 : 2,
    event: `rumor-fim-${r.id}`, rumor: r.id,
  });
}

function raise(career: Career, r: Rumor, to: RumorLevel) {
  if (to > r.level && to <= 5) r.level = to;
}
