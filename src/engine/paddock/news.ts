// Geração de notícias: transforma um acontecimento da simulação em publicações de vários portais.
// Cada portal tem um ângulo próprio (cobertura geral, estratégia, mercado, polêmica, fofoca,
// comunicado). O humor está só na forma de escrever: nomes, posições, números e contratos vêm
// sempre do acontecimento real.
import { PORTALS } from '../../data/portals';
import { SUPPLIER_NAME } from '../../data/regulations';
import { getTrack } from '../../data/tracks';
import { PART_NAME } from '../car';
import type { Rng } from '../rng';
import type { Article, ArticleKind, Career, EngineSupplier, PaddockCategory, PartId, PortalId, Rivalry } from '../types';
import { findRivalry } from './rivalries';
import { dn, publish, surname, tn, tshort } from './state';

// ---------- Acontecimentos ----------
export type PEvent =
  | { k: 'vitoria'; d: string; t: string; gp: string; track: string; grid: number; stops: number; second?: string; third?: string; gap: string; first: boolean; teamFirst: boolean; underdog: boolean; leader: string; leaderPts: number; contractEnd: number; rain: boolean }
  | { k: 'podio-surpresa'; d: string; t: string; gp: string; track: string; pos: number; carRank: number }
  | { k: 'quebra'; d: string; t: string; gp: string; track: string; reason: string; engine: EngineSupplier; wasLeading: boolean }
  | { k: 'rodada'; d: string; t: string; gp: string; track: string }
  | { k: 'incidente'; a: string; b: string; ta: string; tb: string; gp: string; track: string; penalized?: string }
  | { k: 'ordem'; d: string; mate: string; t: string; gp: string; track: string }
  | { k: 'sequencia-ruim'; t: string; n: number; gp: string; carRank: number; drivers: string[] }
  | { k: 'lider'; d: string; t: string; prev: string | null; pts: number; gap: number; gp: string }
  | { k: 'campeao'; d: string; t: string; pts: number; margin: number; second: string; cTeam: string; cPts: number; year: number; titles: number }
  | { k: 'transferencia'; d: string; from: string | null; to: string; season: number; now: boolean; salary: number }
  | { k: 'renovacao'; d: string; t: string; until: number }
  | { k: 'dispensa'; d: string; t: string }
  | { k: 'aposentadoria'; d: string; lastTeam: string | null; starts: number; wins: number; titles: number; age: number }
  | { k: 'estreante'; d: string; t: string; age: number }
  | { k: 'motor'; t: string; s: EngineSupplier; prev: EngineSupplier; change: boolean; start: number; end: number; rel: number }
  | { k: 'motor-vigencia'; t: string; s: EngineSupplier; prev: EngineSupplier }
  | { k: 'equipe'; stage: 'interesse' | 'candidatura' | 'aprovada' | 'rejeitada' | 'adiada' | 'retirada' | 'estreia' | 'venda' | 'saida' | 'compra'; company: string; team: string; teamId?: string; target?: string; debut: number; kindLabel: string; reason?: string }
  | { k: 'atualizacao'; t: string; part: PartId; gain: number; parts: number; carRank: number }
  | { k: 'financas'; t: string; balance: number }
  | { k: 'regulamento'; year: number; notes: string[]; forYear: number }
  | { k: 'decisao'; title: string; text: string; approved: boolean; yes: number; no: number; effectYear: number }
  | { k: 'pauta'; title: string; text: string; effectYear: number }
  | { k: 'pretemporada'; fav: string; second: string; last: string; player: string; playerRank: number; teams: number }
  | { k: 'lancamento'; t: string; chassis: string }
  | { k: 'promessa'; t: string; kept: boolean; what: string }
  | { k: 'rivalidade'; r: Rivalry; mode: 'nova' | 'escalada' | 'reacende' };

// ---------- Utilidades de texto ----------
const pick = <T,>(rng: Rng, xs: T[]) => rng.pick(xs);
const ord = (n: number) => `${n}º`;
const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

interface Piece { portal: PortalId; kind: ArticleKind; category: PaddockCategory; headline: string; sub?: string; body: string; offset?: number }

/** Contexto histórico: lembra uma rivalidade antiga entre os envolvidos (memória do paddock). */
function memory(career: Career, a: string, b?: string): string {
  if (!b) return '';
  const r = findRivalry(career, a, b);
  if (!r || r.since >= career.year || r.events.length < 2) return '';
  return ` O episódio reacende a rivalidade que começou em ${r.since} (${r.cause.toLowerCase()}).`;
}

function trackImg(track: string): Article['image'] { return getTrack(track) ? { kind: 'track', ref: track } : undefined; }

