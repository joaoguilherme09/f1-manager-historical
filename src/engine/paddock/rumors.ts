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

// ---------- Geração (a cada GP) ----------
export function rumorTick(career: Career, rng: Rng) {
  const Y = career.year;
  const n = career.calendar.length;
  const done = career.round; // etapas disputadas
  const frac = done / Math.max(1, n);
  const p = paddock(career);
  let fresh = 0;
  const can = () => fresh < 2;
  const go = (x: NewRumor) => { if (can() && startRumor(career, x, rng)) fresh++; };

  // A. negociações registradas no mercado da IA (proposta, contraproposta, recusa)
  for (const m of (career.marketFeed ?? []).slice(0, 8)) {
    if (m.year !== Y || m.round < done - 2 || !['proposta', 'contraproposta', 'recusada'].includes(m.outcome)) continue;
    const st = career.drivers[m.driverId];
    if (!st || st.nextTeamId === m.teamId || st.teamId === m.teamId || rumorByKey(career, `pb:${m.driverId}:${m.teamId}:${Y}`)) continue;
    go({
      topic: 'transferencia', level: m.outcome === 'recusada' ? 3 : 4, key: `tr:${m.driverId}:${m.teamId}:${Y}`, deadline: Y,
      headline: `${surname(m.driverId)} na mira da ${tshort(career, m.teamId)}?`,
      text: `a ${tshort(career, m.teamId)} conversa com ${dn(m.driverId)} sobre ${Y + 1}.`, drivers: [m.driverId], teams: [m.teamId, ...(contractTeam(st) ? [contractTeam(st)!] : [])],
    });
  }
  // B. piloto forte em fim de contrato numa equipe fraca
  if (frac >= 0.3 && Y < LAST_YEAR) {
    const order = career.teamOrder;
    for (const st of Object.values(career.drivers)) {
      if (!st.teamId || st.contractEnd > Y || st.nextTeamId) continue;
      const pos = order.indexOf(st.teamId) + 1;
      if (pos < order.length / 2 || ratingsOf(career, st.id).overall < 84) continue;
      if (rng.chance(0.25)) go({
        topic: 'transferencia', level: 1, key: `out:${st.id}:${Y}`, deadline: Y, drivers: [st.id], teams: [st.teamId],
        headline: `${surname(st.id)} pode deixar a ${tshort(career, st.teamId)} ao fim do ano`,
        text: `${dn(st.id)} estaria cansado de brigar no meio do pelotão e avalia o futuro após ${Y}, quando termina o contrato com a ${tshort(career, st.teamId)}.`,
      });
    }
  }
  // C. veteranos e a aposentadoria
  if (frac >= 0.5) {
    for (const st of Object.values(career.drivers)) {
      if (!st.teamId || st.contractEnd > Y) continue;
      const age = driverAge(st.id, Y);
      const ends = !isEligible(DRIVERS[st.id], Y + 1);
      if (age < 35 && !ends) continue;
      if (ends || rng.chance(0.3)) go({
        topic: 'aposentadoria', level: ends ? 3 : 1, key: `ret:${st.id}:${Y}`, deadline: Y, drivers: [st.id], teams: [st.teamId],
        headline: `${surname(st.id)} pensa em pendurar o capacete`,
        text: `${dn(st.id)}, aos ${age} anos, avalia encerrar a carreira ao fim de ${Y}.`,
      });
    }
  }
  // D. equipes sem motor garantido para o ano seguinte
  if (frac >= 0.25 && Y < LAST_YEAR) {
    const open = career.teamOrder.filter((t) => career.teams[t] && !contractFor(career, t, Y + 1) && !career.teams[t].works);
    if (open.length && rng.chance(0.35)) {
      const t = rng.pick(open);
      go({
        topic: 'motor', level: 2, key: `eng:${t}:${Y}`, deadline: Y, drivers: [], teams: [t],
        headline: `${tshort(career, t)} estuda trocar de motor`,
        text: `a ${tshort(career, t)} ainda não garantiu fornecedor para ${Y + 1} e conversa com outras fabricantes além da ${SUPPLIER_NAME[career.teams[t].engine]}.`,
      });
    }
  }
  // E. candidaturas de novas equipes
  for (const b of career.grid?.bids ?? []) {
    if (b.stage === 'interesse' && b.year === Y) go({
      topic: b.kind === 'fabricante' || b.kind === 'motores' ? 'fabricante' : b.kind === 'investidores' ? 'investidores' : 'nova-equipe', level: 2,
      key: `bid:${b.id}`, deadline: b.debutYear, drivers: [], teams: b.targetTeamId ? [b.targetTeamId] : [],
      headline: `${b.company} sonda vaga na Fórmula 1`, text: `${b.company} conversa com a organização sobre uma equipe própria${b.targetTeamId ? ` ou a compra da ${tshort(career, b.targetTeamId)}` : ''}.`,
    });
  }
  // F. equipes com as contas no vermelho
  for (const t of Object.values(career.teams)) {
    if (t.balance < -10 && !career.grid?.forSale[t.id] && rng.chance(0.3)) go({
      topic: 'financas', level: 2, key: `sale:${t.id}:${Y}`, deadline: Y, drivers: [], teams: [t.id],
      headline: `${t.short} pode ser colocada à venda`, text: `os sócios da ${t.name} estariam abertos a ouvir propostas de investidores.`,
    });
  }
  // G. o cargo do chefe (jogador)
  if (frac >= 0.4 && career.board.satisfaction < 35 && career.difficulty !== 'facil') go({
    topic: 'demissao', level: career.board.satisfaction < 25 ? 3 : 2, key: `boss:${Y}`, deadline: Y, drivers: [], teams: [career.playerTeamId],
    headline: `Chefe da ${tshort(career, career.playerTeamId)} pode deixar a escuderia após mais uma temporada de sofrimento`,
    text: `a diretoria da ${tshort(career, career.playerTeamId)} estaria insatisfeita e já discute o comando da equipe para ${Y + 1}.`,
  });
  // H. pilotos insatisfeitos (moral muito baixa)
  for (const st of Object.values(career.drivers)) {
    if (!st.teamId || st.morale > 30 || done < 3) continue;
    if (rng.chance(0.2)) go({
      topic: 'insatisfacao', level: 2, key: `mood:${st.id}:${Y}`, deadline: Y, drivers: [st.id], teams: [st.teamId],
      headline: `${surname(st.id)} diz estar feliz com o carro, mas a expressão facial entrega o contrário`,
      text: `${dn(st.id)} estaria insatisfeito com o momento na ${tshort(career, st.teamId)}.`,
    });
  }
  // I. disputa interna entre companheiros
  for (const r of activeRivalries(career)) {
    if (r.kind !== 'companheiros' || r.intensity < 50) continue;
    const t = career.drivers[r.a]?.teamId ?? '';
    go({
      topic: 'disputa', level: 3, key: `feud:${r.id}:${Y}`, deadline: Y, drivers: [r.a, r.b], teams: t ? [t] : [],
      headline: `Clima pesado na garagem: ${surname(r.a)} e ${surname(r.b)} mal se falam`, text: `a relação entre ${dn(r.a)} e ${dn(r.b)} se deteriorou e a equipe tenta contornar.`,
    });
  }
  // L. discussão do regulamento da temporada seguinte (registro histórico)
  const nextRegs = getRegs(Y + 1);
  if (nextRegs?.notes.length && done === Math.ceil(n * 0.4)) go({
    topic: 'regulamento', level: 3, key: `reg:${Y}`, deadline: Y, drivers: [], teams: [],
    headline: `Equipes discutem as regras de ${Y + 1}`, text: `a pauta da próxima reunião inclui: ${nextRegs.notes[0].toLowerCase()}.`,
  });
  // K. propostas rivais pelos pilotos do jogador: confidenciais até vazarem
  for (const b of career.rivalBids ?? []) {
    const key = `pb:${b.driverId}:${b.teamId}:${b.year}`;
    const existing = rumorByKey(career, key);
    if (rumorByKey(career, `tr:${b.driverId}:${b.teamId}:${b.year}`)) continue; // o mercado já falou nisso
    if (!existing) startRumor(career, {
      topic: 'transferencia', level: 4, key, deadline: Y, drivers: [b.driverId], teams: [b.teamId, career.playerTeamId], secret: true,
      headline: `${tshort(career, b.teamId)} faz proposta a ${surname(b.driverId)}`, text: `a ${tshort(career, b.teamId)} ofereceu contrato a ${dn(b.driverId)} para ${Y + 1}.`,
    }, rng);
    else if (existing.status === 'segredo' && rng.chance(0.3)) {
      existing.status = 'ativo';
      publishRumor(career, existing, `Vazou: ${tshort(career, b.teamId)} quer ${surname(b.driverId)}`);
    }
  }
  void p;
}

