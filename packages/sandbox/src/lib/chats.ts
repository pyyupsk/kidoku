import { randomUUID } from 'node:crypto';

import type { readMessage } from '#utils/message';

export type ChatMessage = {
  chat: string;
  from: 'user' | 'bot' | 'error';
  time: number;
} & Pick<ReturnType<typeof readMessage>, 'text'> &
  Partial<ReturnType<typeof readMessage>>;

type Listener = (message: ChatMessage) => void;

// LINE promises that a reply token works for one minute.
const TOKEN_LIFE = 60_000;

export type Chats = ReturnType<typeof createChats>;

export function createChats() {
  const messages: ChatMessage[] = [];
  const listeners = new Set<Listener>();
  const tokens = new Map<string, { chat: string; until: number }>();

  return {
    add(message: Omit<ChatMessage, 'time'>) {
      const added = { ...message, time: Date.now() };
      messages.push(added);

      for (const listener of listeners) {
        listener(added);
      }
    },
    list: () => messages,
    watch(listener: Listener) {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
    createToken(chat: string) {
      const token = randomUUID();
      tokens.set(token, { chat, until: Date.now() + TOKEN_LIFE });

      return token;
    },
    // LINE takes a token once.
    takeToken(token: string) {
      const found = tokens.get(token);
      tokens.delete(token);

      return found && found.until > Date.now() ? found.chat : null;
    },
  };
}
