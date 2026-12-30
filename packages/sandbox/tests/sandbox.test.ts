import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';

import { startBot } from './server';

let bot: Awaited<ReturnType<typeof startBot>>;

beforeAll(async () => {
  bot = await startBot();
});

afterAll(() => bot.stop());

afterEach(() => simulate('none'));

type Message = {
  chat: string;
  from: string;
  text: string;
  picture?: { url: string };
  card?: { footer: { contents: { action: object }[] } };
  quickReply?: { items: { action: object }[] };
};

type Call = { kind: string; chat?: string; status?: number; request?: object; response?: object };

function post(body: object, type = 'application/json') {
  return fetch(bot.findUrl('/sandbox/messages'), {
    method: 'POST',
    headers: { 'content-type': type },
    body: JSON.stringify(body),
  });
}

function simulate(problem: string) {
  return fetch(bot.findUrl('/sandbox/problem'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ problem }),
  });
}

// Opens the chats like the page does, which first gets all the earlier messages.
async function readStream() {
  const stop = new AbortController();
  const response = await fetch(bot.findUrl('/sandbox/events'), { signal: stop.signal });
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';

  while (!text.includes('event: ready')) {
    // oxlint-disable-next-line no-await-in-loop -- a stream has an order
    text += (await reader?.read())?.value ?? '';
  }

  stop.abort();

  const events = text
    .split('\n\n')
    .filter(Boolean)
    .map((event) => event.split('\ndata: '))
    .map(([name, data]) => ({ name: name?.slice(7), data: JSON.parse(data ?? '') as unknown }));
  const read = <T>(wanted: string) =>
    events.filter(({ name }) => name === wanted).map(({ data }) => data as T);
  const [people] = read<{ customer: string; group: string }>('people');

  return {
    customer: people?.customer ?? '',
    group: people?.group ?? '',
    messages: read<Message>('message'),
    calls: read<Call>('call'),
  };
}

async function readChat(chat?: string) {
  const { customer, messages } = await readStream();

  return messages.filter((message) => message.chat === (chat ?? customer));
}

