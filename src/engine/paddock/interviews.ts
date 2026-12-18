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

const BOSS: Record<string, QGen> = {
  desempenho: (x) => x.last && !x.last.podium && (x.last.points === 0 || !x.doingWell) ? {
    topic: 'desempenho', text: `Sua equipe teve um resultado abaixo das expectativas no ${x.last.gp}. Existe preocupação com o desempenho do carro?`,
    options: [
      O('confianca', 'Confio totalmente no desenvolvimento. Os resultados vão aparecer.'),
      O('autocritica', 'Reconheço os problemas. Não fizemos um bom trabalho e vamos melhorar.'),
      ...(x.weak ? [O('critica-piloto', `O carro tinha mais. Espero mais de ${surname(x.weak)}.`)] : []),
      O('evasiva', 'Prefiro analisar os dados antes de falar qualquer coisa.'),
      O('circunstancias', 'Foi consequência das circunstâncias da corrida, nada estrutural.'),
    ], driver: x.weak,
  } : null,
  vitoria: (x) => x.last?.win ? {
    topic: 'desempenho', text: `Vitória no ${x.last.gp}! Essa equipe pode brigar pelo título?`,
    options: [
      O('ambicao', 'Viemos para ganhar. O título é o objetivo, sim.'), O('humildade', 'Um passo de cada vez. Hoje é dia de comemorar, amanhã de trabalhar.'),
      O('elogiar-equipe', 'Essa vitória é da fábrica inteira. Cada pessoa aqui merece.'),
      ...(x.rival ? [O('provocar-rival', `Acho que a ${tshort(x.career, x.rival)} está começando a se preocupar.`)] : []),
    ],
    rival: x.rival,
  } : null,
  pilotos: (x) => x.weak && x.strong && x.weak !== x.strong ? {
    topic: 'pilotos', text: `${surname(x.weak)} está atrás de ${surname(x.strong)} no campeonato. A posição dele na equipe está garantida?`,
    options: [
      O('defender-piloto', `${surname(x.weak)} tem todo o nosso apoio. Ele vai dar a volta por cima.`),
      O('critica-piloto', `Ele sabe que precisa render mais. Ninguém tem lugar garantido.`),
      O('evasiva', 'Não vou discutir contratos pela imprensa.'),
      O('elogiar-equipe', 'Os dois têm o carro que a equipe consegue entregar. A responsabilidade é coletiva.'),
    ], driver: x.weak,
  } : null,
  expectativa: (x) => ({
    topic: 'expectativa', text: 'Qual a expectativa para a próxima corrida?',
    options: [
      O('prometer', 'Prometo melhora já nas próximas etapas. Vamos pontuar.'), O('confianca', 'O carro se adapta bem à pista. Estamos otimistas.'),
      O('humildade', 'Vamos trabalhar e ver onde estamos. Sem promessas.'), O('ambicao', 'Queremos o pódio. Nada menos.'),
    ],
  }),
  rivalidade: (x) => x.rival ? {
    topic: 'rivalidade', text: `A ${tn(x.career, x.rival)} está colada na tabela. Como você vê a briga?`,
    options: [
      O('provocar-rival', `Eles têm orçamento, mas não têm o nosso jeito de trabalhar.`), O('elogiar-rival', 'Equipe muito competente. Respeito total.'),
      O('confianca', 'Olhamos para nós mesmos. Se fizermos nosso trabalho, ficamos à frente.'), O('evasiva', 'Não comento os outros.'),
    ], rival: x.rival,
  } : null,
  mecanica: (x) => x.last && x.last.dnfs > 0 ? {
    topic: 'mecanica', text: `Mais um abandono no ${x.last.gp}. A confiabilidade virou um problema?`,
    options: [
      O('autocritica', 'Virou, e é responsabilidade nossa. Já estamos trabalhando nisso.'),
      O('insatisfacao', `Precisamos de respostas do fornecedor. Não dá para seguir assim.`),
      O('lealdade', 'Confiamos nos nossos parceiros. Foi um caso isolado.'),
      O('circunstancias', 'Faz parte do esporte. Às vezes a peça quebra.'),
    ],
  } : null,
  financas: (x) => x.career.teams[x.team].balance < 0 ? {
    topic: 'financas', text: 'As contas da equipe estão no vermelho. Há risco para o projeto?',
    options: [
      O('confianca', 'Os proprietários estão comprometidos. Não há risco algum.'), O('autocritica', 'É um momento difícil e estamos cortando custos.'),
      O('prometer', 'Vamos fechar novos patrocínios antes do fim da temporada.'), O('evasiva', 'Assuntos financeiros ficam dentro da fábrica.'),
    ],
  } : null,
  desenvolvimento: () => ({
    topic: 'desenvolvimento', text: 'Quando chegam as próximas atualizações?',
    options: [
      O('prometer', 'Temos um pacote importante a caminho. Vocês vão ver a diferença.'), O('humildade', 'Desenvolvimento é contínuo. Nada milagroso.'),
      O('elogiar-equipe', 'A fábrica está trabalhando dia e noite. Confio neles.'), O('evasiva', 'Segredo industrial.'),
    ],
  }),
  objetivo: (x) => ({
    topic: 'objetivo', text: `A diretoria quer o ${x.objective}º lugar nos construtores. É possível?`,
    options: [
      O('prometer', `Vamos entregar o ${x.objective}º lugar, pode anotar.`), O('confianca', 'É um objetivo realista para este carro.'),
      O('autocritica', 'Hoje estamos devendo, mas ainda há tempo.'), O('ambicao', 'Queremos até mais do que isso.'),
    ],
  }),
};

