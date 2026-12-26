import { runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { vi } from 'vitest';

const encoder = new TextEncoder();

async function sign(body: string) {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const secret = encoder.encode(env.LINE_CHANNEL_SECRET);
  const key = await crypto.subtle.importKey('raw', secret, algorithm, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(body));

  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

export function textEvent(text: string, source: object = { type: 'user', userId: 'U1' }) {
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

export function mockLine(answer: typeof fetch = async () => Response.json({})) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(answer);
}

export function readSent(line: ReturnType<typeof mockLine>) {
  return line.mock.calls.map(([, init]) => JSON.parse(init?.body as string));
}

export function countWaiting(chat: string) {
  return runInDurableObject(
    exports.Inbox.getByName(chat),
    async (_, state) => (await state.storage.list({ prefix: 'todo:' })).size,
  );
}
