import { runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { vi } from 'vitest';

import type { Bot } from '#bot';

const encoder = new TextEncoder();

async function sign(body: string) {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const secret = encoder.encode(env.LINE_CHANNEL_SECRET);
  const key = await crypto.subtle.importKey('raw', secret, algorithm, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(body));

  return new Uint8Array(signature).toBase64();
}

const customer = { type: 'user', userId: 'U1' };

export function textEvent(text: string, source: object = customer) {
  return {
    type: 'message',
    mode: 'active',
    timestamp: Date.now(),
    webhookEventId: `event-${text}`,
    replyToken: `reply-${text}`,
    source,
    message: { type: 'text', id: '1', text },
  };
}

export async function send(events: object[], signature?: string) {
  const body = JSON.stringify({ destination: 'bot', events });

  return exports.default.fetch('https://bot.example/webhook', {
    method: 'POST',
    headers: { 'x-line-signature': signature ?? (await sign(body)) },
    body,
  });
}

export function mockLine(answer: typeof fetch = () => Promise.resolve(Response.json({}))) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(answer);
}

export function readSent(line: ReturnType<typeof mockLine>) {
  return line.mock.calls
    .filter(([, init]) => init?.body)
    .map(([, init]) => JSON.parse(init?.body as string));
}

export function mockLogs() {
  return vi.spyOn(console, 'error').mockImplementation(() => {});
}

export function openInbox<T>(
  bot: Bot<Env>,
  use: (inbox: {
    receive(event: object): Promise<void>;
    alarm(): Promise<void>;
    storage: DurableObjectStorage;
  }) => Promise<T>,
) {
  return runInDurableObject(exports.Inbox.getByName('test'), (_, state) =>
    // The block keeps out the alarms of the example bot, which owns this object.
    state.blockConcurrencyWhile(() => {
      const inbox = new bot.inbox(state, env);
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });

      return use({
        receive: (event) => inbox.receive(event as Parameters<typeof inbox.receive>[0]),
        alarm: async () => {
          const time = await state.storage.getAlarm();
          vi.setSystemTime(Math.max(time ?? 0, Date.now()));
          await state.storage.deleteAlarm(); // the runtime does this before each alarm
          await inbox.alarm?.();
        },
        storage: state.storage,
      });
    }),
  );
}

export function countWaiting(chat: string) {
  return runInDurableObject(
    exports.Inbox.getByName(chat),
    async (_, state) => (await state.storage.list({ prefix: 'todo:' })).size,
  );
}
