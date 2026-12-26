import { runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import type { Bot } from 'kidoku';
import { vi } from 'vitest';

export const LOADING = 'https://api.line.me/v2/bot/chat/loading/start';

let count = 0;

const customer = { type: 'user', userId: 'U1' };

function textEvent(text: string, source: object) {
  const id = `${++count}`.padStart(4, '0');

  return {
    type: 'message',
    mode: 'active',
    timestamp: Date.now(),
    webhookEventId: `event-${id}`,
    replyToken: `reply-${id}`,
    source,
    message: { type: 'text', id, text },
  };
}

export function mockLine(answer: typeof fetch = () => Promise.resolve(Response.json({}))) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(answer);
}

export function readAnswers(line: ReturnType<typeof mockLine>) {
  return line.mock.calls
    .filter(([url]) => url !== LOADING)
    .map(([, init]) =>
      JSON.parse(init?.body as string).messages.map(({ text }: { text: string }) => text),
    );
}

export function openChat<T>(
  bot: Bot<Env>,
  use: (chat: {
    say: (text: string, source?: object) => Promise<void>;
    alarm: () => Promise<void>;
  }) => Promise<T>,
) {
  return runInDurableObject(exports.Inbox.getByName('test'), (_, state) =>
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

      return use({
        alarm,
        async say(text, source = customer) {
          await inbox.receive(textEvent(text, source) as Parameters<typeof inbox.receive>[0]);
          await alarm();
        },
      });
    }),
  );
}
