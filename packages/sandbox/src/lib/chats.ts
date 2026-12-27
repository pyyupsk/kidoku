import { randomUUID } from 'node:crypto';

import type { Call } from '#utils/call';
import type { ChatMessage } from '#utils/message';

type Entry = { name: 'message'; data: ChatMessage } | { name: 'call'; data: Call };

type Listener = (entry: Entry) => void;

// LINE promises that a reply token works for one minute.
const TOKEN_LIFE = 60_000;

export type Chats = ReturnType<typeof createChats>;

export function createChats() {
  const entries: Entry[] = [];
  const listeners = new Set<Listener>();
  const tokens = new Map<string, { chat: string; until: number }>();

  function addEntry(entry: Entry) {
    entries.push(entry);

    for (const listener of listeners) {
      listener(entry);
    }
  }

  return {
    add: (message: Omit<ChatMessage, 'time'>) =>
      addEntry({ name: 'message', data: { ...message, time: Date.now() } }),
    addCall: (call: Omit<Call, 'id'>) =>
      addEntry({ name: 'call', data: { ...call, id: entries.length } }),
    list: () => entries,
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
    dropToken: (token: string) => tokens.delete(token),
    readToken(token: string) {
      const found = tokens.get(token);

      return found && found.until > Date.now() ? found.chat : null;
    },
  };
}
