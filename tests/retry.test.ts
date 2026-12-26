import { reset, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { Bot } from 'kidoku';
import { afterEach, expect, it, vi } from 'vitest';

import { countWaiting, mockLine, readSent, send, textEvent } from './support';

afterEach(async () => {
  await reset();
  vi.restoreAllMocks();
});

function mockLogs() {
  return vi.spyOn(console, 'error').mockImplementation(() => {});
}

it('sends the same answer again without asking the handler again', async () => {
  mockLogs();
  const line = mockLine();
  line.mockImplementationOnce(async () => new Response('down', { status: 500 }));
  let asked = 0;
  const bot = new Bot<Env>().text(() => `answer ${++asked}`);

  await runInDurableObject(exports.Inbox.getByName('same-answer'), async (_, state) => {
    const inbox = new bot.inbox(state, env);
    await state.storage.put('todo:1', { event: textEvent('hi'), tries: 0 });
    await inbox.alarm?.();
    await inbox.alarm?.();
  });

  expect(readSent(line).map(({ messages }) => messages[0].text)).toEqual(['answer 1', 'answer 1']);
});

it.each([
  { name: 'LINE is down', fail: async () => new Response('down', { status: 500 }) },
  { name: 'LINE is busy', fail: async () => new Response('busy', { status: 429 }) },
  { name: 'the network fails', fail: () => Promise.reject(new Error('no network')) },
])('answers by itself after $name', async ({ name, fail }) => {
  const logs = mockLogs();
  const line = mockLine();
  line.mockImplementationOnce(fail);
  const customer = { type: 'user', userId: name };

  await send([textEvent('hello', customer)]);

  await vi.waitFor(() => expect(line).toHaveBeenCalledTimes(2), { timeout: 3000 });
  await vi.waitFor(async () => expect(await countWaiting(name)).toBe(0));
  expect(logs).toHaveBeenCalledOnce();
});

it('answers a new message without waiting for the retry', async () => {
  mockLogs();
  const line = mockLine();
  line.mockImplementationOnce(async () => new Response('down', { status: 500 }));
  const customer = { type: 'user', userId: 'impatient' };

  await send([textEvent('first', customer)]);
  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  await send([textEvent('second', customer)]);

  await vi.waitFor(() => expect(line).toHaveBeenCalledTimes(3), { timeout: 500 });
  expect(readSent(line).map(({ replyToken }) => replyToken)).toEqual([
    'reply-first',
    'reply-first',
    'reply-second',
  ]);
});

it('logs why LINE refuses a message and stops', async () => {
  const logs = mockLogs();
  const line = mockLine(async () => new Response('text is too long', { status: 400 }));

  await send([textEvent('refused', { type: 'user', userId: 'refused' })]);

  await vi.waitFor(() => expect(logs).toHaveBeenCalledOnce());
  await vi.waitFor(async () => expect(await countWaiting('refused')).toBe(0));
  expect(line).toHaveBeenCalledOnce();
  expect(String(logs.mock.calls[0])).toContain('text is too long');
});
