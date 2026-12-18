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
