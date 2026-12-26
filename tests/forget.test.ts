import { expect, it, vi } from 'vitest';

import { Bot } from '#bot';

import { mockLine, openInbox, textEvent } from './support';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.now();

it('keeps no text after an answer, and forgets a chat after a quiet day', async () => {
  mockLine();
  vi.useFakeTimers({ toFake: ['Date'], now: START });

  await openInbox(new Bot<Env>().text('secret', 'ok'), async (inbox) => {
    await inbox.receive(textEvent('secret'));
    await inbox.alarm();

    expect(JSON.stringify([...(await inbox.storage.list()).values()])).not.toContain('secret');
    expect(await inbox.storage.getAlarm()).toBe(START + DAY);

    vi.setSystemTime(START + DAY);
    await inbox.alarm();

    expect((await inbox.storage.list()).size).toBe(0);
    expect(await inbox.storage.getAlarm()).toBeNull();
  });
});

it('forgets only the old events of a busy chat', async () => {
  const line = mockLine();
  vi.useFakeTimers({ toFake: ['Date'], now: START });

  await openInbox(
    new Bot<Env>().text(() => 'ok'),
    async (inbox) => {
      await inbox.receive(textEvent('old'));
      await inbox.alarm();

      vi.setSystemTime(START + DAY - 1000);
      await inbox.receive(textEvent('new'));
      await inbox.alarm();

      vi.setSystemTime(START + DAY);
      await inbox.alarm();

      expect((await inbox.storage.list()).size).toBe(1);
      expect(await inbox.storage.getAlarm()).toBe(START + 2 * DAY - 1000);

      await inbox.receive(textEvent('new'));
      await inbox.alarm();
    },
  );

  expect(line).toHaveBeenCalledTimes(2);
});
