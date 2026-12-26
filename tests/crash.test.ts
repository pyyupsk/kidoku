import { abortAllDurableObjects, reset, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { Bot } from 'kidoku';
import { afterEach, expect, it, vi } from 'vitest';

import { countWaiting, mockLine, readSent, send, textEvent } from './support';

afterEach(async () => {
  await reset();
  vi.restoreAllMocks();
});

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

it('has the next try ready before it asks the handler', async () => {
  mockLine();
  const seen: unknown[] = [];

  await runInDurableObject(exports.Inbox.getByName('ready'), async (_, state) => {
    const bot = new Bot<Env>().text(async () => {
      const [todo] = (await state.storage.list({ prefix: 'todo:' })).values();
      seen.push(todo, await state.storage.getAlarm());

      return 'done';
    });

    await state.storage.put('todo:1', { event: textEvent('hi'), tries: 0 });
    await new bot.inbox(state, env).alarm?.();
    seen.push(await state.storage.getAlarm());
  });

  expect(seen).toEqual([
    expect.objectContaining({ tries: 1, crashed: true }),
    expect.any(Number),
    null,
  ]);
});

it('lets other messages go before one that stopped the Worker', async () => {
  const line = mockLine();
  const bot = new Bot<Env>().text(({ event }) => event.message.text);

  await runInDurableObject(exports.Inbox.getByName('order'), async (_, state) => {
    await state.storage.put('todo:1', { event: textEvent('heavy'), tries: 1, crashed: true });
    await state.storage.put('todo:2', { event: textEvent('light'), tries: 0 });
    await new bot.inbox(state, env).alarm?.();
  });

  expect(readSent(line).map(({ replyToken }) => replyToken)).toEqual([
    'reply-light',
    'reply-heavy',
  ]);
});

it('gives up on a message that stops the Worker every time', async () => {
  const logs = vi.spyOn(console, 'error').mockImplementation(() => {});
  const line = mockLine();
  const bot = new Bot<Env>().text(() => 'never');

  await runInDurableObject(exports.Inbox.getByName('give-up'), async (_, state) => {
    await state.storage.put('todo:1', { event: textEvent('heavy'), tries: 17, crashed: true });
    await new bot.inbox(state, env).alarm?.();
  });

  expect(line).not.toHaveBeenCalled();
  expect(await countWaiting('give-up')).toBe(0);
  expect(logs).toHaveBeenCalledOnce();
});