const DRIVER: Record<string, QGen> = {
  desempenho: (x) => x.last ? {
    topic: 'desempenho', text: x.last.podium ? `Que corrida no ${x.last.gp}! O que fez a diferença?` : `Corrida difícil no ${x.last.gp}. O que faltou?`,
    options: x.last.podium
      ? [O('elogiar-equipe', 'O carro estava perfeito. Mérito da equipe.'), O('ambicao', 'Eu sabia que dava. Quero mais vitórias.'), O('humildade', 'Tive um pouco de sorte também, sendo honesto.')]
      : [O('autocritica', 'Errei em alguns momentos. Preciso ser melhor.'), O('insatisfacao', 'O carro não deixa. Precisamos de mais.'), O('circunstancias', 'Não foi o nosso dia, tudo deu errado.'), O('confianca', 'Vamos reagir na próxima.')],
  } : null,
  companheiro: (x) => x.mate ? {
    topic: 'companheiro', text: `Como está a relação com ${surname(x.mate)}?`,
    options: [O('elogiar-rival', 'Ele é rápido e me ajuda a melhorar. Relação ótima.'), O('provocar-rival', 'Ele é meu primeiro adversário. Quero terminar à frente sempre.'), O('evasiva', 'Cada um faz o seu trabalho.')],
    driver: x.mate,
  } : null,
  rivalidade: (x) => x.rivalDriver ? {
    topic: 'rivalidade', text: `O clima com ${surname(x.rivalDriver)} segue quente. Algum recado?`,
    options: [O('provocar-rival', 'Se ele quiser brigar, que brigue na pista.'), O('elogiar-rival', 'Respeito muito. Na pista é disputa, fora dela, tudo certo.'), O('evasiva', 'Não vou alimentar isso.')],
    driver: x.rivalDriver,
  } : null,
  contrato: (x) => {
    const st = x.career.drivers[x.drivers[0]];
    void st;
    return {
      topic: 'contrato', text: 'Seu futuro está definido para a próxima temporada?',
      options: [O('lealdade', 'Estou feliz aqui e quero continuar.'), O('ambicao', 'Quero um carro para brigar por títulos. Vou ouvir propostas.'), O('evasiva', 'Meu empresário cuida disso.'), O('insatisfacao', 'Esperava mais da equipe. Vamos ver.')],
    };
  },
  expectativa: () => ({
    topic: 'expectativa', text: 'O que esperar da próxima etapa?',
    options: [O('confianca', 'Pista boa para o nosso carro. Estou confiante.'), O('ambicao', 'Vou para vencer.'), O('humildade', 'Pontuar já seria ótimo.')],
  }),
};