function follow() {
  return fetch(bot.findUrl('/sandbox/follow'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
}

async function say(text: string) {
  const { customer } = await readStream();

  return post({ chat: customer, text });
}

async function tap(chat: string, action: object | undefined) {
  return post({ chat, action });
}

const waitForChat = (lines: string[], chat?: string) =>
  vi.waitFor(async () => {
    const messages = await readChat(chat);

    expect(messages.slice(-lines.length).map(({ from, text }) => `${from}: ${text}`)).toEqual(
      lines,
    );
  }, 5000);

it('shows the page', async () => {
  const response = await fetch(bot.findUrl('/sandbox'));

  expect(response.headers.get('content-type')).toContain('text/html');
  expect(await response.text()).toContain('/sandbox/page.js');
});

it('sends a message to the bot and shows the answer', async () => {
  expect((await say('ping')).status).toBe(204);
  await waitForChat(['user: ping', 'bot: pong']);
});

it('adds the bot as a friend, and says when it is not the first time', async () => {
  expect((await follow()).status).toBe(204);
  await waitForChat(['bot: Thanks for adding us!']);
  await follow();
  await waitForChat(['bot: Thanks for adding us!', 'bot: Thanks for adding us!']);

  const { calls } = await readStream();
  expect(calls.filter(({ kind }) => kind === 'follow').map(({ request }) => request)).toMatchObject(
    [false, true].map((isUnblocked) => ({ events: [{ type: 'follow', follow: { isUnblocked } }] })),
  );
});

it('sends a sticker and a location to the bot', async () => {
  const { customer } = await readStream();
  await post({
    chat: customer,
    message: { type: 'sticker', packageId: '446', stickerId: '1988' },
  });
  await waitForChat(['user: [sticker]', 'bot: Got 446/1988']);

  await post({
    chat: customer,
    message: {
      type: 'location',
      title: 'Shop',
      address: '1 Sample Road',
      latitude: 1.5,
      longitude: 2,
    },
  });
  await waitForChat(['user: Shop\n1 Sample Road', 'bot: Got 1.5, 2']);

  const { calls } = await readStream();
  expect(calls.findLast(({ kind }) => kind === 'text')?.request).toMatchObject({
    events: [{ type: 'message', message: { type: 'location', address: '1 Sample Road' } }],
  });
});

it('refuses a message that a customer cannot send', async () => {
  const { customer, messages } = await readStream();

  expect((await post({ chat: customer, message: { type: 'flex' } })).status).toBe(400);
  expect((await readStream()).messages).toHaveLength(messages.length);
});

async function sendImage(type: string, body: string) {
  const { customer } = await readStream();

  return fetch(bot.findUrl(`/sandbox/images?chat=${customer}`), {
    method: 'POST',
    headers: { 'content-type': type },
    body,
  });
}

it('sends an image, which the bot and the page can read', async () => {
  expect((await sendImage('image/png', 'pixels')).status).toBe(204);
  await waitForChat(['user: [image]', 'bot: Got image/png of 6 bytes']);

  const { messages, calls } = await readStream();
  const { url = '' } = messages.findLast(({ picture }) => picture)?.picture ?? {};
  const response = await fetch(bot.findUrl(url));
  expect(response.headers.get('content-type')).toBe('image/png');
  expect(await response.text()).toBe('pixels');
  expect(calls.findLast(({ kind }) => kind === 'content')).toMatchObject({
    status: 200,
    response: 'image/png, 6 bytes',
  });
});

// An SVG can run code in the page.
it.each(['image/svg+xml', 'text/plain'])('refuses a file of the type %s', async (type) => {
  expect((await sendImage(type, '<svg/>')).status).toBe(415);
});

it('shows each message of an answer', async () => {
  await say('menu');
  await waitForChat(['user: menu', 'bot: Today:', 'bot: [image]']);
});

it('shows a push to the customer, and not a push to another chat', async () => {
  await say('push');
  await waitForChat(['bot: for another group'], 'C-other');
  await waitForChat(['user: push', 'bot: pushed']);
});

it('answers a call that the bot makes itself', async () => {
  await say('name');
  await waitForChat(['user: name', 'bot: Customer']);
});

it('sends a tap on a quick reply to the bot', async () => {
  await say('order');
  await waitForChat(['user: order', 'bot: Which size?']);

  const last = (await readChat()).at(-1);
  await tap(last?.chat ?? '', last?.quickReply?.items[0]?.action);

  await waitForChat(['user: S', 'bot: Size S']);
});

it('shows buttons as a card', async () => {
  await say('contact');
  await waitForChat(['user: contact', 'bot: Contact us']);

  const last = (await readChat()).at(-1);

  expect(last?.card?.footer.contents[0]?.action).toEqual({
    type: 'uri',
    label: 'Call',
    uri: 'tel:021234567',
  });
});

it('lets the staff answer a card in their group', async () => {
  await say('person');
  await waitForChat(['user: person', 'bot: One moment, please. A person will answer you here.']);
  const card = (await readChat('C-staff')).at(-1);

  expect(card?.text).toBe('Customer: Wants to talk to a person');

  await tap('C-staff', card?.card?.footer.contents[1]?.action);
  await waitForChat(['bot: The bot answers this customer again.'], 'C-staff');

  await say('ping');
  await waitForChat(['user: ping', 'bot: pong']);
});

it('keeps each webhook and each call to LINE', async () => {
  await say('late');
  await waitForChat(['user: late', 'bot: LINE answered 400']);

  const { customer, calls } = await readStream();
  const [webhook, late, answer] = calls.slice(-3);

  expect(webhook).toMatchObject({
    kind: 'text',
    chat: customer,
    status: 200,
    request: { events: [{ message: { text: 'late' } }] },
  });
  expect(late).toMatchObject({
    kind: 'reply',
    status: 400,
    request: { replyToken: 'used' },
    response: { message: 'Invalid reply token' },
  });
  expect(answer).toMatchObject({ kind: 'reply', chat: customer, status: 200 });
});

it('has a group that the bot did not write to', async () => {
  const { group } = await readStream();
  await post({ chat: group, text: 'chat id' });

  await waitForChat(['user: chat id', `bot: ${group}`], group);
});

it('gives the page the code that draws a card', async () => {
  const response = await fetch(bot.findUrl('/sandbox/flex.js'));

  expect(response.headers.get('content-type')).toContain('text/javascript');
  expect(await response.text()).toContain('flex-message');
});

it('refuses a message from another website', async () => {
  const response = await post({ chat: 'C-staff', text: 'ping' }, 'text/plain');

  expect(response.status).toBe(415);
});

const waitForCall = (call: object) =>
  vi.waitFor(async () => {
    const { calls } = await readStream();

    expect(calls.at(-1)).toMatchObject(call);
  }, 14_000);

it('fails each call while LINE is down, and the bot answers later', async () => {
  await simulate('down');
  await say('ping');
  await waitForCall({ kind: 'reply', status: 500 });
  expect((await readChat()).at(-1)?.from).toBe('user');

  await simulate('none');
  await waitForChat(['user: ping', 'bot: pong']);
});

it('takes a message once when LINE answers too late', { timeout: 30_000 }, async () => {
  await simulate('slow');
  await say('ping');
  await waitForCall({ kind: 'reply', response: expect.stringContaining('stopped waiting') });

  await simulate('none');
  await waitForCall({ kind: 'reply', status: 400, response: { message: 'Invalid reply token' } });
  await waitForChat(['user: ping', 'bot: pong']);
});

it('refuses a push when the quota of the month is empty', async () => {
  await simulate('quota');
  await say('later');
  await waitForCall({
    kind: 'push',
    chat: 'C-other',
    status: 429,
    response: { message: 'You have reached your monthly limit.' },
  });

  await say('ping');
  await waitForChat(['user: later', 'user: ping', 'bot: pong']);
});

it('sends each webhook twice with the same id', async () => {
  await simulate('twice');
  await say('ping');
  await waitForChat(['user: ping', 'bot: pong']);

  type Webhook = { events: { webhookEventId: string; deliveryContext: object }[] };
  const { calls } = await readStream();
  const [first, second] = calls
    .filter(({ kind }) => kind === 'text')
    .slice(-2)
    .map(({ request }) => (request as Webhook).events[0]);

  expect(second).toEqual({ ...first, deliveryContext: { isRedelivery: true } });
});

it('takes a push with the same retry key once', async () => {
  await say('again');
  await waitForChat(['user: again', 'bot: LINE answered 200, 409']);
  expect((await readChat('C-again')).map(({ text }) => text)).toEqual(['once']);
});

it('does not know another problem', async () => {
  expect((await simulate('toString')).status).toBe(400);
});

const reason = (index: number) => ({
  message: 'The request body has 1 error(s)',
  details: [{ property: `messages[${index}].text`, message: 'Length must be between 0 and 5000' }],
});

it('refuses a message as LINE does and shows nothing of it', async () => {
  await say('long');

  await vi.waitFor(async () => {
    const { customer, calls } = await readStream();

    expect(calls).toContainEqual(
      expect.objectContaining({ kind: 'reply', chat: customer, status: 400, response: reason(1) }),
    );
    expect(calls).toContainEqual(
      expect.objectContaining({ kind: 'push', chat: 'C-other', status: 400, response: reason(0) }),
    );
  }, 5000);

  const { messages } = await readStream();
  expect(messages.some(({ text }) => text === 'fine' || text.length > 5000)).toBe(false);
});
