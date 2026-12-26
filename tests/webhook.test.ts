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

function countWaiting(chat: string) {
  return runInDurableObject(
    exports.Inbox.getByName(chat),
    async (_, state) => (await state.storage.list({ prefix: 'todo:' })).size,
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
  expect(await countWaiting('U1')).toBe(0);
  expect(line).not.toHaveBeenCalled();
});

it('stores the message until LINE takes the answer', async () => {
  const { promise, resolve } = Promise.withResolvers<Response>();
  const line = mockLine(() => promise);

  const response = await send([textEvent('slow')]);

  expect(response.status).toBe(200);
  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  expect(await countWaiting('U1')).toBe(1);

  resolve(Response.json({}));

  await vi.waitFor(async () => expect(await countWaiting('U1')).toBe(0));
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
  expect(await countWaiting(chat)).toBe(1);

  resolve(Response.json({}));

  await vi.waitFor(async () => expect(await countWaiting(chat)).toBe(0));
});

it('ignores events it has no answer for', async () => {
  const line = mockLine();
  const { replyToken: _, ...standby } = textEvent('standby', { type: 'user', userId: 'U2' });

  const response = await send([standby, { type: 'unfollow' }]);

  expect(response.status).toBe(200);
  expect(await countWaiting('U2')).toBe(0);
  expect(line).not.toHaveBeenCalled();
});

it.each([
  { text: 'ping', answer: 'pong' },
  { text: ' Ping ', answer: 'pong' },
  { text: 'ping me', answer: 'You said: ping me' },
])('answers "$text" with "$answer"', async ({ text, answer }) => {
  const line = mockLine();

  await send([textEvent(text, { type: 'user', userId: `customer-${text}` })]);

  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  expect(readSent(line)[0].messages).toEqual([{ type: 'text', text: answer }]);
});

const customer = { type: 'user', userId: 'customer' };

function tapEvent(data: string) {
  const { message: _, ...event } = textEvent(data, customer);

  return { ...event, type: 'postback', postback: { data } };
}

async function readAnswer(event: object) {
  const line = mockLine();

  await send([event]);

  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());

  return readSent(line)[0].messages;
}

it('greets a new friend', async () => {
  const { message: _, ...event } = textEvent('follow', customer);

  expect(await readAnswer({ ...event, type: 'follow' })).toEqual([
    { type: 'text', text: 'ขอบคุณที่เพิ่มเพื่อนครับ' },
  ]);
});

it('sends a list as separate messages', async () => {
  expect(await readAnswer(textEvent('เมนู', customer))).toEqual([
    { type: 'text', text: 'เมนูวันนี้ครับ' },
    {
      type: 'image',
      originalContentUrl: 'https://example.com/menu.jpg',
      previewImageUrl: 'https://example.com/menu.jpg',
    },
  ]);
});

it('stays quiet when the answer is null', async () => {
  const line = mockLine();

  await send([textEvent('ขอบคุณ', { type: 'user', userId: 'quiet' })]);

  await vi.waitFor(async () => expect(await countWaiting('quiet')).toBe(0));
  expect(line).not.toHaveBeenCalled();
});

it('opens links from buttons', async () => {
  const [message] = await readAnswer(textEvent('ติดต่อ', customer));

  expect(message).toMatchObject({ type: 'template', altText: 'ติดต่อร้าน' });
  expect(message.template).toEqual({
    type: 'buttons',
    text: 'ติดต่อร้าน',
    actions: [
      { type: 'uri', label: 'โทร', uri: 'tel:021234567' },
      { type: 'uri', label: 'เว็บ', uri: 'https://example.com' },
    ],
  });
});

it.each(['เสื้อ ดำ', 'เสื้อ/กางเกง', 'เสื้อ 50%'])('takes an order for "%s"', async (item) => {
  const [question] = await readAnswer(textEvent(`สั่ง ${item}`, customer));
  const [, medium] = question.quickReply.items;

  expect(question.text).toBe(`${item} ไซซ์ไหนครับ`);
  expect(medium.action).toMatchObject({ type: 'postback', label: 'M', displayText: 'M' });

  vi.restoreAllMocks();

  expect(await readAnswer(tapEvent(medium.action.data))).toEqual([
    { type: 'text', text: `รับ ${item} ไซซ์ M แล้วครับ` },
  ]);
});

it.each([
  { message: { type: 'sticker', id: '7' }, answer: 'น่ารักครับ' },
  { message: { type: 'image', id: '8' }, answer: 'ได้รับรูป 8 แล้วครับ' },
])('answers a message of type $message.type', async ({ message, answer }) => {
  const event = { ...textEvent(message.type, customer), message };

  expect(await readAnswer(event)).toEqual([{ type: 'text', text: answer }]);
});

it.each([
  { userId: 'U-staff', answer: 'วันนี้ขายได้ 12 ตัว' },
  { userId: 'customer', answer: 'เฉพาะพนักงานครับ' },
])('tells $userId "$answer"', async ({ userId, answer }) => {
  expect(await readAnswer(textEvent('ยอดขาย', { type: 'user', userId }))).toEqual([
    { type: 'text', text: answer },
  ]);
});

it('answers once when LINE repeats an event', async () => {
  const line = mockLine();
  const event = textEvent('again', { type: 'user', userId: 'repeat' });

  await send([event, event]);
  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  await vi.waitFor(async () => expect(await countWaiting('repeat')).toBe(0));

  const response = await send([{ ...event, deliveryContext: { isRedelivery: true } }]);
  await send([textEvent('later', { type: 'user', userId: 'repeat' })]);
  await vi.waitFor(() => expect(readSent(line).at(-1).replyToken).toBe('reply-later'));

  expect(response.status).toBe(200);
  expect(line).toHaveBeenCalledTimes(2);
});