// ---------- Evolução e resolução ----------
/** Atualiza rumores ativos a partir dos fatos (a cada GP e nas transições). */
export function settleRumors(career: Career, phase: 'gp' | 'fim' | 'inicio') {
  const Y = career.year;
  const n = career.calendar.length;
  for (const r of paddock(career).rumors) {
    if (r.status !== 'ativo' && r.status !== 'segredo') continue;
    const [kind, a, b] = r.key.split(':');
    const st = a ? career.drivers[a] : undefined;
    switch (kind) {
      case 'bid': settleBid(career, r, a); break;
      case 'tr': case 'pb': {
        if (!st) break;
        if (st.nextTeamId === b || (phase !== 'inicio' && st.teamId === b)) { resolveRumor(career, r, 'confirmado', `${dn(a)} acertou com a ${tshort(career, b)}`); break; }
        if (st.nextTeamId && st.nextTeamId !== b) { resolveRumor(career, r, 'desmentido', `${dn(a)} fechou com a ${tshort(career, st.nextTeamId)}`); break; }
        if (phase === 'inicio' && r.deadline < Y) {
          if (st.teamId === b) resolveRumor(career, r, 'confirmado', `${dn(a)} é piloto da ${tshort(career, b)} em ${Y}`);
          else resolveRumor(career, r, 'desmentido', `${dn(a)} não foi para a ${tshort(career, b)}`);
          break;
        }
        if (kind === 'pb' && !(career.rivalBids ?? []).some((x) => x.driverId === a && x.teamId === b) && phase === 'gp') {
          resolveRumor(career, r, 'desmentido', `${dn(a)} renovou e fica na equipe`);
          break;
        }
        if (phase === 'gp' && r.level < 5 && career.round >= n * 0.6) raise(career, r, (r.level + 1) as RumorLevel);
        break;
      }
      case 'out': {
        if (!st) break;
        const team = r.teams[0];
        if (st.nextTeamId && st.nextTeamId !== team) resolveRumor(career, r, 'confirmado', `${dn(a)} deixa a ${tshort(career, team)} rumo à ${tshort(career, st.nextTeamId)}`);
        else if (contractTeam(st) === team && st.contractEnd > Number(b)) resolveRumor(career, r, 'desmentido', `${dn(a)} renovou com a ${tshort(career, team)}`);
        else if (phase === 'inicio' && r.deadline < Y) {
          if (st.teamId !== team) resolveRumor(career, r, 'confirmado', `${dn(a)} não está mais na ${tshort(career, team)}`);
          else resolveRumor(career, r, 'desmentido', `${dn(a)} segue na ${tshort(career, team)}`);
        }
        break;
      }
      case 'ret': {
        if (!st || phase !== 'inicio' || r.deadline >= Y) break;
        if (!st.teamId && !st.reserveOf) resolveRumor(career, r, 'confirmado', `${dn(a)} se aposentou`);
        else resolveRumor(career, r, 'desmentido', `${dn(a)} segue no grid em ${Y}`);
        break;
      }
      case 'eng': {
        const t = a;
        const k = engineContracts(career).find((x) => x.teamId === t && x.signedYear === Number(b) && x.origin !== 'historico');
        if (k) {
          const cur = career.teams[t]?.engine;
          if (k.supplier !== cur) resolveRumor(career, r, 'confirmado', `${tshort(career, t)} terá motores ${SUPPLIER_NAME[k.supplier]}`);
          else resolveRumor(career, r, 'desmentido', `${tshort(career, t)} renovou com a ${SUPPLIER_NAME[k.supplier]}`);
        } else if (phase === 'inicio' && r.deadline < Y) resolveRumor(career, r, 'abandonado', `${tshort(career, t)} seguiu com o fornecedor definido`);
        break;
      }
      case 'sale': {
        if (career.grid?.forSale[a]) resolveRumor(career, r, 'confirmado', `${tshort(career, a)} foi colocada à venda`);
        else if (phase === 'inicio' && r.deadline < Y) resolveRumor(career, r, 'desmentido', `${tshort(career, a)} não foi vendida`);
        break;
      }
      case 'boss': {
        if (phase === 'fim') {
          if (career.phase === 'jobMarket' && career.pendingMessage?.includes('substituí')) resolveRumor(career, r, 'confirmado', `a diretoria trocou o comando da ${tshort(career, r.teams[0])}`);
          else resolveRumor(career, r, 'desmentido', `o chefe da ${tshort(career, r.teams[0])} segue no cargo`);
        }
        break;
      }
      case 'mood': {
        if (!st) break;
        const team = r.teams[0];
        if (st.morale >= 55) resolveRumor(career, r, 'desmentido', `${dn(a)} recuperou a confiança na ${tshort(career, team)}`);
        else if ((st.nextTeamId && st.nextTeamId !== team) || (st.teamId && st.teamId !== team)) resolveRumor(career, r, 'confirmado', `${dn(a)} vai deixar a ${tshort(career, team)}`);
        else if (phase === 'inicio') resolveRumor(career, r, 'abandonado', `a insatisfação de ${dn(a)} esfriou com a virada da temporada`);
        break;
      }
      case 'feud': {
        const riv = paddock(career).rivalries.find((x) => x.id === r.key.slice(5, r.key.lastIndexOf(':')));
        if (!riv || !riv.active) resolveRumor(career, r, 'abandonado', `${dn(r.drivers[0])} e ${dn(r.drivers[1])} baixaram a temperatura`);
        else if (riv.intensity >= 75) resolveRumor(career, r, 'confirmado', `a equipe admite o clima tenso entre ${dn(riv.a)} e ${dn(riv.b)}`);
        else if (phase === 'inicio') resolveRumor(career, r, 'abandonado', `nova temporada, paz entre ${dn(r.drivers[0])} e ${dn(r.drivers[1])} (por enquanto)`);
        break;
      }
      case 'tech': {
        if (phase === 'inicio' || career.round - r.round > 4) resolveRumor(career, r, 'abandonado', `nenhuma equipe protestou e o pacote da ${tshort(career, a)} segue legal`);
        break;
      }
      case 'reg': {
        if (phase === 'fim' || career.round >= Math.ceil(n * 0.6)) resolveRumor(career, r, 'confirmado', `o regulamento de ${Number(a) + 1} foi aprovado`);
        break;
      }
      default: break;
    }
  }
}

