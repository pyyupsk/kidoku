import { runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { expect, it, vi } from 'vitest';

import { Bot } from '#bot';

import { countWaiting, mockLine, mockLogs, openInbox, readSent, textEvent } from './support';

const MINUTE = 60_000;

type Inbox = Parameters<Parameters<typeof openInbox>[1]>[0];

async function say(inbox: Inbox, text: string) {
  await inbox.receive(textEvent(text));
  await inbox.alarm();
}

function readTexts(line: ReturnType<typeof mockLine>) {
  return readSent(line).map(({ messages }) => messages[0].text);
}

const steps = new Bot<Env>()
  .text('order', async ({ chat }) => {
    await chat.set('step', { ask: 'size' }, { minutes: 10 });

    return 'Which size?';
  })
  .text('stop', async ({ chat }) => {
    await chat.delete('step');

    return 'Stopped.';
  })
  .text(async ({ chat }) => (await chat.get<{ ask: string }>('step'))?.ask ?? 'nothing');

it('remembers a value until its time ends', async () => {
  const line = mockLine();

  await openInbox(steps, async (inbox) => {
    await say(inbox, 'order');
    const saved = Date.now();
    await say(inbox, 'a');

    vi.setSystemTime(saved + 10 * MINUTE);
    await say(inbox, 'b');

    expect([...(await inbox.storage.list({ prefix: 'note:' }))]).toEqual([]);
  });

  expect(readTexts(line)).toEqual(['Which size?', 'size', 'nothing']);
});

it('deletes a value', async () => {
  const line = mockLine();

  await openInbox(steps, async (inbox) => {
    await say(inbox, 'order');
    await say(inbox, 'stop');
    await say(inbox, 'a');
  });

  expect(readTexts(line)).toEqual(['Which size?', 'Stopped.', 'nothing']);
});

it('keeps a value longer than the ids of old events, then forgets the chat', async () => {
  mockLine();
  const bot = new Bot<Env>().text(async ({ chat }) => {
    await chat.set('language', 'th', { minutes: 3 * 24 * 60 });

    return 'ok';
  });

  await openInbox(bot, async (inbox) => {
    await say(inbox, 'a');
    await inbox.alarm();
    expect([...(await inbox.storage.list()).keys()]).toEqual(['note:language']);

    await inbox.alarm();
    expect((await inbox.storage.list()).size).toBe(0);
    expect(await inbox.storage.getAlarm()).toBeNull();
  });
});

it('sees its own changes, and forgets them when the handler fails', async () => {
  mockLogs();
  const line = mockLine();
  const seen: unknown[] = [];
  const bot = new Bot<Env>().text(async ({ chat }) => {
    const count = (await chat.get<number>('count')) ?? 0;
    await chat.set('count', count + 1, { minutes: 10 });
    seen.push(await chat.get('count'));

    if (seen.length === 1) {
      throw new Error('no database');
    }

    await chat.delete('gone');

    return `${count + 1}`;
  });

  await openInbox(bot, async (inbox) => {
    await say(inbox, 'a');
    await inbox.alarm();
    await say(inbox, 'b');
  });

  expect(seen).toEqual([1, 1, 2]);
  expect(readTexts(line)).toEqual(['1', '2']);
});

it.each([
  ['a value that storage cannot keep', () => 'a function', 10],
  ['a value that is too large', 'x'.repeat(9_000_000), 10],
  ['a time that never ends', 'ok', Infinity],
])('sends nothing until the handler works: %s', async (_, value, minutes) => {
  const logs = mockLogs();
  const line = mockLine();
  let runs = 0;
  const bot = new Bot<Env>().text(async ({ chat, push }) => {
    push('C-staff', 'A customer needs help.');

    if (++runs === 1) {
      await chat.set('bad', value, { minutes });
    }

    return 'One moment.';
  });

  await openInbox(bot, async (inbox) => {
    await say(inbox, 'a');
    expect(line).not.toHaveBeenCalled();

    await inbox.alarm();
    await inbox.alarm();
  });

  expect(runs).toBe(2);
  expect(logs).toHaveBeenCalledOnce();
  expect(readSent(line).map(({ to }) => to ?? 'reply')).toEqual(['reply', 'C-staff']);
  expect(await countWaiting('test')).toBe(0);
});

function readCustomer() {
  return runInDurableObject(
    exports.Inbox.getByName('U-customer'),
    async (_, { storage }) => [(await storage.list()).size, await storage.getAlarm()] as const,
  );
}

it('reads and changes another chat', async () => {
  const line = mockLine();
  const bot = new Bot<Env>()
    .text('pause', async ({ chat, openChat }) => {
      const customer = openChat('U-customer');
      await customer.set('paused', true, { minutes: 30 });

      return `${customer.id} ${String(await customer.get('paused'))} ${String(await chat.get('paused'))}`;
    })
    .text('resume', async ({ openChat }) => {
      const customer = openChat('U-customer');
      await customer.delete('paused');

      return String(await customer.get('paused'));
    })
    .text('self', async ({ chat, openChat }) => {
      await openChat(chat.id).set('paused', 'self', { minutes: 30 });

      return `${chat.id} ${String(await chat.get('paused'))}`;
    });

  await openInbox(bot, async (inbox) => {
    await say(inbox, 'pause');
    expect(await readCustomer()).toEqual([1, Date.now() + 30 * MINUTE]);

    await say(inbox, 'resume');
    expect(await readCustomer()).toEqual([0, null]);

    await say(inbox, 'self');
  });

  expect(readTexts(line)).toEqual(['U-customer true undefined', 'undefined', 'U1 self']);
});
