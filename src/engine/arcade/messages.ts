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
