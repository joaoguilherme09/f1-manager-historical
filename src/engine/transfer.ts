// ===== Mercado de transferências: pilotos com contrato em outras equipes =====
// O valor de mercado de um piloto sob contrato reflete talento, pontuação (temporada atual
// e anterior), idade, tempo restante de contrato e o fato de ele NÃO estar livre: a equipe
// dona do contrato só o libera mediante uma taxa de transferência negociada.
import { DRIVERS } from '../data/drivers';
import { news, playerTeam, standings } from './career';
import { contractTeam, driverAge, ratingsOf, teamDrivers } from './people';
import { clamp, round1 } from './rng';
import type { Career, TransferTalk } from './types';

export interface ValuePart { label: string; v: string; hint?: string }

export interface MarketValue {
  /** true quando nenhuma taxa é necessária (contrato termina antes da transferência). */
  free: boolean;
  value: number; // valor de mercado / taxa de referência (M US$)
  yearsLeft: number; // temporadas de contrato que a equipe estaria cedendo
  pts: number;
  pos: number | null;
  racesDone: number;
  prev?: { pts: number; pos: number };
  parts: ValuePart[];
}

function seasonPerf(career: Career, id: string) {
  const st = standings(career);
  const idx = st.drivers.findIndex((d) => d.d === id);
  const leader = st.drivers[0]?.pts ?? 0;
  const row = idx >= 0 ? st.drivers[idx] : null;
  const racesDone = career.results.length;
  const prevSum = career.history.find((h) => h.year === career.year - 1);
  const pIdx = prevSum ? prevSum.drivers.findIndex((d) => d.d === id) : -1;
  const prev = prevSum && pIdx >= 0 ? { pts: prevSum.drivers[pIdx].pts, pos: pIdx + 1, share: prevSum.drivers[pIdx].pts / Math.max(1, prevSum.drivers[0].pts) } : undefined;
  return {
    pts: row?.pts ?? 0,
    pos: row && racesDone ? idx + 1 : null,
    share: row && leader > 0 ? row.pts / leader : 0,
    racesDone,
    prev,
    teamLeader: (() => {
      if (!row) return false;
      const mate = st.drivers.find((d) => d.t === row.t && d.d !== id);
      return !mate || row.pts > mate.pts;
    })(),
  };
}

export function marketValue(career: Career, id: string, when: 'now' | 'next'): MarketValue {
  const st = career.drivers[id];
  const r = ratingsOf(career, id);
  const perf = seasonPerf(career, id);
  const total = Math.max(1, career.calendar.length);
  const seasonLeft = 1 - perf.racesDone / total;
  const yearsLeft = round1(when === 'now' ? st.contractEnd - career.year + seasonLeft : st.contractEnd - career.year);

  // Desempenho: mistura a temporada atual (peso cresce com as corridas) e a anterior.
  // Sem histórico (início de carreira), usa o nível técnico como estimativa.
  const w = perf.racesDone / total;
  const prior = perf.prev?.share ?? clamp((r.overall - 72) / 24, 0, 1) * 0.8;
  const share = perf.racesDone ? perf.share * w + prior * (1 - w) : prior;

  const talent = Math.pow(clamp((r.overall - 62) / 33, 0, 1), 2) * 18;
  const results = Math.pow(clamp(share, 0, 1), 1.3) * 12;
  const age = driverAge(id, career.year);
  const ageMult = age <= 24 ? 1.15 : age <= 30 ? 1 : age <= 34 ? 0.85 : 0.65;
  const contractMult = clamp(0.5 + 0.25 * yearsLeft, 0.5, 1.4);
  const lockMult = 1.25; // prêmio por não estar livre no mercado
  const keyMult = perf.teamLeader && perf.racesDone ? 1.1 : 1;
  const midMult = when === 'now' && perf.racesDone > 0 && seasonLeft > 0 ? 1.1 : 1; // perder o piloto no meio do ano
  const residual = st.salary * Math.max(0, yearsLeft) * 0.1;
  const free = !contractTeam(st) || (when === 'next' && st.contractEnd <= career.year);
  const value = free ? 0 : round1(Math.max(0.8, (talent + results) * ageMult * contractMult * lockMult * keyMult * midMult + residual));

  const pct = (m: number) => `${m >= 1 ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)}%`;
  const parts: ValuePart[] = [
    { label: 'Talento', v: `US$ ${talent.toFixed(1)} mi`, hint: `geral ${r.overall.toFixed(0)}` },
    { label: 'Pontuação', v: `US$ ${results.toFixed(1)} mi`, hint: `${Math.round(share * 100)}% dos pontos do líder` },
    { label: 'Idade', v: pct(ageMult), hint: `${age} anos` },
    { label: 'Contrato restante', v: pct(contractMult), hint: `${yearsLeft.toFixed(1)} temporada(s)` },
    { label: 'Sob contrato (não está livre)', v: pct(lockMult) },
  ];
  if (keyMult > 1) parts.push({ label: 'Primeiro piloto da equipe', v: pct(keyMult) });
  if (midMult > 1) parts.push({ label: 'Saída no meio da temporada', v: pct(midMult) });
  if (residual >= 0.1) parts.push({ label: 'Salários restantes', v: `US$ ${residual.toFixed(1)} mi` });

  return { free, value, yearsLeft, pts: perf.pts, pos: perf.pos, racesDone: perf.racesDone, prev: perf.prev && { pts: perf.prev.pts, pos: perf.prev.pos }, parts };
}

