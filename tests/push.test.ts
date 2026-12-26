import { reset, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { Bot } from 'kidoku';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { mockLine, textEvent } from './support';

const PUSH = 'https://api.line.me/v2/bot/message/push';
const HOUR = 60 * 60 * 1000;

let logs: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  logs = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  await reset();
  vi.restoreAllMocks();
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

async function runAlarms(
  runs: number,
  { bot = new Bot<Env>(), age = HOUR, tries = 0, source = { type: 'user', userId: 'U1' } } = {},
) {
  const event = { ...textEvent('hi', source), timestamp: Date.now() - age };
  bot.text(() => 'late answer');

  return runInDurableObject(exports.Inbox.getByName('push'), async (_, state) => {
    const inbox = new bot.inbox(state, env);
    await state.storage.put('todo:1', { event, tries });

    for (let run = 0; run < runs; run++) {
      // oxlint-disable-next-line no-await-in-loop -- alarms never overlap
      await inbox.alarm?.();
    }

    return (await state.storage.list({ prefix: 'todo:' })).size;
  });
}

it.each([
  { source: { type: 'user', userId: 'U1' }, to: 'U1' },
  { source: { type: 'group', groupId: 'G1', userId: 'U1' }, to: 'G1' },
])('pushes to the $source.type when the reply token expires', async ({ source, to }) => {
  const line = mockExpired();

  expect(await runAlarms(1, { source })).toBe(0);
  expect(readPushes(line)).toEqual([
    { body: { to, messages: [{ type: 'text', text: 'late answer' }] }, key: expect.any(String) },
  ]);
  expect(logs).not.toHaveBeenCalled();
});

it('pushes again with the same key, so LINE shows it once', async () => {
  const statuses = [500, 409];
  const line = mockExpired(() => new Response(null, { status: statuses.shift() }));

  expect(await runAlarms(2)).toBe(0);

  const [first, second, ...rest] = readPushes(line);
  expect(first?.key).toMatch(/^[\da-f-]{36}$/);
  expect(second).toEqual(first);
  expect(rest).toEqual([]);
  expect(logs).toHaveBeenCalledOnce();
});

it('does not push when an earlier try already used a fresh token', async () => {
  const line = mockExpired();

  expect(await runAlarms(1, { age: 5000, tries: 1 })).toBe(0);
  expect(readPushes(line)).toEqual([]);
});

it('spends no push quota when push is off', async () => {
  const line = mockExpired();

  expect(await runAlarms(1, { bot: new Bot<Env>({ push: false }) })).toBe(0);
  expect(readPushes(line)).toEqual([]);
  expect(logs).toHaveBeenCalledOnce();
});
