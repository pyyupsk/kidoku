import { runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import type { Bot } from 'kidoku';
import { vi } from 'vitest';

export const LOADING = 'https://api.line.me/v2/bot/chat/loading/start';

let count = 0;

const customer = { type: 'user', userId: 'U1' };

function createEvent(source: object, content: object) {
  const id = `${++count}`.padStart(4, '0');

  return {
    mode: 'active',
    timestamp: Date.now(),
    webhookEventId: `event-${id}`,
    replyToken: `reply-${id}`,
    source,
    ...content,
  };
}

export function mockLine(answer: typeof fetch = () => Promise.resolve(Response.json({}))) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(answer);
}

export function readSent(line: ReturnType<typeof mockLine>) {
  return line.mock.calls
    .filter(([url, init]) => url !== LOADING && init?.body)
    .map(([, init]) => JSON.parse(init?.body as string));
}

type Part = { type: string; text?: string; contents?: Part[] };

export function readTexts(part: Part): string[] {
  return [
    ...(part.type === 'text' ? [part.text ?? ''] : []),
    ...(part.contents ?? []).flatMap(readTexts),
  ];
}

export function readAnswers(line: ReturnType<typeof mockLine>) {
  return readSent(line).map(({ messages }) => messages.map(({ text }: { text: string }) => text));
}

export function readButtons(line: ReturnType<typeof mockLine>) {
  const card = readSent(line)
    .flatMap(({ messages }) => messages)
    .findLast(({ type }) => type === 'flex');

  const [deny, allow] = card.contents.footer.contents;

  return [allow.action.data, deny.action.data] as [allow: string, deny: string];
}

export function openChat<T>(
  bot: Bot<Env>,
  use: (chat: {
    say: (text: string, source?: object) => Promise<void>;
    tap: (data: string, source?: object) => Promise<void>;
    alarm: () => Promise<void>;
    storage: DurableObjectStorage;
  }) => Promise<T>,
  id = 'U1',
) {
  return runInDurableObject(exports.Inbox.getByName(id), (_, state) =>
    // The block keeps out the alarms of the Worker, which owns this object.
    state.blockConcurrencyWhile(() => {
      const inbox = new bot.inbox(state, env);
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });

      async function alarm() {
        const time = await state.storage.getAlarm();
        vi.setSystemTime(Math.max(time ?? 0, Date.now()));
        await state.storage.deleteAlarm(); // the runtime does this before each alarm
        await inbox.alarm?.();
      }

      async function receive(event: object) {
        await inbox.receive(event as Parameters<typeof inbox.receive>[0]);
        await alarm();
      }

      return use({
        alarm,
        storage: state.storage,
        say: (text, source = customer) =>
          receive(
            createEvent(source, { type: 'message', message: { type: 'text', id: '1', text } }),
          ),
        tap: (data, source = customer) =>
          receive(createEvent(source, { type: 'postback', postback: { data } })),
      });
    }),
  );
}