// ---------- Escrita por acontecimento ----------
function write(career: Career, e: PEvent, rng: Rng): { pieces: Piece[]; drivers: string[]; teams: string[]; importance: Article['importance']; image?: Article['image'] } | null {
  const T = (id: string) => tn(career, id);
  const S = (id: string) => tshort(career, id);
  switch (e.k) {
    case 'vitoria': {
      const D = dn(e.d), sur = surname(e.d);
      const podium = [e.d, e.second, e.third].filter(Boolean).map((x, i) => `${i + 1}º ${dn(x!)}`).join(', ');
      const fromGrid = e.grid === 1 ? 'largando da pole' : `largando em ${ord(e.grid)}`;
      const lead = e.leader === e.d ? `${sur} lidera o campeonato com ${e.leaderPts} pontos.` : `${dn(e.leader)} segue na liderança do campeonato, com ${e.leaderPts} pontos.`;
      const base = `${D} venceu o ${e.gp} pela ${T(e.t)}, ${fromGrid}, com ${plural(e.stops, 'parada', 'paradas')} e vantagem de ${e.gap} na bandeirada. Pódio: ${podium}. ${lead}`;
      const pieces: Piece[] = [
        {
          portal: 'ge', kind: 'noticia', category: 'corridas',
          headline: e.first ? `${D} vence pela primeira vez na F1 e faz a festa no ${e.gp}` : e.grid >= 6
            ? pick(rng, [`${D} sai de ${ord(e.grid)} e conquista vitória espetacular no ${e.gp}`, `Remontada! ${sur} larga em ${ord(e.grid)} e vence no ${e.gp}`])
            : pick(rng, [`${D} vence o ${e.gp} e a ${S(e.t)} comemora`, `${sur} domina e leva o ${e.gp}`, `Deu ${sur}! ${D} vence no ${e.gp}`]),
          sub: e.teamFirst ? `Primeira vitória da história da ${T(e.t)}.` : undefined,
          body: base + (e.rain ? ' A chuva embaralhou a corrida, mas não o vencedor.' : ''),
        },
        {
          portal: 'espneu', kind: 'analise', category: 'corridas',
          headline: e.stops === 1 ? `Uma parada só: a estratégia que valeu a vitória de ${sur}` : e.stops >= 3 ? `${e.stops} paradas e nenhuma dúvida: ${sur} vence no braço e nos pneus` : `Estratégia de pneus faz a diferença na vitória de ${sur}`,
          body: `A ${S(e.t)} apostou em ${plural(e.stops, 'parada', 'paradas')} para ${D}, ${fromGrid}. A margem final de ${e.gap} mostra que o plano funcionou${e.grid > 3 ? ' — e que o pelotão da frente demorou a entender o recado' : ''}. Na análise da borracha, o composto escolhido aguentou o ritmo quando importava.`,
        },
      ];
      if (e.contractEnd <= career.year) pieces.push({
        portal: 'fofo', kind: 'analise', category: 'mercado',
        headline: `Vitória pode fortalecer ${sur} nas negociações para ${career.year + 1}`,
        body: `${D} tem contrato com a ${T(e.t)} até o fim de ${e.contractEnd}. Vencer no ${e.gp} não muda o papel assinado, mas costuma mudar o valor do próximo.`,
      });
      if (e.second && findRivalry(career, e.d, e.second)?.active) pieces.push({
        portal: 'treta', kind: 'opiniao', category: 'rivalidades',
        headline: `${surname(e.second)} termina atrás de ${sur} de novo, e a rivalidade agradece`,
        body: `${dn(e.second)} cruzou em 2º, a ${e.gap} de ${D}. Entre os dois, cada resultado vira argumento.${memory(career, e.d, e.second)}`,
      });
      else if (e.underdog) pieces.push({
        portal: 'susto', kind: 'reportagem', category: 'corridas',
        headline: `Ninguém apostava: ${S(e.t)} vence no ${e.gp} e assusta os favoritos`,
        body: `A ${T(e.t)} não tem um dos carros mais rápidos do grid, e mesmo assim ${D} venceu. ${base}`,
      });
      if (e.second && career.drivers[e.second]?.teamId === career.drivers[e.d]?.teamId) pieces.push({
        portal: 'fofoqueiro', kind: 'opiniao', category: 'paddock',
        headline: pick(rng, [`Dobradinha da ${S(e.t)}: sorrisos no pódio, contas de pontos no motorhome`, `${sur} e ${surname(e.second)} no pódio juntos; o abraço durou exatos dois segundos`]),
        body: `${D} venceu e ${dn(e.second)} foi 2º: dobradinha da ${T(e.t)} no ${e.gp}. Oficialmente, todos felizes.`,
      });
      pieces.push({ portal: 'umbral', kind: 'comunicado', category: 'corridas', headline: `Resultado oficial: ${D} vence o ${e.gp}`, body: `Classificação oficial do ${e.gp}: ${podium}. ${lead}` });
      return { pieces, drivers: [e.d, e.second, e.third].filter(Boolean) as string[], teams: [e.t], importance: e.first || e.teamFirst ? 5 : 4, image: trackImg(e.track) };
    }
    case 'podio-surpresa': {
      const D = dn(e.d);
      return {
        pieces: [
          { portal: 'ge', kind: 'noticia', category: 'corridas', headline: `${D} leva a ${S(e.t)} ao pódio no ${e.gp}`, body: `Com apenas o ${ord(e.carRank)} carro do grid, segundo a análise dos números, ${D} terminou em ${ord(e.pos)} no ${e.gp}.` },
          { portal: 'susto', kind: 'analise', category: 'corridas', headline: pick(rng, [`Pódio da ${S(e.t)} no ${e.gp}: milagre, estratégia ou as duas coisas?`, `${surname(e.d)} no pódio com o ${ord(e.carRank)} carro do grid: a planilha não previu`]), body: `Ninguém colocava a ${T(e.t)} no pódio do ${e.gp}. ${D} terminou em ${ord(e.pos)} mesmo assim.` },
        ],
        drivers: [e.d], teams: [e.t], importance: 3, image: trackImg(e.track),
      };
    }
    case 'quebra': {
      const D = dn(e.d);
      const engineIssue = /motor|potência|MGU|Turbo|óleo/i.test(e.reason);
      return {
        pieces: [
          {
            portal: 'susto', kind: 'analise', category: 'tecnica',
            headline: engineIssue
              ? pick(rng, [`Motor ${SUPPLIER_NAME[e.engine]} abandona ${surname(e.d)} no ${e.gp}; engenheiros garantem que tudo estava sob controle`, `Fumaça no ${e.gp}: ${surname(e.d)} para com problema de ${e.reason.toLowerCase()}`])
              : `${e.reason} tira ${D} do ${e.gp}`,
            body: `${D} (${T(e.t)}) abandonou o ${e.gp} por ${e.reason.toLowerCase()}${e.wasLeading ? ' quando liderava a prova' : ''}. ${engineIssue ? `A unidade é fornecida pela ${SUPPLIER_NAME[e.engine]}.` : 'A equipe vai analisar os dados antes da próxima etapa.'}`,
          },
          ...(e.wasLeading ? [{ portal: 'ge' as PortalId, kind: 'noticia' as ArticleKind, category: 'corridas' as PaddockCategory, headline: `Liderava e quebrou: ${D} abandona no ${e.gp}`, body: `${D} liderava o ${e.gp} quando teve problema de ${e.reason.toLowerCase()}.` }] : []),
        ],
        drivers: [e.d], teams: [e.t], importance: e.wasLeading ? 4 : 2, image: trackImg(e.track),
      };
    }
    case 'rodada': {
      const sur = surname(e.d);
      return {
        pieces: [{ portal: 'espneu', kind: 'noticia', category: 'corridas', headline: pick(rng, [`${sur} roda sozinho no ${e.gp} e o vento vira o principal suspeito`, `${sur} encontra a brita no ${e.gp}; a brita agradece a visita`]), body: `${dn(e.d)} (${T(e.t)}) saiu da pista sozinho e abandonou o ${e.gp}.` }],
        drivers: [e.d], teams: [e.t], importance: 2, image: trackImg(e.track),
      };
    }
    case 'incidente': {
      const A = dn(e.a), B = dn(e.b);
      const pen = e.penalized ? ` Os comissários puniram ${dn(e.penalized)}.` : '';
      return {
        pieces: [
          { portal: 'treta', kind: 'reportagem', category: 'rivalidades', headline: pick(rng, [`Toque entre ${surname(e.a)} e ${surname(e.b)} no ${e.gp} esquenta o paddock`, `${surname(e.a)} x ${surname(e.b)}: quem errou no ${e.gp}?`]), body: `${A} (${S(e.ta)}) e ${B} (${S(e.tb)}) se tocaram durante o ${e.gp}.${pen}${memory(career, e.a, e.b)}` },
          { portal: 'sai', kind: 'noticia', category: 'corridas', headline: `Incidente entre ${surname(e.a)} e ${surname(e.b)} marca o ${e.gp}`, body: `${A} e ${B} se envolveram em um toque no ${e.gp}.${pen}` },
        ],
        drivers: [e.a, e.b], teams: [e.ta, e.tb], importance: 3, image: trackImg(e.track),
      };
    }
    case 'ordem': {
      const D = dn(e.d), M = dn(e.mate);
      return {
        pieces: [
          { portal: 'treta', kind: 'exclusiva', category: 'bastidores', headline: `Clima esquenta na ${S(e.t)} após ${surname(e.d)} ignorar ordem de equipe`, body: `Pelo rádio, a ${T(e.t)} pediu que ${D} mantivesse a posição atrás de ${M} no ${e.gp}. ${surname(e.d)} atacou o companheiro mesmo assim.` },
          { portal: 'fofoqueiro', kind: 'rumor', category: 'paddock', headline: `${surname(e.d)} e ${surname(e.mate)} passaram o pós-corrida em lados opostos do motorhome`, body: `Depois da ordem ignorada no ${e.gp}, cada um foi para um lado do motorhome da ${S(e.t)}. Ninguém confirma nada, ninguém nega nada.` },
        ],
        drivers: [e.d, e.mate], teams: [e.t], importance: 3,
      };
    }
    case 'sequencia-ruim': {
      const name = T(e.t);
      return {
        pieces: [
          { portal: 'ge', kind: 'noticia', category: 'equipes', headline: pick(rng, [`${S(e.t)} chega a ${e.n} GPs sem pontos e a pressão aumenta`, `${name} promete reação, mas o carro segue sem entender o recado`]), body: `A ${name} não pontua há ${plural(e.n, 'GP', 'GPs')}. O último foi ${e.gp}. Pela análise dos números, o carro é só o ${ord(e.carRank)} do grid.` },
          { portal: 'espneu', kind: 'opiniao', category: 'equipes', headline: pick(rng, [`${S(e.t)} aposta em pneus novos para resolver problemas antigos`, `O que falta à ${S(e.t)}? Ritmo, sorte e, principalmente, pontos`]), body: `${plural(e.n, 'corrida', 'corridas')} sem pontos para ${e.drivers.map(dn).join(' e ')}. A equipe diz que já entendeu o problema; a tabela diz que ainda não.` },
        ],
        drivers: e.drivers, teams: [e.t], importance: 3,
      };
    }
    case 'lider': {
      const D = dn(e.d);
      return {
        pieces: [
          { portal: 'ge', kind: 'noticia', category: 'corridas', headline: `${D} assume a liderança do campeonato`, body: `Depois do ${e.gp}, ${D} (${T(e.t)}) lidera o Mundial com ${e.pts} pontos, ${e.gap} à frente${e.prev ? ` de ${dn(e.prev)}, o líder anterior` : ''}.` },
          { portal: 'bob', kind: 'analise', category: 'corridas', headline: `Nova liderança: o campeonato muda de mãos`, body: `${D} soma ${e.pts} pontos e abre ${e.gap} de vantagem.${e.prev ? ` ${dn(e.prev)} perde a ponta após o ${e.gp}.` : ''}` },
        ],
        drivers: [e.d, ...(e.prev ? [e.prev] : [])], teams: [e.t], importance: 4,
      };
    }
    case 'campeao': {
      const D = dn(e.d);
      const close = e.margin <= 10;
      return {
        pieces: [
          { portal: 'umbral', kind: 'comunicado', category: 'corridas', headline: `${D} é o campeão mundial de ${e.year}`, body: `${D} (${T(e.t)}) conquista o título com ${e.pts} pontos, ${e.margin} à frente de ${dn(e.second)}. A ${T(e.cTeam)} é campeã de construtores com ${e.cPts} pontos.` },
          { portal: 'ge', kind: 'reportagem', category: 'corridas', headline: e.titles > 1 ? `${D} conquista o ${ord(e.titles)} título mundial` : `${D} é campeão do mundo pela primeira vez`, body: `Temporada ${e.year} encerrada: ${D} campeão com ${e.pts} pontos. ${close ? `Decisão apertada: só ${plural(e.margin, 'ponto', 'pontos')} de diferença para ${dn(e.second)}.` : `${dn(e.second)} terminou ${e.margin} pontos atrás.`}` },
          ...(close ? [{ portal: 'treta' as PortalId, kind: 'opiniao' as ArticleKind, category: 'rivalidades' as PaddockCategory, headline: `${plural(e.margin, 'ponto', 'pontos')}: a diferença que ${surname(e.second)} vai lembrar o inverno inteiro`, body: `${D} e ${dn(e.second)} decidiram o título por ${plural(e.margin, 'ponto', 'pontos')}.${memory(career, e.d, e.second)}` }] : []),
        ],
        drivers: [e.d, e.second], teams: [e.t, e.cTeam], importance: 5,
      };
    }
    case 'transferencia': {
      const D = dn(e.d);
      const from = e.from ? ` deixa a ${T(e.from)} e` : '';
      const when = e.now ? 'com efeito imediato' : `para ${e.season}`;
      return {
        pieces: [
          { portal: 'fofo', kind: 'noticia', category: 'mercado', headline: e.from ? `${D} troca a ${S(e.from)} pela ${S(e.to)} ${e.now ? 'imediatamente' : `em ${e.season}`}` : `${D} assina com a ${S(e.to)} ${when}`, body: `${D}${from} acerta com a ${T(e.to)} ${when}. Salário estimado: US$ ${e.salary.toFixed(1)} mi por ano.` },
          { portal: 'sai', kind: 'noticia', category: 'mercado', headline: `${surname(e.d)} é da ${S(e.to)}: “era o passo certo”, diz o entorno do piloto`, body: `A ${T(e.to)} confirmou ${D} ${when}.${e.from ? ` A ${T(e.from)} terá de buscar substituto.` : ''}` },
        ],
        drivers: [e.d], teams: [e.to, ...(e.from ? [e.from] : [])], importance: e.salary >= 8 ? 4 : 3,
      };
    }
    case 'renovacao':
      return {
        pieces: [{ portal: 'fofo', kind: 'noticia', category: 'contratos', headline: pick(rng, [`${dn(e.d)} renova com a ${S(e.t)} até ${e.until}`, `Casamento renovado: ${surname(e.d)} fica na ${S(e.t)} até ${e.until}`]), body: `A ${T(e.t)} estendeu o contrato de ${dn(e.d)} até o fim de ${e.until}.` }],
        drivers: [e.d], teams: [e.t], importance: 2,
      };
    case 'dispensa':
      return {
        pieces: [
          { portal: 'fofo', kind: 'noticia', category: 'contratos', headline: `${S(e.t)} dispensa ${dn(e.d)}`, body: `${dn(e.d)} deixa a ${T(e.t)} antes do fim do contrato.` },
          { portal: 'fofoqueiro', kind: 'opiniao', category: 'paddock', headline: `${surname(e.d)} arruma as malas; o crachá da ${S(e.t)} já foi recolhido`, body: `${dn(e.d)} não faz mais parte da ${T(e.t)}.` },
        ],
        drivers: [e.d], teams: [e.t], importance: 3,
      };
    case 'aposentadoria': {
      const D = dn(e.d);
      const stats = `${plural(e.starts, 'largada', 'largadas')}, ${plural(e.wins, 'vitória', 'vitórias')}${e.titles ? ` e ${plural(e.titles, 'título', 'títulos')}` : ''}`;
      return {
        pieces: [
          { portal: 'ge', kind: 'reportagem', category: 'aposentadorias', headline: `${D} se despede da Fórmula 1 aos ${e.age} anos`, body: `${D} não estará no grid de ${career.year}. Encerra a carreira com ${stats}${e.lastTeam ? `; a última equipe foi a ${T(e.lastTeam)}` : ''}.` },
          { portal: 'bob', kind: 'noticia', category: 'aposentadorias', headline: `Fim de uma era: ${surname(e.d)} deixa a categoria`, body: `Com ${stats}, ${D} sai do grid.` },
        ],
        drivers: [e.d], teams: e.lastTeam ? [e.lastTeam] : [], importance: e.titles || e.wins >= 5 ? 4 : 3,
      };
    }
    case 'estreante':
      return {
        pieces: [{ portal: 'ge', kind: 'noticia', category: 'talentos', headline: pick(rng, [`${dn(e.d)}, ${e.age} anos, estreia pela ${S(e.t)}`, `Novo talento: ${surname(e.d)} ganha vaga na ${S(e.t)}`]), body: `${dn(e.d)} fará sua primeira temporada na Fórmula 1 com a ${T(e.t)}, aos ${e.age} anos.` }],
        drivers: [e.d], teams: [e.t], importance: 2,
      };
    case 'motor': {
      const period = e.end > e.start ? `${e.start}–${e.end}` : `${e.start}`;
      const shaky = e.rel < 84;
      return {
        pieces: e.change ? [
          { portal: 'fofo', kind: 'noticia', category: 'motores', headline: `${S(e.t)} troca ${SUPPLIER_NAME[e.prev]} por ${SUPPLIER_NAME[e.s]} a partir de ${e.start}`, body: `A ${T(e.t)} assinou com a ${SUPPLIER_NAME[e.s]} para ${period}. Até lá, segue com ${SUPPLIER_NAME[e.prev]}.` },
          { portal: 'susto', kind: 'analise', category: 'motores', headline: shaky ? `${SUPPLIER_NAME[e.s]} será o motor da ${S(e.t)}; mecânicos já procuram um extintor` : `Motor ${SUPPLIER_NAME[e.s]} na ${S(e.t)}: o que muda em ${e.start}`, body: `Na análise técnica, a unidade ${SUPPLIER_NAME[e.s]} ${shaky ? 'ainda tem histórico de confiabilidade irregular' : 'é uma das mais confiáveis do grid'}. O contrato vai de ${period}.` },
        ] : [
          { portal: 'fofo', kind: 'noticia', category: 'motores', headline: `${S(e.t)} renova com a ${SUPPLIER_NAME[e.s]} para ${period}`, body: `A ${T(e.t)} manteve a ${SUPPLIER_NAME[e.s]} como fornecedora de motores para ${period}.` },
        ],
        drivers: [], teams: [e.t], importance: e.change ? 3 : 2,
      };
    }
    case 'motor-vigencia':
      return {
        pieces: [{ portal: 'susto', kind: 'noticia', category: 'motores', headline: `Era ${SUPPLIER_NAME[e.s]} começa na ${S(e.t)}`, body: `A ${T(e.t)} estreia em ${career.year} com motores ${SUPPLIER_NAME[e.s]}, no lugar da ${SUPPLIER_NAME[e.prev]}.` }],
        drivers: [], teams: [e.t], importance: 3,
      };
    case 'equipe': {
      const teams = [e.teamId, e.target].filter(Boolean) as string[];
      const P: Record<typeof e.stage, Piece[]> = {
        interesse: [{ portal: 'fofoqueiro', kind: 'rumor', category: 'equipes', headline: `${e.company} estaria de olho na Fórmula 1`, body: `${e.company} (${e.kindLabel.toLowerCase()}) sondou a organização sobre uma vaga${e.target ? ` e a compra da ${T(e.target)}` : ''}. Nada foi oficializado.` }],
        candidatura: [
          { portal: 'umbral', kind: 'comunicado', category: 'equipes', headline: `${e.company} apresenta candidatura para entrar no campeonato`, body: `A organização recebeu a candidatura da ${e.company}${e.target ? ` para assumir a ${T(e.target)}` : ''}, com estreia pretendida em ${e.debut}. A avaliação considera finanças, experiência, estrutura e potencial comercial.` },
          { portal: 'treta', kind: 'analise', category: 'equipes', headline: `${e.company} quer entrar. A pergunta é: o grid quer ${e.company}?`, body: `A candidatura da ${e.company} vai à avaliação da organização. Equipes estabelecidas costumam torcer o nariz para quem chega dividindo o prêmio.` },
        ],
        aprovada: [
          { portal: 'umbral', kind: 'comunicado', category: 'equipes', headline: e.target ? `Organização aprova compra: ${e.company} assume a ${T(e.target)}` : `${e.team} é aprovada e estreia em ${e.debut}`, body: `${e.company} (${e.kindLabel.toLowerCase()}) recebeu aprovação${e.target ? ` para assumir a ${T(e.target)}` : ''}. A equipe ${e.team} disputa o campeonato a partir de ${e.debut}.` },
          { portal: 'ge', kind: 'noticia', category: 'equipes', headline: `Vem aí a ${e.team}: nova equipe confirmada para ${e.debut}`, body: `${e.company} terá equipe própria na Fórmula 1 a partir de ${e.debut}.` },
          { portal: 'fofoqueiro', kind: 'opiniao', category: 'equipes', headline: `${e.team} chega ao paddock; os vizinhos de garagem já medem o tamanho do motorhome`, body: `A ${e.team} foi aprovada para ${e.debut}.` },
        ],
        rejeitada: [{ portal: 'umbral', kind: 'comunicado', category: 'equipes', headline: `Candidatura da ${e.company} é rejeitada`, body: `A organização rejeitou a candidatura da ${e.company}.${e.reason ? ` Motivo: ${e.reason}` : ''}` }],
        adiada: [{ portal: 'bob', kind: 'noticia', category: 'equipes', headline: `Entrada da ${e.company} fica para depois`, body: `A candidatura da ${e.company} foi adiada.${e.reason ? ` ${e.reason}` : ''}` }],
        retirada: [{ portal: 'fofo', kind: 'noticia', category: 'equipes', headline: `${e.company} desiste da Fórmula 1`, body: `A ${e.company} retirou a candidatura.${e.reason ? ` ${e.reason}` : ''}` }],
        estreia: [
          { portal: 'ge', kind: 'reportagem', category: 'equipes', headline: `${e.team} estreia no grid de ${career.year}`, body: `A ${e.team}, da ${e.company}, faz sua primeira temporada na Fórmula 1.` },
          { portal: 'sai', kind: 'noticia', category: 'equipes', headline: `Primeiro dia de aula da ${e.team}: “viemos para aprender rápido”`, body: `A estreante ${e.team} começa a temporada ${career.year}.` },
        ],
        venda: [{ portal: 'fofo', kind: 'exclusiva', category: 'financas', headline: `${e.team} está à venda`, body: `Os proprietários da ${e.team} procuram um novo investidor para ${e.debut}.` }],
        compra: [{ portal: 'bob', kind: 'noticia', category: 'equipes', headline: `${e.target ? T(e.target) : e.team} muda de dono e de nome`, body: `A partir de ${e.debut}, a equipe passa a se chamar ${e.team} (${e.company}).` }],
        saida: [
          { portal: 'bob', kind: 'noticia', category: 'equipes', headline: `${e.team} deixa a Fórmula 1`, body: `A ${e.team} não estará no grid de ${e.debut}.${e.reason ? ` ${e.reason}` : ''}` },
          { portal: 'treta', kind: 'opiniao', category: 'equipes', headline: `Mais uma porta se fecha: a saída da ${e.team} e o que ela diz sobre o paddock`, body: `A saída da ${e.team} reabre a discussão sobre o custo de manter uma equipe no campeonato.` },
        ],
      };
      return { pieces: P[e.stage], drivers: [], teams, importance: e.stage === 'aprovada' || e.stage === 'estreia' || e.stage === 'saida' ? 4 : 3 };
    }
    case 'atualizacao': {
      const part = PART_NAME[e.part].toLowerCase();
      return {
        pieces: [
          { portal: 'susto', kind: 'analise', category: 'tecnica', headline: e.gain >= 3 ? pick(rng, [`${S(e.t)} surpreende no desenvolvimento e apresenta pacote que pode mudar a briga`, `Salto técnico: ${S(e.t)} acerta em cheio no(a) ${part}`]) : pick(rng, [`${S(e.t)} apresenta atualização e espera que o carro finalmente acorde`, `Novidade na ${S(e.t)}: ${part} revisado(a) chega à pista`, `${S(e.t)} leva peças novas e promete que agora vai`, `Pacote novo na ${S(e.t)}: ${part} é a estrela da vez`, `${S(e.t)} atualiza o carro; os engenheiros juram que a planilha aprovou`]), body: `A ${T(e.t)} levou à pista ${plural(e.parts, 'componente novo', 'componentes novos')}, com destaque para ${part}. Ganho estimado: +${e.gain.toFixed(1)} no componente principal. Pela análise dos números, o carro é hoje o ${ord(e.carRank)} do grid.` },
          ...(e.gain >= 3 ? [{ portal: 'treta' as PortalId, kind: 'rumor' as ArticleKind, category: 'tecnica' as PaddockCategory, headline: `Rivais olham o(a) ${part} da ${S(e.t)} de perto; ninguém acusa, todo mundo fotografa`, body: `O salto da ${T(e.t)} chamou atenção no paddock. Não há protesto oficial.` }] : []),
        ],
        drivers: [], teams: [e.t], importance: e.gain >= 3 ? 3 : 2,
      };
    }
    case 'financas':
      return {
        pieces: [
          { portal: 'bob', kind: 'noticia', category: 'financas', headline: `${S(e.t)} enfrenta dificuldades financeiras`, body: `A ${T(e.t)} opera com saldo de US$ ${e.balance.toFixed(1)} mi.` },
          { portal: 'treta', kind: 'reportagem', category: 'financas', headline: `As contas da ${S(e.t)} não fecham, e o paddock já fala nisso`, body: `Com saldo de US$ ${e.balance.toFixed(1)} mi, a ${T(e.t)} vive meses delicados.` },
        ],
        drivers: [], teams: [e.t], importance: 3,
      };
    case 'regulamento':
      return {
        pieces: [
          { portal: 'umbral', kind: 'comunicado', category: 'regulamento', headline: `Conselho aprova o regulamento de ${e.forYear}`, body: `Principais pontos para ${e.forYear}: ${e.notes.join('; ')}.` },
          { portal: 'bob', kind: 'analise', category: 'regulamento', headline: `O que muda em ${e.forYear}`, body: `Para a temporada ${e.forYear}: ${e.notes.slice(0, 3).join('; ')}.` },
        ],
        drivers: [], teams: [], importance: 4,
      };
    case 'decisao':
      return {
        pieces: [
          { portal: 'umbral', kind: 'comunicado', category: 'administracao', headline: `${e.title}: ${e.approved ? 'aprovado' : 'rejeitado'}`, body: `${e.text} Votação: ${e.yes} a favor, ${e.no} contra.${e.approved ? ` Vale a partir de ${e.effectYear}.` : ''}` },
          { portal: 'treta', kind: 'reportagem', category: 'administracao', headline: e.approved ? `Votação apertada? Que nada: ${e.yes} a ${e.no}, e o grid muda em ${e.effectYear}` : `Reunião termina com ${e.no} votos contra; a proposta volta para a gaveta`, body: e.text },
        ],
        drivers: [], teams: [], importance: 4,
      };
    case 'pauta':
      return {
        pieces: [
          { portal: 'umbral', kind: 'comunicado', category: 'administracao', headline: `Equipes vão votar: ${e.title.toLowerCase()}`, body: `${e.text} Se aprovada, a mudança vale a partir de ${e.effectYear}.` },
          { portal: 'treta', kind: 'analise', category: 'administracao', headline: `Reunião das equipes promete: quem quer dividir o bolo com mais gente?`, body: e.text },
        ],
        drivers: [], teams: [], importance: 3,
      };
    case 'pretemporada':
      return {
        pieces: [
          { portal: 'espneu', kind: 'analise', category: 'pretemporada', headline: `Testes: ${S(e.fav)} anda na frente e ${S(e.second)} vem logo atrás`, body: `Nos testes de pré-temporada, a ${T(e.fav)} mostrou o melhor ritmo, seguida pela ${T(e.second)}. A ${T(e.last)} fechou a tabela de tempos. A ${T(e.player)} aparece em ${ord(e.playerRank)} entre ${e.teams} equipes.` },
          { portal: 'susto', kind: 'reportagem', category: 'pretemporada', headline: pick(rng, [`${S(e.last)} termina os testes no fim da tabela e promete que “os números enganam”`, `Pré-temporada: ${S(e.last)} roda pouco e preocupa`]), body: `A ${T(e.last)} teve o pior ritmo dos testes de pré-temporada.` },
        ],
        drivers: [], teams: [e.fav, e.second, e.last, e.player], importance: 3,
      };
    case 'lancamento':
      return {
        pieces: [{ portal: 'ge', kind: 'noticia', category: 'pretemporada', headline: `${S(e.t)} apresenta o ${e.chassis}`, body: `A ${T(e.t)} revelou o ${e.chassis}, carro da temporada ${career.year}.`, offset: -20 }],
        drivers: [], teams: [e.t], importance: 2,
      };
    case 'promessa':
      return {
        pieces: [{
          portal: e.kept ? 'ge' : 'treta', kind: e.kept ? 'noticia' : 'opiniao', category: 'entrevistas',
          headline: e.kept ? `Promessa cumprida: ${S(e.t)} entrega o que prometeu` : `Prometeu, não cumpriu: ${S(e.t)} fica devendo`,
          body: `A ${T(e.t)} havia prometido ${e.what}. ${e.kept ? 'A promessa foi cumprida.' : 'O resultado não veio.'}`,
        }],
        drivers: [], teams: [e.t], importance: 3,
      };
    case 'rivalidade': {
      const r = e.r;
      const isDrivers = r.kind === 'companheiros' || r.kind === 'pilotos';
      const A = isDrivers ? dn(r.a) : r.kind === 'fabricantes' ? SUPPLIER_NAME[r.a as EngineSupplier] : T(r.a);
      const B = isDrivers ? dn(r.b) : r.kind === 'fabricantes' ? SUPPLIER_NAME[r.b as EngineSupplier] : T(r.b);
      const hl = e.mode === 'nova' ? `Nasce uma rivalidade: ${A} x ${B}` : e.mode === 'reacende' ? `${A} x ${B}: a rivalidade de ${r.since} está de volta` : `${A} x ${B} sobe de temperatura`;
      return {
        pieces: [
          { portal: 'treta', kind: 'reportagem', category: 'rivalidades', headline: hl, body: `Origem: ${r.cause.toLowerCase()}. ${plural(r.events.length, 'episódio registrado', 'episódios registrados')} até aqui; o mais recente: ${r.events[r.events.length - 1]?.text ?? '—'}` },
          ...(r.kind === 'companheiros' ? [{ portal: 'fofoqueiro' as PortalId, kind: 'opiniao' as ArticleKind, category: 'rivalidades' as PaddockCategory, headline: `${A} e ${B} dividem a garagem, mas não dividem o café`, body: `O clima entre os companheiros de equipe ${A} e ${B} esfriou depois de ${r.cause.toLowerCase()}.` }] : []),
        ],
        drivers: isDrivers ? [r.a, r.b] : [], teams: isDrivers ? [] : r.kind === 'fabricantes' ? [] : [r.a, r.b], importance: e.mode === 'escalada' ? 3 : 4,
      };
    }
  }
}