const MOMENT_TOPICS: Record<PressMoment, { chefe: string[]; piloto: string[] }> = {
  pretemporada: { chefe: ['objetivo', 'desenvolvimento', 'pilotos'], piloto: ['expectativa', 'companheiro', 'contrato'] },
  'pre-corrida': { chefe: ['expectativa', 'rivalidade', 'pilotos'], piloto: ['expectativa', 'rivalidade', 'companheiro'] },
  'pos-corrida': { chefe: ['desempenho', 'expectativa', 'rivalidade', 'pilotos'], piloto: ['desempenho', 'companheiro', 'rivalidade'] },
  vitoria: { chefe: ['vitoria', 'rivalidade', 'objetivo'], piloto: ['desempenho', 'rivalidade', 'contrato'] },
  podio: { chefe: ['expectativa', 'rivalidade', 'desenvolvimento'], piloto: ['desempenho', 'companheiro', 'expectativa'] },
  'resultado-ruim': { chefe: ['desempenho', 'mecanica', 'pilotos', 'expectativa'], piloto: ['desempenho', 'companheiro', 'contrato'] },
  crise: { chefe: ['desempenho', 'financas', 'objetivo', 'pilotos'], piloto: ['desempenho', 'contrato', 'companheiro'] },
  contratacao: { chefe: ['pilotos', 'objetivo', 'expectativa'], piloto: ['contrato', 'companheiro', 'expectativa'] },
  negociacao: { chefe: ['pilotos', 'financas', 'expectativa'], piloto: ['contrato', 'desempenho', 'expectativa'] },
  'fim-temporada': { chefe: ['objetivo', 'desenvolvimento', 'pilotos', 'rivalidade'], piloto: ['contrato', 'desempenho', 'companheiro'] },
};

/** Portal mais provável para cada tipo de pergunta. */
const TOPIC_PORTALS: Record<PressQuestion['topic'], PortalId[]> = {
  desempenho: ['ge', 'sai'], expectativa: ['ge', 'espneu'], pilotos: ['sai', 'fofo'], estrategia: ['espneu'], mecanica: ['susto'],
  rivalidade: ['treta', 'sai'], contrato: ['fofo', 'fofoqueiro'], financas: ['bob', 'treta'], desenvolvimento: ['susto', 'espneu'],
  objetivo: ['ge', 'bob'], companheiro: ['fofoqueiro', 'sai'],
};

/** Monta uma coletiva (2 ou 3 perguntas) para o momento. */
export function makeConference(career: Career, moment: PressMoment, role: PressRole, subject: string, rng: Rng): PressConference | null {
  const x = context(career, role, subject);
  const bank = role === 'chefe' ? BOSS : DRIVER;
  const topics = MOMENT_TOPICS[moment][role];
  const questions: PressQuestion[] = [];
  const p = paddock(career);
  for (const t of topics) {
    if (questions.length >= 3) break;
    const gen = bank[t];
    if (!gen) continue;
    const q = gen(x, rng, 'ge');
    if (!q) continue;
    const portal = rng.pick(TOPIC_PORTALS[q.topic]);
    p.seq += 1;
    questions.push({ ...q, id: `q${p.seq}`, portal, journalist: journalist(rng, portal) });
  }
  if (questions.length < 1) return null;
  const who = role === 'chefe' ? `chefe da ${tn(career, x.team)}` : `${dn(subject)} (${tshort(career, x.team)})`;
  return {
    id: `c${career.year}-${p.seq}`, year: career.year, round: Math.max(0, career.round - 1), moment, role, subject, teamId: x.team,
    context: `${MOMENT_LABEL[moment]} com o ${who}.`, questions, answers: questions.map(() => null),
  };
}

