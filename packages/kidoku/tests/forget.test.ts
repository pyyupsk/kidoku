import { expect, it, vi } from 'vitest';

import { Bot } from '#bot';

import { mockLine, openInbox, textEvent } from './support';

const DAY = 24 * 60 * 60 * 1000;

it('keeps no text after an answer, and forgets a chat after a quiet day', async () => {
  mockLine();

  await openInbox(new Bot<Env>().text('secret', 'ok'), async (inbox) => {
    await inbox.receive(textEvent('secret'));
    await inbox.alarm();
    const answered = Date.now();

    expect(JSON.stringify([...(await inbox.storage.list()).values()])).not.toContain('secret');
    expect(await inbox.storage.getAlarm()).toBe(answered + DAY);

    vi.setSystemTime(answered + DAY);
    await inbox.alarm();

    expect((await inbox.storage.list()).size).toBe(0);
    expect(await inbox.storage.getAlarm()).toBeNull();
  });
});

it('forgets only the old events of a busy chat', async () => {
  const line = mockLine();

  await openInbox(
    new Bot<Env>().text(() => 'ok'),
    async (inbox) => {
      await inbox.receive(textEvent('old'));
      await inbox.alarm();
      const answered = Date.now();

      vi.setSystemTime(answered + DAY - 1000);
      await inbox.receive(textEvent('new'));
      await inbox.alarm();

      vi.setSystemTime(answered + DAY);
      await inbox.alarm();

      expect((await inbox.storage.list()).size).toBe(1);
      expect(await inbox.storage.getAlarm()).toBe(answered + 2 * DAY - 1000);

      await inbox.receive(textEvent('new'));
      await inbox.alarm();
    },
  );

  expect(line).toHaveBeenCalledTimes(2);
});
