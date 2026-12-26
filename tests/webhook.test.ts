import { runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';

const encoder = new TextEncoder();

async function sign(body: string) {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const secret = encoder.encode(env.LINE_CHANNEL_SECRET);
  const key = await crypto.subtle.importKey('raw', secret, algorithm, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(body));

  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

function textEvent(text: string, source: object = { type: 'user', userId: 'U1' }) {
  return {
    type: 'message',
    mode: 'active',
    webhookEventId: `event-${text}`,
    replyToken: `reply-${text}`,
    source,
    message: { type: 'text', id: '1', text },
  };
}

async function send(events: object[], signature?: string) {
  const body = JSON.stringify({ destination: 'bot', events });

  return exports.default.fetch('https://bot.example/webhook', {
    method: 'POST',
    headers: { 'x-line-signature': signature ?? (await sign(body)) },
    body,
  });
}

function mockLine(answer: () => Promise<Response> = async () => Response.json({})) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(answer);
}

function readSent(line: ReturnType<typeof mockLine>) {
  return line.mock.calls.map(([, init]) => JSON.parse(init?.body as string));
}

function countStored(chat: string) {
  return runInDurableObject(
    exports.Inbox.getByName(chat),
    async (_, state) => (await state.storage.list()).size,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

it('answers a text message', async () => {
  const line = mockLine();

  const response = await send([textEvent('hello')]);

  expect(response.status).toBe(200);
  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  expect(line).toHaveBeenCalledWith(
    'https://api.line.me/v2/bot/message/reply',
    expect.objectContaining({
      method: 'POST',
      headers: { authorization: 'Bearer token', 'content-type': 'application/json' },
    }),
  );
  expect(readSent(line)).toEqual([
    { replyToken: 'reply-hello', messages: [{ type: 'text', text: 'You said: hello' }] },
  ]);
});

it.each(['', 'AAAA', 'not base64!'])('rejects the signature "%s"', async (signature) => {
  const line = mockLine();

  const response = await send([textEvent('forged')], signature);

  expect(response.status).toBe(401);
  expect(await countStored('U1')).toBe(0);
  expect(line).not.toHaveBeenCalled();
});

it('stores the message until LINE takes the answer', async () => {
  const { promise, resolve } = Promise.withResolvers<Response>();
  const line = mockLine(() => promise);

  const response = await send([textEvent('slow')]);

  expect(response.status).toBe(200);
  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  expect(await countStored('U1')).toBe(1);

  resolve(Response.json({}));

  await vi.waitFor(async () => expect(await countStored('U1')).toBe(0));
});

it('answers the next message when one answer fails', async () => {
  const line = mockLine();
  line.mockResolvedValueOnce(new Response('expired', { status: 400 }));

  await send([textEvent('1-fails'), textEvent('2-works')]);

  await vi.waitFor(() =>
    expect(readSent(line)).toContainEqual(expect.objectContaining({ replyToken: 'reply-2-works' })),
  );
});

it.each([
  { chat: 'G1', source: { type: 'group', groupId: 'G1', userId: 'U1' } },
  { chat: 'R1', source: { type: 'room', roomId: 'R1', userId: 'U1' } },
])('keeps the $source.type apart from the private chat', async ({ chat, source }) => {
  const { promise, resolve } = Promise.withResolvers<Response>();
  const line = mockLine(() => promise);

  await send([textEvent('hi', source)]);

  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  expect(await countStored(chat)).toBe(1);

  resolve(Response.json({}));

  await vi.waitFor(async () => expect(await countStored(chat)).toBe(0));
});

it('ignores events it has no answer for', async () => {
  const line = mockLine();
  const { replyToken: _, ...standby } = textEvent('standby', { type: 'user', userId: 'U2' });

  const response = await send([standby, { type: 'follow', replyToken: 'r' }]);

  expect(response.status).toBe(200);
  expect(await countStored('U2')).toBe(0);
  expect(line).not.toHaveBeenCalled();
});

it.each([
  { text: 'ping', answer: 'pong' },
  { text: ' Ping ', answer: 'pong' },
  { text: 'สั่ง เสื้อ ดำ', answer: 'รับ เสื้อ ดำ แล้วครับ' },
  { text: 'ping me', answer: 'You said: ping me' },
])('answers "$text" with "$answer"', async ({ text, answer }) => {
  const line = mockLine();

  await send([textEvent(text, { type: 'user', userId: `customer-${text}` })]);

  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  expect(readSent(line)[0].messages).toEqual([{ type: 'text', text: answer }]);
});