/** Abre uma coletiva para o jogador. A anterior sem resposta conta como recusa (custo pequeno). */
export function openConference(career: Career, moment: PressMoment, role: PressRole = 'chefe', subject = 'chefe'): PressConference | null {
  const p = paddock(career);
  if (p.conference) skipConference(career);
  const rng = prng(career);
  const c = makeConference(career, moment, role, subject, rng);
  saveRng(career, rng);
  p.conference = c;
  return c;
}

/** Ignorar a imprensa aumenta a pressão e desgasta um pouco a imagem (nunca uma punição grande). */
export function skipConference(career: Career) {
  const p = paddock(career);
  const c = p.conference;
  if (!c) return;
  const answered = c.answers.some((a) => a !== null);
  if (!answered) {
    adjustMeter(career, 'pressure', 2);
    adjustRep(career, c.role === 'chefe' ? 'chefe' : `d:${c.subject}`, -1);
  }
  finishConference(career);
}

// ---------- Consequências ----------
function effectsOf(career: Career, conf: PressConference, q: PressQuestion, tone: AnswerTone): string[] {
  const fx: string[] = [];
  const add = (label: string, v: number) => { if (Math.abs(v) >= 0.1) fx.push(`${label} ${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace(/\.0$/, '')}`); };
  const x = context(career, conf.role, conf.subject);
  const bad = !x.doingWell || (x.last ? x.last.points === 0 : false);
  if (conf.role === 'chefe') {
    const d = q.driver;
    switch (tone) {
      case 'confianca':
        add('Confiança dos funcionários', adjustMeter(career, 'staff', 2)); add('Proprietários', adjustMeter(career, 'owners', 1.5));
        if (bad) add('Pressão da imprensa', adjustMeter(career, 'pressure', 1)); else add('Reputação do chefe', adjustRep(career, 'chefe', 1));
        add('Patrocinadores', adjustMeter(career, 'sponsors', 1)); break;
      case 'autocritica':
        add('Reputação do chefe', adjustRep(career, 'chefe', 1.5)); add('Pressão da imprensa', adjustMeter(career, 'pressure', -2));
        add('Proprietários', adjustMeter(career, 'owners', -1)); add('Confiança dos funcionários', adjustMeter(career, 'staff', 1)); break;
      case 'critica-piloto':
        if (d) add(`Moral de ${surname(d)}`, moraleDelta(career, d, -6));
        add('Reputação do chefe', adjustRep(career, 'chefe', -1)); add('Confiança dos funcionários', adjustMeter(career, 'staff', -1));
        add('Pressão da imprensa', adjustMeter(career, 'pressure', -1));
        if (d) { const mate = x.drivers.find((m) => m !== d); if (mate) add(`Moral de ${surname(mate)}`, moraleDelta(career, mate, 1)); }
        break;
      case 'defender-piloto':
        if (d) add(`Moral de ${surname(d)}`, moraleDelta(career, d, 5));
        add('Confiança dos funcionários', adjustMeter(career, 'staff', 1)); if (bad) add('Pressão da imprensa', adjustMeter(career, 'pressure', 1)); break;
      case 'evasiva':
        add('Pressão da imprensa', adjustMeter(career, 'pressure', 2)); add('Reputação do chefe', adjustRep(career, 'chefe', -0.5)); break;
      case 'circunstancias':
        add('Pressão da imprensa', adjustMeter(career, 'pressure', bad ? 1.5 : 0.5)); add('Expectativa da torcida', adjustMeter(career, 'fans', -1)); break;
      case 'provocar-rival':
        if (q.rival) {
          add(`Relação com a ${tshort(career, q.rival)}`, adjustRelation(career, `t:${q.rival}`, -6));
          const b = bumpRivalry(career, 'equipes', conf.teamId, q.rival, 12, 'Declarações provocativas na imprensa', `Chefe da ${tshort(career, conf.teamId)} provoca a ${tshort(career, q.rival)} em entrevista.`);
          if (b?.created) fx.push(`Nova rivalidade com a ${tshort(career, q.rival)}`);
        }
        add('Expectativa da torcida', adjustMeter(career, 'fans', 2)); add('Pressão da imprensa', adjustMeter(career, 'pressure', 2)); break;
      case 'elogiar-rival':
        if (q.rival) add(`Relação com a ${tshort(career, q.rival)}`, adjustRelation(career, `t:${q.rival}`, 4));
        add('Reputação do chefe', adjustRep(career, 'chefe', 1)); add('Expectativa da torcida', adjustMeter(career, 'fans', -1)); break;
      case 'prometer': {
        const st = standings(career);
        const pos = st.constructors.findIndex((c) => c.t === conf.teamId) + 1;
        const pts = st.constructors.find((c) => c.t === conf.teamId)?.pts ?? 0;
        const p = paddock(career);
        const kind = q.topic === 'objetivo' ? 'melhorar' : 'pontos';
        if (!p.promises.some((pr) => !pr.settled && pr.kind === kind)) {
          p.promises.push({ id: `pr${p.seq}`, year: career.year, round: career.round, teamId: conf.teamId, kind, baseline: kind === 'melhorar' ? Math.max(pos, x.objective + 1) : pts, dueRound: Math.min(career.calendar.length, career.round + 3) });
          fx.push('Promessa registrada (cobrada em 3 GPs)');
        }
        add('Proprietários', adjustMeter(career, 'owners', 2)); add('Patrocinadores', adjustMeter(career, 'sponsors', 1));
        add('Expectativa da torcida', adjustMeter(career, 'fans', 3)); add('Pressão da imprensa', adjustMeter(career, 'pressure', 1)); break;
      }
      case 'humildade':
        add('Pressão da imprensa', adjustMeter(career, 'pressure', -1)); add('Expectativa da torcida', adjustMeter(career, 'fans', -1)); add('Reputação do chefe', adjustRep(career, 'chefe', 0.5)); break;
      case 'ambicao':
        add('Expectativa da torcida', adjustMeter(career, 'fans', 3)); add('Patrocinadores', adjustMeter(career, 'sponsors', 2)); add('Pressão da imprensa', adjustMeter(career, 'pressure', 3)); break;
      case 'elogiar-equipe':
        add('Confiança dos funcionários', adjustMeter(career, 'staff', 3)); add('Reputação do chefe', adjustRep(career, 'chefe', 0.5)); break;
      case 'lealdade': {
        const s = career.teams[conf.teamId]?.engine;
        if (s) add(`Relação com a ${SUPPLIER_NAME[s]}`, adjustRelation(career, `e:${s}`, 5));
        add('Pressão da imprensa', adjustMeter(career, 'pressure', 1)); break;
      }
      case 'insatisfacao': {
        const s = career.teams[conf.teamId]?.engine;
        if (s) { add(`Relação com a ${SUPPLIER_NAME[s]}`, adjustRelation(career, `e:${s}`, -6)); adjustRep(career, `e:${s}`, -2); }
        add('Proprietários', adjustMeter(career, 'owners', -1)); add('Pressão da imprensa', adjustMeter(career, 'pressure', -1)); break;
      }
    }
  } else {
    const me = conf.subject;
    const key = `d:${me}`;
    const inMyTeam = conf.teamId === career.playerTeamId;
    switch (tone) {
      case 'confianca': add('Imagem pública', adjustRep(career, key, 1)); add('Moral', moraleDelta(career, me, 2)); break;
      case 'autocritica': add('Imagem pública', adjustRep(career, key, 1.5)); add('Moral', moraleDelta(career, me, -1)); break;
      case 'insatisfacao':
        add('Imagem pública', adjustRep(career, key, -1)); add('Moral', moraleDelta(career, me, -3));
        if (inMyTeam) add('Confiança dos funcionários', adjustMeter(career, 'staff', -2)); break;
      case 'circunstancias': add('Imagem pública', adjustRep(career, key, -0.5)); break;
      case 'elogiar-equipe': add('Moral', moraleDelta(career, me, 1)); if (inMyTeam) add('Confiança dos funcionários', adjustMeter(career, 'staff', 2)); break;
      case 'ambicao': add('Imagem pública', adjustRep(career, key, 2)); if (inMyTeam) add('Pressão da imprensa', adjustMeter(career, 'pressure', 1)); break;
      case 'humildade': add('Imagem pública', adjustRep(career, key, 0.5)); break;
      case 'lealdade': add('Imagem pública', adjustRep(career, key, 1)); add('Moral', moraleDelta(career, me, 2)); break;
      case 'evasiva': add('Imagem pública', adjustRep(career, key, -0.5)); break;
      case 'provocar-rival':
        if (q.driver) {
          const kind = career.drivers[q.driver]?.teamId === conf.teamId ? 'companheiros' : 'pilotos';
          const b = bumpRivalry(career, kind, me, q.driver, 12, 'Provocações na imprensa', `${surname(me)} provoca ${surname(q.driver)} em entrevista.`);
          if (b?.created) fx.push(`Nova rivalidade com ${surname(q.driver)}`);
          add(`Moral de ${surname(q.driver)}`, moraleDelta(career, q.driver, -2));
        }
        add('Imagem pública', adjustRep(career, key, 1)); break;
      case 'elogiar-rival':
        if (q.driver) { const r = findRivalry(career, me, q.driver); if (r) { r.intensity = Math.max(0, r.intensity - 6); fx.push(`Rivalidade com ${surname(q.driver)} −6`); } }
        add('Imagem pública', adjustRep(career, key, 1)); break;
      default: add('Imagem pública', adjustRep(career, key, 0.5));
    }
  }
  return fx;
}