// Ruído determinístico por piloto/equipe/ano: cada equipe tem seu "preço" escondido.
function noise(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}

/** Valor mínimo (escondido) que a equipe dona do contrato aceita. */
export function teamReservePrice(career: Career, id: string, when: 'now' | 'next') {
  const st = career.drivers[id];
  const mv = marketValue(career, id, when);
  const owner = contractTeam(st);
  if (mv.free || !owner) return 0;
  const team = career.teams[owner];
  let k = 0.92 + noise(`${id}|${owner}|${career.year}`) * 0.25;
  const order = standings(career).constructors.map((x) => x.t);
  const gap = Math.abs(order.indexOf(owner) - order.indexOf(career.playerTeamId));
  if (career.results.length && gap <= 1) k += 0.12; // não querem fortalecer um rival direto
  if (team.balance < 8) k -= 0.12; // equipe com caixa apertado aceita vender mais barato
  if (st.teamId && teamDrivers(career, st.teamId).length <= 1) k += 0.1;
  if (career.difficulty === 'dificil') k += 0.08;
  if (career.difficulty === 'facil') k -= 0.08;
  return round1(mv.value * clamp(k, 0.75, 1.5));
}

const START_PATIENCE = (c: Career) => (c.difficulty === 'facil' ? 5 : c.difficulty === 'dificil' ? 3 : 4);

/** Retorna (criando se necessário) a negociação ativa com a equipe do piloto. */
export function getTalk(career: Career, id: string, when: 'now' | 'next'): TransferTalk | null {
  const st = career.drivers[id];
  const owner = contractTeam(st);
  if (!owner || owner === career.playerTeamId) return null;
  if (marketValue(career, id, when).free) return null;
  const cur = career.talks?.[id];
  const reserve = teamReservePrice(career, id, when);
  if (cur && cur.year === career.year && cur.teamId === owner) {
    if (cur.when !== when) return { ...cur, when, ask: round1(reserve * 1.2), agreed: undefined, agreedRound: undefined, log: [] };
    // acordo de um GP anterior expirou: a pedida volta a valer
    const expired = cur.agreed != null && cur.agreedRound !== career.round;
    // após bons resultados, a pedida nunca fica abaixo do novo mínimo
    return { ...cur, ask: Math.max(cur.ask, reserve), ...(expired ? { agreed: undefined, agreedRound: undefined } : {}) };
  }
  return { driverId: id, teamId: owner, year: career.year, when, patience: START_PATIENCE(career), ask: round1(reserve * 1.2), log: [] };
}

