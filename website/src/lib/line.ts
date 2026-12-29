import type { Call } from '@repo/packages/sandbox/src/shared/call.ts';
import type { CardMessage } from '@repo/packages/sandbox/src/shared/card.ts';
import {
  type ChatMessage,
  type Content,
  type LineMessage,
  readMessage,
} from '@repo/packages/sandbox/src/shared/message.ts';
import type { Problem } from '@repo/packages/sandbox/src/shared/problem.ts';

import { answer } from '#lib/bot.ts';

export type Entry =
  | { name: 'message'; data: ChatMessage }
  | { name: 'call'; data: Call }
  | { name: 'problem'; data: { problem: Problem } };

type Todo = { chat: string; messages: LineMessage[]; token: string; key: string; born: number };

const TOKEN_LIFE = 60_000;
const MAX_TRIES = 17;

const KINDS = { postback: 'tap', follow: 'follow' } as const;

const wait = (time: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, time);
  });

function createEvent(chat: string, content: Content, replyToken: string) {
  const isEvent = content.type === 'follow' || content.type === 'postback';
  const { type, ...rest } = content;
  const message = { id: String(Date.now()), ...content };

  return {
    mode: 'active',
    timestamp: Date.now(),
    webhookEventId: crypto.randomUUID(),
    deliveryContext: { isRedelivery: false },
    source: chat.startsWith('U')
      ? { type: 'user', userId: chat }
      : { type: 'group', groupId: chat },
    replyToken,
    ...(isEvent
      ? { type, [type]: rest }
      : { type: 'message', message: type === 'message' ? { ...message, type: 'text' } : message }),
  };
}

// Acts as LINE and as the bot, with the same calls and waits as the real ones.
export function createLine(readCard: () => CardMessage, onEntry: (entry: Entry) => void) {
  const taken = new Set<string>();
  let problem: Problem = 'none';
  let id = 0;

  const add = (message: Omit<ChatMessage, 'time'>) =>
    onEntry({ name: 'message', data: { ...message, time: Date.now() } });

  function addCall(call: Omit<Call, 'id'>) {
    id += 1;
    onEntry({ name: 'call', data: { ...call, id } });
  }

  function refuse(kind: 'reply' | 'push', { token, key, born }: Todo) {
    if (problem === 'down') {
      return { status: 500, response: { message: 'Internal server error' } };
    }

    if (kind === 'reply' && (taken.has(token) || Date.now() - born > TOKEN_LIFE)) {
      return { status: 400, response: { message: 'Invalid reply token' } };
    }

    if (kind === 'push' && taken.has(key)) {
      return { status: 409, response: { message: 'The retry key is already accepted' } };
    }

    return kind === 'push' && problem === 'quota'
      ? { status: 429, response: { message: 'You have reached your monthly limit.' } }
      : undefined;
  }

  // Returns the status, or `undefined` when the bot stopped waiting.
  async function post(kind: 'reply' | 'push', todo: Todo) {
    const { chat, messages, token, key } = todo;
    const target = kind === 'reply' ? { replyToken: token } : { to: chat };
    const path = `POST /v2/bot/message/${kind}`;
    const call = { kind, chat, path, time: Date.now(), request: { ...target, messages } };
    const refusal = refuse(kind, todo);

    if (refusal) {
      addCall({ ...call, ...refusal });

      return refusal.status;
    }

    taken.add(kind === 'reply' ? token : key);

    for (const message of messages) {
      add({ chat, from: 'bot', ...readMessage(message) });
    }

    if (problem === 'slow') {
      await wait(10_000);
      const response = 'Your bot stopped waiting. LINE was about to answer 200.';
      addCall({ ...call, arrived: true, response });

      return undefined;
    }

    addCall({ ...call, arrived: true, status: 200, response: {} });

    return 200;
  }

  async function deliver(todo: Todo, tries = 1): Promise<void> {
    let status = await post('reply', todo);

    if (status === 400) {
      // A fresh token that fails on a later try was already used.
      status = Date.now() - todo.born < TOKEN_LIFE ? 200 : await post('push', todo);
    }

    if (status !== 200 && status !== 409 && tries < MAX_TRIES) {
      await wait(1000 * 2 ** (tries - 1));
      await deliver(todo, tries + 1);
    }
  }

  return {
    add,
    setProblem(next: Problem) {
      problem = next;
      onEntry({ name: 'problem', data: { problem } });
    },
    async receive(chat: string, content: Content) {
      const token = crypto.randomUUID();
      const event = createEvent(chat, content, token);
      const kind = content.type in KINDS ? KINDS[content.type as keyof typeof KINDS] : 'text';
      const again = { ...event, deliveryContext: { isRedelivery: true } };

      for (const sent of problem === 'twice' ? [event, again] : [event]) {
        const request = { destination: 'U-sandbox', events: [sent] };
        const time = Date.now();
        addCall({ kind, chat, path: 'POST /webhook', time, status: 200, request, response: '' });
      }

      await wait(40);
      const messages = [answer(content, readCard())];
      await deliver({ chat, messages, token, key: crypto.randomUUID(), born: event.timestamp });
    },
  };
}
