import { expect, it } from 'vitest';

import { Bot } from '#bot';

import { countWaiting, mockLine, mockLogs, openInbox, readSent, textEvent } from './support';

const PUSH = 'https://api.line.me/v2/bot/message/push';

function answer(bot: Bot<Env>, alarms: number) {
  return openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('help'));

    for (let run = 0; run < alarms; run++) {
      // oxlint-disable-next-line no-await-in-loop -- alarms never overlap
      await inbox.alarm();
    }
  });
}

function readChats(line: ReturnType<typeof mockLine>) {
  return readSent(line).map(({ to }) => to ?? 'reply');
}

it('pushes to another chat after the answer', async () => {
  const line = mockLine();
  const bot = new Bot<Env>({ push: false }).text(({ push }) => {
    push('C-staff', [
      'A customer needs help.',
      { type: 'sticker', packageId: '1', stickerId: '2' },
    ]);

    return 'One moment.';
  });

  await answer(bot, 2);

  expect(readSent(line)).toEqual([
    { replyToken: 'reply-help', messages: [{ type: 'text', text: 'One moment.' }] },
    {
      to: 'C-staff',
      messages: [
        { type: 'text', text: 'A customer needs help.' },
        { type: 'sticker', packageId: '1', stickerId: '2' },
      ],
    },
  ]);
  expect(await countWaiting('test')).toBe(0);
});

it('pushes from middleware, without an answer', async () => {
  const line = mockLine();
  const bot = new Bot<Env>()
    .use(({ push }, next) => {
      push('C-log', 'Someone wrote.');

      return next();
    })
    .text('help', null);

  await answer(bot, 2);

  expect(readChats(line)).toEqual(['C-log']);
});

it('pushes once when the handler fails and runs again', async () => {
  mockLogs();
  const line = mockLine();
  let asked = 0;
  const bot = new Bot<Env>().text(({ push }) => {
    push('C-staff', 'A customer needs help.');

    if (++asked === 1) {
      throw new Error('no database');
    }

    return 'One moment.';
  });

  await answer(bot, 3);

  expect(asked).toBe(2);
  expect(readChats(line)).toEqual(['reply', 'C-staff']);
});

it('pushes again with the same key when LINE is down, and answers once', async () => {
  const logs = mockLogs();
  const line = mockLine();
  let pushes = 0;
  line.mockImplementation(async (url) =>
    url === PUSH && ++pushes === 1 ? new Response('down', { status: 500 }) : Response.json({}),
  );
  const bot = new Bot<Env>().text(({ push }) => {
    push('C-staff', 'A customer needs help.');

    return 'One moment.';
  });

  await answer(bot, 3);

  const keys = line.mock.calls.map(([, init]) =>
    new Headers(init?.headers).get('x-line-retry-key'),
  );
  expect(readChats(line)).toEqual(['reply', 'C-staff', 'C-staff']);
  expect(keys[1]).toMatch(/^[\da-f-]{36}$/);
  expect(keys[2]).toBe(keys[1]);
  expect(logs).toHaveBeenCalledOnce();
  expect(await countWaiting('test')).toBe(0);
});

it('answers and tells the other chats when LINE refuses one of them', async () => {
  const logs = mockLogs();
  const line = mockLine(async (_, init) =>
    JSON.stringify(init?.body).includes('C-gone')
      ? new Response('no such chat', { status: 400 })
      : Response.json({}),
  );
  const bot = new Bot<Env>().text(({ push }) => {
    push('C-gone', 'hello');
    push('C-staff', 'hello');

    return 'One moment.';
  });

  await answer(bot, 3);

  expect(readChats(line)).toEqual(['reply', 'C-gone', 'C-staff']);
  expect(logs).toHaveBeenCalledOnce();
  expect(await countWaiting('test')).toBe(0);
});
