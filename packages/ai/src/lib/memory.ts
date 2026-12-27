import type { Context } from 'kidoku';

export type Turn = { role: 'user' | 'assistant'; content: string };

type Chat = Pick<Context<unknown>['chat'], 'get' | 'set'>;

export const DAY = 24 * 60;

const KEY = 'ai:turns';

const read = async (chat: Chat) => (await chat.get<Turn[]>(KEY)) ?? [];

// The last messages of each chat, which the agent sees again.
export function createMemory({ messages, minutes }: { messages: number; minutes: number }) {
  return {
    read,
    // Reads the memory again, because the chat of the staff can change it while the agent works.
    async add(chat: Chat, ...added: Turn[]) {
      const turns = [...(await read(chat)), ...added];
      const last = turns.slice(Math.max(0, turns.length - messages));

      // Some models want the user to speak first.
      await chat.set(KEY, last[0]?.role === 'assistant' ? last.slice(1) : last, {
        minutes,
      });
    },
  };
}
