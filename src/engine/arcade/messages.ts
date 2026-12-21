// Mensagens da sessão (avisos da equipe e da direção de prova), sem repetições desnecessárias:
// cada mensagem tem uma chave e só volta a aparecer depois de um intervalo.

export type MessageKind = 'info' | 'warn' | 'crit' | 'good';

export interface Message {
  t: number;
  kind: MessageKind;
  text: string;
  key: string;
}

export interface Feed {
  list: Message[];
  last: Record<string, number>;
}

export const newFeed = (): Feed => ({ list: [], last: {} });

/** Publica uma mensagem se a mesma chave não apareceu nos últimos `cooldown` segundos. */
export function post(feed: Feed, t: number, kind: MessageKind, text: string, key = text, cooldown = 20) {
  const prev = feed.last[key];
  if (prev !== undefined && t - prev < cooldown) return false;
  feed.last[key] = t;
  feed.list.push({ t, kind, text, key });
  if (feed.list.length > 60) feed.list.splice(0, feed.list.length - 60);
  return true;
}

/** Mensagens recentes (para o HUD). */
export const recent = (feed: Feed, now: number, secs = 8) => feed.list.filter((m) => now - m.t <= secs);