/** Registra a resposta, aplica as consequências e fecha a coletiva quando todas foram respondidas. */
export function answerQuestion(career: Career, qIndex: number, optIndex: number): { ok: boolean; effects: string[]; msg?: string } {
  const p = paddock(career);
  const c = p.conference;
  if (!c) return { ok: false, effects: [], msg: 'Não há coletiva em andamento.' };
  const q = c.questions[qIndex];
  if (!q || c.answers[qIndex] !== null) return { ok: false, effects: [], msg: 'Pergunta inválida ou já respondida.' };
  const opt = q.options[optIndex];
  if (!opt) return { ok: false, effects: [], msg: 'Resposta inválida.' };
  c.answers[qIndex] = optIndex;
  const effects = effectsOf(career, c, q, opt.tone);
  c.effects = c.effects ?? c.questions.map(() => []);
  c.effects[qIndex] = effects;
  if (c.answers.every((a) => a !== null)) finishConference(career);
  return { ok: true, effects };
}

/** Fecha a coletiva: guarda no histórico e vira matéria (as respostas mais fortes viram manchete). */
function finishConference(career: Career) {
  const p = paddock(career);
  const c = p.conference;
  if (!c) return;
  p.conference = null;
  const fx = c.effects ?? [];
  const qa = c.questions.map((q, i) => {
    const a = c.answers[i];
    return a === null ? null : { portal: q.portal, q: q.text, a: q.options[a].text, tone: q.options[a].tone, effects: fx[i] ?? [], driver: q.driver, rival: q.rival };
  }).filter(Boolean) as InterviewRecord['qa'];
  if (!qa.length) return;
  const rec: InterviewRecord = { id: c.id, year: c.year, round: c.round, moment: c.moment, role: c.role, subject: c.subject, teamId: c.teamId, qa };
  p.interviews.unshift(rec);
  if (p.interviews.length > INTERVIEW_LIMIT) p.interviews.length = INTERVIEW_LIMIT;
  publishInterview(career, rec);
}

