import { expect, it, vi } from 'vitest';

import { Bot } from '#bot';

import { countWaiting, mockLine, mockLogs, openInbox, readSent, send, textEvent } from './support';

it('sends the same answer again without asking the handler again', async () => {
  mockLogs();
  const line = mockLine();
  line.mockImplementationOnce(async () => new Response('down', { status: 500 }));
  let asked = 0;
  const bot = new Bot<Env>().text(() => `answer ${++asked}`);

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    await inbox.alarm();
    await inbox.alarm();
  });

  expect(readSent(line).map(({ messages }) => messages[0].text)).toEqual(['answer 1', 'answer 1']);
});

it('says in the first text of the log why an answer failed', async () => {
  const log = mockLogs();
  mockLine();
  const bot = new Bot<Env>().text(() => {
    throw new Error('no quota left');
  });

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    await inbox.alarm();
  });

  // Cloudflare shows only the stack of an error, without its message.
  expect(log.mock.calls[0]?.[0]).toBe(
    'kidoku: try 1 to answer event-hi failed. Error: no quota left',
  );
});

it('waits twice as long after each failed try', async () => {
  mockLogs();
  mockLine(async () => new Response('down', { status: 500 }));
  const waits: number[] = [];

  await openInbox(new Bot<Env>().text('hi', 'hello'), async (inbox) => {
    await inbox.receive(textEvent('hi'));

    for (let tries = 0; tries < 4; tries++) {
      // oxlint-disable-next-line no-await-in-loop -- alarms never overlap
      await inbox.alarm();
      // oxlint-disable-next-line no-await-in-loop -- reads the alarm of this try
      waits.push(((await inbox.storage.getAlarm()) ?? 0) - Date.now());
    }
  });

  expect(waits).toEqual([1000, 2000, 4000, 8000]);
});

it('keeps every waiting message when a busy chat writes while LINE is down', async () => {
  mockLogs();
  mockLine(async () => new Response('down', { status: 500 }));

  await openInbox(
    new Bot<Env>().text(() => 'hello'),
    async (inbox) => {
      for (let message = 10; message < 30; message++) {
        // oxlint-disable-next-line no-await-in-loop -- the messages come one by one
        await inbox.receive(textEvent(`${message}`));
        // oxlint-disable-next-line no-await-in-loop -- alarms never overlap
        await inbox.alarm();
      }
    },
  );

  expect(await countWaiting('test')).toBe(20);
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

  await vi.waitFor(() => expect(line).toHaveBeenCalledTimes(2), { timeout: 3000 });
  await vi.waitFor(() => expect(line).toHaveBeenCalledTimes(3), { timeout: 3000 });
  expect(readSent(line).map(({ replyToken }) => replyToken)).toEqual([
    'reply-first',
    'reply-second',
    'reply-first',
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