/** Quantos portais cobrem o acontecimento (os mais importantes viram assunto em todo o paddock). */
const COVERAGE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 5 } as const;

export function eventId(career: Career, e: PEvent, seq: number) { return `ev${career.year}-${career.round}-${e.k}-${seq}`; }

/**
 * Publica as coberturas de um acontecimento. Portais com credibilidade baixa não publicam fatos
 * como comunicado; o feed nunca recebe duas matérias iguais do mesmo portal para o mesmo fato.
 */
export function cover(career: Career, e: PEvent, rng: Rng, opts: { round?: number; offset?: number; rumor?: string } = {}): Article[] {
  const w = write(career, e, rng);
  if (!w || !w.pieces.length) return [];
  const id = eventId(career, e, Math.floor(rng.next() * 1e6));
  const limit = COVERAGE[w.importance];
  const used = new Set<PortalId>();
  const out: Article[] = [];
  for (const p of w.pieces) {
    if (out.length >= Math.max(limit, 1) || used.has(p.portal)) continue;
    if (p.kind === 'comunicado' && PORTALS[p.portal].credibility < 90) continue;
    used.add(p.portal);
    out.push(publish(career, {
      portal: p.portal, kind: p.kind, category: p.category, headline: p.headline, sub: p.sub, body: p.body,
      drivers: w.drivers, teams: w.teams, importance: w.importance, event: id, round: opts.round, offset: p.offset ?? opts.offset,
      rumor: opts.rumor, image: w.image ?? (w.teams[0] ? { kind: 'car', ref: w.teams[0] } : undefined),
    }));
  }
  return out;
}