const STRONG: AnswerTone[] = ['critica-piloto', 'provocar-rival', 'insatisfacao', 'prometer', 'ambicao', 'defender-piloto'];

export function publishInterview(career: Career, rec: InterviewRecord) {
  const main = rec.qa.find((x) => STRONG.includes(x.tone)) ?? rec.qa[0];
  const who = rec.role === 'chefe' ? `Chefe da ${tshort(career, rec.teamId)}` : surname(rec.subject);
  const quote = main.a.replace(/\.$/, '');
  const hl: Partial<Record<AnswerTone, string>> = {
    'critica-piloto': `${who} cobra publicamente: “${quote}”`, 'provocar-rival': `${who} manda recado: “${quote}”`, insatisfacao: `${who} perde a paciência: “${quote}”`,
    prometer: `${who} promete: “${quote}”`, ambicao: `${who} não esconde a ambição: “${quote}”`, 'defender-piloto': `${who} sai em defesa do piloto: “${quote}”`,
  };
  const headline = hl[main.tone] ?? `${who}: “${quote}”`;
  const body = rec.qa.map((x) => `${PORTALS[x.portal].name} — “${x.q}”\nResposta: “${x.a}”`).join('\n\n');
  const drivers = [...(rec.role === 'piloto' ? [rec.subject] : []), ...rec.qa.map((x) => x.driver).filter((d): d is string => !!d)];
  const teams = [rec.teamId, ...rec.qa.map((x) => x.rival).filter((t): t is string => !!t)];
  publish(career, {
    portal: rec.ai ? 'sai' : main.portal === 'umbral' ? 'sai' : main.portal, kind: 'noticia', category: 'entrevistas', headline,
    sub: `${MOMENT_LABEL[rec.moment]}${rec.ai ? '' : ' · declaração exclusiva'}`, body, drivers, teams,
    importance: STRONG.includes(main.tone) ? 3 : 2, event: `entrevista-${rec.id}`,
  });
}

