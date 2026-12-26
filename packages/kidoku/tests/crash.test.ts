import { abortAllDurableObjects } from 'cloudflare:test';
import { expect, it, vi } from 'vitest';

import { Bot } from '#bot';

import { countWaiting, mockLine, mockLogs, openInbox, readSent, send, textEvent } from './support';

const HOUR = 60 * 60 * 1000;
const never = new Promise<never>(() => {});

it('answers after the Worker stops midway', async () => {
  const line = mockLine();
  line.mockImplementationOnce(() => new Promise(() => {}));

  await send([textEvent('hello')]);
  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  await abortAllDurableObjects();

  await vi.waitFor(() => expect(line).toHaveBeenCalledTimes(2), { timeout: 4000 });
  expect(readSent(line)[1]).toEqual(readSent(line)[0]);
  await vi.waitFor(async () => expect(await countWaiting('U1')).toBe(0));
});

it('sends the saved answer when the Worker stops while it sends', async () => {
  const line = mockLine();
  line.mockImplementationOnce(() => never);
  let asked = 0;
  const bot = new Bot<Env>().text(() => `answer ${++asked}`);

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    void inbox.alarm();
    await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());

    await inbox.alarm();
  });

  expect(readSent(line).map(({ messages }) => messages[0].text)).toEqual(['answer 1', 'answer 1']);
});

it('does not repeat a finished step after the Worker stops', async () => {
  const line = mockLine();
  const order = vi.fn(() => 'made');
  const pay = vi.fn(async () => 'paid');
  pay.mockImplementationOnce(() => never);
  const bot = new Bot<Env>().text(
    async ({ step }) => `${await step('order', order)} ${await step('pay', pay)}`,
  );

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('hi'));
    void inbox.alarm();
    await vi.waitFor(() => expect(pay).toHaveBeenCalledOnce());

    await inbox.alarm();
  });

  expect(order).toHaveBeenCalledOnce();
  expect(readSent(line).map(({ messages }) => messages[0].text)).toEqual(['made paid']);
});

it('has the next try ready before it asks the handler', async () => {
  mockLine();
  const readAlarm = vi.fn<() => Promise<number | null>>();
  const bot = new Bot<Env>().text(async () => `${await readAlarm()}`);

  await openInbox(bot, async (inbox) => {
    readAlarm.mockImplementation(() => inbox.storage.getAlarm());
    await inbox.receive(textEvent('hi'));
    await inbox.alarm();
  });

  await expect(readAlarm.mock.results[0]?.value).resolves.toBeGreaterThan(Date.now() - 1000);
});

it('lets other messages go before one that stopped the Worker', async () => {
  const line = mockLine();
  const handler = vi.fn(async (text: string) => text);
  handler.mockImplementationOnce(() => never);
  const bot = new Bot<Env>().text(({ event }) => handler(event.message.text));

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('1-heavy'));
    void inbox.alarm();
    await vi.waitFor(() => expect(handler).toHaveBeenCalledOnce());

    vi.setSystemTime(Date.now() + 60_000);
    await inbox.receive(textEvent('2-light'));
    await inbox.alarm();
  });

  expect(readSent(line).map(({ replyToken }) => replyToken)).toEqual([
    'reply-2-light',
    'reply-1-heavy',
  ]);
});

it('gives up on a message that stops the Worker every time', async () => {
  const logs = mockLogs();
  const line = mockLine();
  let stopped = Promise.withResolvers<void>();
  const times: number[] = [];
  const handler = vi.fn(() => {
    times.push(Date.now());
    stopped.resolve();

    return never;
  });

  await openInbox(new Bot<Env>().text(handler), async (inbox) => {
    await inbox.receive(textEvent('heavy'));

    for (let alarms = 0; alarms < 50; alarms++) {
      stopped = Promise.withResolvers<void>();
      // oxlint-disable-next-line no-await-in-loop -- alarms never overlap
      await Promise.race([inbox.alarm(), stopped.promise]);
    }
  });

  expect(times).toHaveLength(17);
  expect(((times.at(-1) ?? 0) - (times[0] ?? 0)) / HOUR).toBeCloseTo(18.2, 1);
  expect(line).not.toHaveBeenCalled();
  expect(await countWaiting('test')).toBe(0);
  expect(logs).toHaveBeenCalledOnce();
});
