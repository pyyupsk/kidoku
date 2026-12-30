import { beforeEach, expect, it } from 'vitest';

import { Bot } from '#bot';

import { countWaiting, mockLine, mockLogs, openInbox, textEvent } from './support';

const PUSH = 'https://api.line.me/v2/bot/message/push';

let logs: ReturnType<typeof mockLogs>;

beforeEach(() => {
  logs = mockLogs();
});

function mockExpired(push: () => Response = () => Response.json({})) {
  return mockLine(async (url) =>
    url === PUSH ? push() : Response.json({ message: 'Invalid reply token' }, { status: 400 }),
  );
}

function readPushes(line: ReturnType<typeof mockLine>) {
  return line.mock.calls
    .filter(([url]) => url === PUSH)
    .map(([, init]) => ({
      body: JSON.parse(init?.body as string),
      key: new Headers(init?.headers).get('x-line-retry-key'),
    }));
}

function answer(
  tries: number,
  { bot = new Bot<Env>(), age = 61_000, source = { type: 'user', userId: 'U1' } } = {},
) {
  bot.text(() => 'late answer');

  return openInbox(bot, async (inbox) => {
    await inbox.receive({ ...textEvent('hi', source), timestamp: Date.now() - age });

    for (let run = 0; run < tries; run++) {
      // oxlint-disable-next-line no-await-in-loop -- alarms never overlap
      await inbox.alarm();
    }
  });
}

it.each([
  { source: { type: 'user', userId: 'U1' }, to: 'U1' },
  { source: { type: 'group', groupId: 'G1', userId: 'U1' }, to: 'G1' },
])('pushes to the $source.type when the reply token expires', async ({ source, to }) => {
  const line = mockExpired();

  await answer(1, { source });

  expect(readPushes(line)).toEqual([
    { body: { to, messages: [{ type: 'text', text: 'late answer' }] }, key: expect.any(String) },
  ]);
  expect(await countWaiting('test')).toBe(0);
  expect(logs).not.toHaveBeenCalled();
});

it('pushes again with the same key, so LINE shows it once', async () => {
  const statuses = [500, 409];
  const line = mockExpired(() => new Response(null, { status: statuses.shift() }));

  await answer(2);

  const [first, second, ...rest] = readPushes(line);
  expect(first?.key).toMatch(/^[\da-f-]{36}$/);
  expect(second).toEqual(first);
  expect(rest).toEqual([]);
  expect(await countWaiting('test')).toBe(0);
  expect(logs).toHaveBeenCalledOnce();
});

it('does not push when an earlier try already used a fresh token', async () => {
  const line = mockExpired();
  line.mockRejectedValueOnce(new Error('LINE took the reply, but the network failed'));

  await answer(2, { age: 5000 });

  expect(line).toHaveBeenCalledTimes(2);
  expect(readPushes(line)).toEqual([]);
  expect(await countWaiting('test')).toBe(0);
});

it('pushes when LINE refuses a fresh token on the first try', async () => {
  const line = mockExpired();

  await answer(1, { age: 5000 });

  expect(readPushes(line)).toHaveLength(1);
});

it('spends no push quota when push is off', async () => {
  const line = mockExpired();

  await answer(1, { bot: new Bot<Env>({ push: false }) });

  expect(readPushes(line)).toEqual([]);
  expect(await countWaiting('test')).toBe(0);
  expect(logs).toHaveBeenCalledOnce();
});

it('keeps the order of many pushes', async () => {
  const line = mockLine();
  const texts = Array.from({ length: 12 }, (_, index) => `push ${index}`);
  const bot = new Bot<Env>().text(({ push }) => {
    texts.forEach((text) => push('C-staff', text));

    return null;
  });

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    await inbox.alarm();
    await inbox.alarm();
  });

  expect(readPushes(line).map(({ body }) => body.messages[0].text)).toEqual(texts);
});