// ---------- Equipes da IA ----------
/**
 * Declarações das equipes da IA depois de cada GP: reagem ao resultado, defendem ou cobram pilotos,
 * comentam problemas dos rivais e alimentam rivalidades. Tom de acordo com a personalidade e a situação.
 */
export function aiVoices(career: Career, rng: Rng, opts: { winnerTeam?: string; slumps: string[]; incidents: [string, string][] }) {
  const p = paddock(career);
  let n = 0;
  const say = (teamId: string, role: 'chefe' | 'piloto', subject: string, moment: PressMoment, q: string, a: string, tone: AnswerTone, effects: string[] = []) => {
    if (n >= 2 || !teamId || !career.teams[teamId]) return;
    // a mesma equipe não repete o mesmo tipo de declaração em poucos GPs
    const round = Math.max(0, career.round - 1);
    if (p.interviews.slice(0, 15).some((r) => r.ai && r.teamId === teamId && r.subject === subject && r.qa[0]?.tone === tone && r.year === career.year && round - r.round < 5)) return;
    n++;
    p.seq += 1;
    const rec: InterviewRecord = { id: `ai${career.year}-${p.seq}`, year: career.year, round: Math.max(0, career.round - 1), moment, role, subject, teamId, ai: true, qa: [{ portal: 'sai', q, a, tone, effects, driver: role === 'piloto' ? subject : undefined }] };
    p.interviews.unshift(rec);
    if (p.interviews.length > INTERVIEW_LIMIT) p.interviews.length = INTERVIEW_LIMIT;
    publishInterview(career, rec);
  };
  const gp = career.results[career.results.length - 1]?.gp ?? '';
  if (opts.winnerTeam && opts.winnerTeam !== career.playerTeamId && rng.chance(0.6)) {
    const t = opts.winnerTeam;
    const ego = career.teams[t].prestige >= 80;
    say(t, 'chefe', 'chefe', 'vitoria', `O que essa vitória no ${gp} significa?`,
      ego ? rng.pick(['Significa que estamos onde sempre deveríamos estar: na frente.', 'Que os rivais podem ir se acostumando.', 'Mais uma. E não vamos parar por aqui.'])
        : rng.pick(['Significa que o trabalho silencioso da fábrica está dando resultado.', 'Essa é para cada pessoa que ficou até tarde na fábrica.', 'Não éramos favoritos. Hoje, fomos os melhores.']), ego ? 'ambicao' : 'elogiar-equipe');
  }
  for (const t of opts.slumps) {
    if (t === career.playerTeamId) continue;
    const team = career.teams[t];
    if (!team) continue;
    const ds = teamDrivers(career, t);
    const target = ds.sort((a, b) => (career.drivers[a].form ?? 0) - (career.drivers[b].form ?? 0))[0];
    const poor = team.balance < 0;
    if (target && (poor || personality(t).ego > 0.6)) {
      moraleDelta(career, target, -4);
      say(t, 'chefe', 'chefe', 'resultado-ruim', 'A equipe vive um momento ruim. De quem é a culpa?', rng.pick([`Todos precisam render mais, e o ${surname(target)} sabe disso.`, `O carro tem mais do que o ${surname(target)} está mostrando.`, `Esperamos uma reação do ${surname(target)}. Já.`]), 'critica-piloto', [`Moral de ${surname(target)} −4`]);
    } else if (target) {
      moraleDelta(career, target, 3);
      say(t, 'chefe', 'chefe', 'resultado-ruim', 'A equipe vive um momento ruim. Os pilotos estão sob pressão?', rng.pick([`O ${surname(target)} tem nosso apoio total. O problema é o carro, não ele.`, `Ninguém aqui vai jogar a culpa no ${surname(target)}.`, `O ${surname(target)} está fazendo milagre com o que entregamos.`]), 'defender-piloto', [`Moral de ${surname(target)} +3`]);
    }
  }
  for (const [a, b] of opts.incidents) {
    if (career.drivers[a]?.teamId === career.playerTeamId) continue;
    const r = findRivalry(career, a, b);
    if (!r || r.intensity < 20 || !rng.chance(0.6)) continue;
    const ego = personality(a).ego > 0.5;
    bumpRivalry(career, r.kind, a, b, ego ? 6 : -3, r.cause, ego ? `${surname(a)} culpa ${surname(b)} pelo toque.` : `${surname(a)} minimiza o toque com ${surname(b)}.`);
    say(career.drivers[a].teamId ?? '', 'piloto', a, 'pos-corrida', `O que aconteceu no toque com ${surname(b)}?`,
      ego ? `Ele não deixou espaço. Mais uma vez.` : 'Coisa de corrida. Vamos conversar e seguir em frente.', ego ? 'provocar-rival' : 'elogiar-rival');
  }
  // pilotos da IA muito insatisfeitos acabam falando
  for (const st of Object.values(career.drivers)) {
    if (!st.teamId || st.teamId === career.playerTeamId || st.morale > 28 || !rng.chance(0.25)) continue;
    say(st.teamId, 'piloto', st.id, 'pos-corrida', 'Você está feliz na equipe?', rng.pick(['Estou focado. Feliz é uma palavra forte.', 'Estou feliz com o carro. (pausa longa) Próxima pergunta.', 'Tenho contrato e vou cumprir. Por enquanto.']), 'insatisfacao');
    adjustRep(career, `t:${st.teamId}`, -1);
  }
  void DRIVERS;
}