function settleBid(career: Career, r: Rumor, bidId: string) {
  const b = career.grid?.bids.find((x) => x.id === r.key.slice(4) || x.id === bidId);
  if (!b) return;
  if (b.stage === 'candidatura') raise(career, r, 4);
  else if (b.stage === 'aprovada' || b.stage === 'estreou') resolveRumor(career, r, 'confirmado', `${b.company} foi aprovada e entra com a ${b.teamName}`);
  else if (b.stage === 'rejeitada') resolveRumor(career, r, 'desmentido', `a candidatura da ${b.company} foi rejeitada`);
  else if (b.stage === 'adiada') resolveRumor(career, r, 'adiado', `a entrada da ${b.company} foi adiada`);
  else if (b.stage === 'retirada') resolveRumor(career, r, 'abandonado', `${b.company} desistiu`);
}

/** Rumor técnico após um salto grande de desempenho (sempre de baixa confiabilidade). */
export function techRumor(career: Career, teamId: string, rng: Rng) {
  startRumor(career, {
    topic: 'tecnologia', level: 1, key: `tech:${teamId}:${career.year}:${career.round}`, deadline: career.year, drivers: [], teams: [teamId],
    headline: `${tshort(career, teamId)} esconde um truque? Rivais desconfiam do novo pacote`, text: `rivais suspeitam de uma solução técnica engenhosa no carro da ${tshort(career, teamId)}.`,
  }, rng);
}