export function hasAgreedFee(career: Career, id: string, when: 'now' | 'next') {
  const t = career.talks?.[id];
  const st = career.drivers[id];
  return !!t && t.agreed != null && t.year === career.year && t.when === when && t.teamId === contractTeam(st) && t.agreedRound === career.round ? t.agreed : null;
}

function save(career: Career, t: TransferTalk) {
  career.talks = { ...(career.talks ?? {}), [t.driverId]: t };
}

export interface TalkResult { ok: boolean; agreed: boolean; msg: string }

/** Envia uma oferta de transferência (ou aceita a pedida, se fee === ask) à equipe do piloto. */
export function offerTransfer(career: Career, id: string, fee: number, when: 'now' | 'next'): TalkResult {
  const t = getTalk(career, id, when);
  const name = DRIVERS[id].name;
  if (!t) return { ok: false, agreed: false, msg: `${name} não precisa de taxa de transferência.` };
  const team = career.teams[t.teamId];
  if (t.closed) return { ok: false, agreed: false, msg: `A ${team.name} encerrou as conversas sobre ${name} nesta temporada.` };
  if (t.agreed != null && t.agreedRound === career.round) return { ok: false, agreed: true, msg: 'Já existe um acordo fechado.' };
  if (fee > playerTeam(career).balance) return { ok: false, agreed: false, msg: `Seu saldo (US$ ${playerTeam(career).balance.toFixed(1)} mi) não cobre essa oferta.` };
  fee = round1(fee);
  const reserve = teamReservePrice(career, id, when);
  t.log = [...t.log, { by: 'you', fee, text: `Oferta de US$ ${fee.toFixed(1)} mi` }];

  const closeDeal = (v: number, text: string) => {
    t.agreed = v; t.agreedRound = career.round; t.ask = v;
    t.log = [...t.log, { by: 'team', fee: v, text }];
    save(career, t);
    news(career, 'market', `${team.name} aceita negociar ${name} com a ${playerTeam(career).name} por US$ ${v.toFixed(1)} mi.`);
    return { ok: true, agreed: true, msg: text };
  };

  if (fee >= t.ask - 0.05) return closeDeal(t.ask, `Pedida aceita: US$ ${t.ask.toFixed(1)} mi. Agora acerte o salário com o piloto.`);
  if (fee >= reserve) return closeDeal(fee, `A ${team.name} aceitou US$ ${fee.toFixed(1)} mi. Agora acerte o salário com o piloto.`);
  // última rodada: oferta muito próxima do mínimo fecha negócio
  if (t.patience <= 1 && fee >= reserve * 0.96) return closeDeal(fee, `Depois de muita conversa, a ${team.name} aceitou US$ ${fee.toFixed(1)} mi.`);

  const ratio = fee / Math.max(0.1, reserve);
  t.patience -= ratio < 0.5 ? 2 : 1;
  if (t.patience <= 0) {
    t.closed = true;
    const text = `A ${team.name} se irritou e encerrou as conversas sobre ${name} até o fim de ${career.year}.`;
    t.log = [...t.log, { by: 'team', fee: 0, text }];
    save(career, t);
    return { ok: true, agreed: false, msg: text };
  }
  // contraproposta: aproxima a pedida da oferta, sem nunca ficar abaixo do mínimo
  const step = ratio < 0.5 ? 0.1 : ratio < 0.8 ? 0.25 : 0.4;
  t.ask = round1(Math.max(reserve, t.ask - (t.ask - fee) * step));
  const text = ratio < 0.5
    ? `Oferta considerada ofensiva. ${name} é peça-chave do projeto; a pedida segue em US$ ${t.ask.toFixed(1)} mi.`
    : `Contraproposta da ${team.name}: US$ ${t.ask.toFixed(1)} mi.`;
  t.log = [...t.log, { by: 'team', fee: t.ask, text }];
  save(career, t);
  return { ok: true, agreed: false, msg: text };
}

/** Apaga negociações de temporadas passadas (chamado na virada de ano). */
export function clearOldTalks(career: Career) {
  if (!career.talks) return;
  for (const [k, t] of Object.entries(career.talks)) if (t.year !== career.year) delete career.talks[k];
}
