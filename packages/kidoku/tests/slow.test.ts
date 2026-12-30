import { expect, it, vi } from 'vitest';

import { Bot } from '#bot';

import { countWaiting, mockLine, mockLogs, openInbox, readSent, textEvent } from './support';

const LIMIT = 2 * 60_000;

type Inbox = Parameters<Parameters<typeof openInbox>[1]>[0];

// Runs the alarm while the time goes on, so a handler can take too long.
async function runFor(inbox: Inbox, time: number) {
  const ended = inbox.alarm();
  await vi.advanceTimersByTimeAsync(time);
  await ended;
}

function open(bot: Bot<Env>, use: (inbox: Inbox) => Promise<void>) {
  return openInbox(bot, async (inbox) => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: Date.now() });
    await use(inbox);
  });
}

const sleep = (time: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, time);
  });

it('stops waiting for a handler that never ends, and lets other messages go first', async () => {
  const logs = mockLogs();
  const line = mockLine();
  const handler = vi.fn(async (text: string) => text);
  handler.mockImplementationOnce(() => new Promise(() => {}));
  const bot = new Bot<Env>().text(({ event }) => handler(event.message.text));

  await open(bot, async (inbox) => {
    await inbox.receive(textEvent('1-stuck'));
    await runFor(inbox, LIMIT);
    expect(line).not.toHaveBeenCalled();

    vi.setSystemTime(Date.now() + 1000);
    await inbox.receive(textEvent('2-new'));
    await inbox.alarm();
  });

  expect(readSent(line).map(({ replyToken }) => replyToken)).toEqual([
    'reply-2-new',
    'reply-1-stuck',
  ]);
  expect(String(logs.mock.calls[0]?.[1])).toContain('2 minutes');
});

it('gives each step its own time', async () => {
  const logs = mockLogs();
  const line = mockLine();
  const second = vi.fn(() => sleep(LIMIT - 1000));
  const bot = new Bot<Env>().text(async ({ step }) => {
    await step('one', () => sleep(LIMIT - 1000));
    await step('two', second);

    return 'done';
  });

  await open(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    const ended = inbox.alarm();
    await vi.advanceTimersByTimeAsync(LIMIT - 1000);
    await vi.waitFor(() => expect(second).toHaveBeenCalledOnce());
    await vi.advanceTimersByTimeAsync(LIMIT - 1000);
    await ended;
  });

  expect(readSent(line)[0].messages[0].text).toBe('done');
  expect(logs).not.toHaveBeenCalled();
});

it('keeps the result of a late step, and starts no other step in the old run', async () => {
  mockLogs();
  const line = mockLine();
  const late = Promise.withResolvers<string>();
  const pay = vi.fn(() => late.promise);
  const email = vi.fn(() => 'sent');
  const bot = new Bot<Env>().text(async ({ step }) => {
    const id = await step('pay', pay);
    await step('email', email);

    return id;
  });

  await open(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    await runFor(inbox, LIMIT);
    late.resolve('paid');
    await vi.waitFor(async () =>
      expect((await inbox.storage.list({ prefix: 'step:' })).size).toBe(1),
    );
    expect(email).not.toHaveBeenCalled();

    await inbox.alarm();
    expect((await inbox.storage.list({ prefix: 'step:' })).size).toBe(0);
  });

  expect(pay).toHaveBeenCalledOnce();
  expect(email).toHaveBeenCalledOnce();
  expect(readSent(line).map(({ messages }) => messages[0].text)).toEqual(['paid']);
  expect(await countWaiting('test')).toBe(0);
});

it('saves nothing from a late step when the message has its answer', async () => {
  mockLogs();
  const line = mockLine();
  const late = Promise.withResolvers<string>();
  const pay = vi.fn(async () => 'paid');
  pay.mockImplementationOnce(() => late.promise);
  const bot = new Bot<Env>().text(({ step }) => step('pay', pay));

  await open(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    await runFor(inbox, LIMIT);
    await inbox.alarm();
    late.resolve('paid late');
    await vi.advanceTimersByTimeAsync(100);
    await inbox.storage.sync();
    expect((await inbox.storage.list({ prefix: 'step:' })).size).toBe(0);
  });

  expect(readSent(line).map(({ messages }) => messages[0].text)).toEqual(['paid']);
});
