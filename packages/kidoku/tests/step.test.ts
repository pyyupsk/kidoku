import { expect, it } from 'vitest';

import { Bot } from '#bot';

import { mockLine, mockLogs, openInbox, readSent, textEvent } from './support';

function readTexts(line: ReturnType<typeof mockLine>) {
  return readSent(line).map(({ messages }) => messages[0].text);
}

function answer(bot: Bot<Env>, alarms: number) {
  return openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('order'));

    for (let run = 0; run < alarms; run++) {
      // oxlint-disable-next-line no-await-in-loop -- alarms never overlap
      await inbox.alarm();
    }

    return [...(await inbox.storage.list()).keys()];
  });
}

it('keeps the finished steps when a later step fails', async () => {
  const logs = mockLogs();
  const line = mockLine();
  const runs: string[] = [];
  const bot = new Bot<Env>().text(async ({ step }) => {
    const order = await step('order', () => {
      runs.push('order');

      return { id: runs.length, at: new Date(0) };
    });
    await step('nothing', () => {
      runs.push('nothing');
    });
    const paid = await step('pay', () => {
      runs.push('pay');

      if (runs.length === 3) {
        throw new Error('the bank is down');
      }

      return Promise.resolve('paid');
    });

    return `${order.id} ${order.at.getTime()} ${paid}`;
  });

  expect(await answer(bot, 2)).toEqual(['done:event-order']);
  expect(runs).toEqual(['order', 'nothing', 'pay', 'pay']);
  expect(readTexts(line)).toEqual(['1 0 paid']);
  expect(logs).toHaveBeenCalledOnce();
});

it('saves a step before the next one starts', async () => {
  const line = mockLine();

  await openInbox(
    new Bot<Env>().text(({ step }) => step('order', () => 'made')),
    async (inbox) => {
      let saved: unknown[] = [];
      line.mockImplementation(async () => {
        saved = [...(await inbox.storage.list({ prefix: 'step:' })).values()];

        return Response.json({});
      });
      await inbox.receive(textEvent('order'));
      await inbox.alarm();

      expect(saved).toEqual([{ value: 'made' }]);
      expect((await inbox.storage.list({ prefix: 'step:' })).size).toBe(0);
    },
  );
});

it('does not share a step between two messages', async () => {
  const line = mockLine();
  let count = 0;
  const bot = new Bot<Env>().text(({ step }) => step('count', () => `${++count}`));

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('a'));
    await inbox.receive(textEvent('b'));
    await inbox.alarm();
  });

  expect(readTexts(line)).toEqual(['1', '2']);
});

it.each([
  ['cannot be copied', () => new Response('ok')],
  ['is too large', () => 'x'.repeat(9_000_000)],
])('does the work once when its result %s', async (_, createResult) => {
  const logs = mockLogs();
  const line = mockLine();
  let runs = 0;
  const bot = new Bot<Env>().text(async ({ step }) => {
    await step('order', () => {
      runs++;

      return createResult();
    });

    return 'ok';
  });

  expect(await answer(bot, 1)).toEqual(['done:event-order']);
  expect(runs).toBe(1);
  expect(line).not.toHaveBeenCalled();
  expect(String(logs.mock.calls[0]?.[1])).toContain('cannot save the result of step "order"');
});

it('refuses two steps with one name', async () => {
  const logs = mockLogs();
  mockLine();
  const bot = new Bot<Env>().text(async ({ step }) => {
    await step('save', () => 1);
    await step('save', () => 2);

    return 'ok';
  });

  await answer(bot, 1);

  expect(String(logs.mock.calls[0]?.[1])).toContain(
    'two steps of one handler have the name "save"',
  );
});

it('deletes the steps of a message that has no tries left', async () => {
  mockLogs();
  mockLine();
  const bot = new Bot<Env>().text(async ({ step }) => {
    await step('order', () => 'made');
    throw new Error('always');
  });

  expect(await answer(bot, 18)).toEqual(['done:event-order']);
});
