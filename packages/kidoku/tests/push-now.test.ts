import { expect, it, vi } from 'vitest';

import { Bot } from '#bot';

import { mockLine, mockLogs, openInbox, readSent, textEvent } from './support';

function readKeys(line: ReturnType<typeof mockLine>) {
  return line.mock.calls
    .filter(([url]) => new Request(url).url.endsWith('/push'))
    .map(([, init]) => new Headers(init?.headers).get('x-line-retry-key'));
}

it('sends before the answer, and only once when the handler runs again', async () => {
  mockLogs();
  const line = mockLine();
  const run = vi.fn<() => string>().mockImplementationOnce(() => {
    throw new Error('later work failed');
  });
  const bot = new Bot<Env>().text(async ({ pushNow }) => {
    const sent = [await pushNow('C1', 'one'), await pushNow('C1', ['two', 'three'])];
    run();

    return `sent: ${sent.join()}`;
  });

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    await inbox.alarm();
    await inbox.alarm();
  });

  expect(run).toHaveBeenCalledTimes(2);
  expect(
    readSent(line).map(({ messages }) => messages.map(({ text }: { text: string }) => text)),
  ).toEqual([['one'], ['two', 'three'], ['sent: true,true']]);
  expect(new Set(readKeys(line)).size).toBe(2);
});

it('tries again with the same key when LINE is down', async () => {
  mockLogs();
  let isDown = true;
  const line = mockLine(async () => {
    const response = isDown ? new Response('down', { status: 500 }) : Response.json({});
    isDown = false;

    return response;
  });
  const bot = new Bot<Env>().text(async ({ pushNow }) => `${await pushNow('C1', 'one')}`);

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    await inbox.alarm();
    expect(readSent(line)).toHaveLength(1);
    await inbox.alarm();
  });

  expect(readSent(line)).toHaveLength(3);
  const [first, second] = readKeys(line);
  expect(first).toEqual(expect.any(String));
  expect(second).toBe(first);
});

it('sends to another chat when the handler runs again and picks another one', async () => {
  mockLogs();
  const line = mockLine();
  const runs = [
    ['C1', 'C2'],
    ['C2', 'C3'],
  ];
  const bot = new Bot<Env>().text(async ({ pushNow }) => {
    const chats = runs.shift() ?? [];

    for (const chat of chats) {
      // oxlint-disable-next-line no-await-in-loop -- the order is part of the test
      await pushNow(chat, 'help');
    }

    if (runs.length > 0) {
      throw new Error('later work failed');
    }

    return 'done';
  });

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    await inbox.alarm();
    await inbox.alarm();
  });

  expect(readSent(line).map(({ to }) => to)).toEqual(['C1', 'C2', 'C3', undefined]);
  expect(new Set(readKeys(line)).size).toBe(3);
});
