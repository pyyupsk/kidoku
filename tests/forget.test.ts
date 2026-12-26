import { reset, runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';

import { mockLine, send, textEvent } from './support';

const DAY = 24 * 60 * 60 * 1000;

afterEach(async () => {
  await reset();
  vi.restoreAllMocks();
});

function read(chat: string, prepare?: (storage: DurableObjectStorage) => Promise<unknown>) {
  return runInDurableObject(exports.Inbox.getByName(chat), async (inbox, { storage }) => {
    if (prepare) {
      await prepare(storage);
      await inbox.alarm?.();
    }

    return { keys: [...(await storage.list()).keys()], alarm: await storage.getAlarm() };
  });
}

it('keeps only the event id after an answer, for a day', async () => {
  mockLine();

  await send([textEvent('secret')]);

  await vi.waitFor(async () => expect((await read('U1')).keys).toEqual(['done:event-secret']));
  await vi.waitFor(async () => {
    const { alarm } = await read('U1');
    expect(Math.abs((alarm ?? 0) - Date.now() - DAY)).toBeLessThan(5000);
  });
});

it('forgets a chat after a quiet day', async () => {
  const chat = await read('quiet', (storage) => storage.put('done:old', Date.now() - DAY));

  expect(chat).toEqual({ keys: [], alarm: null });
});

it('forgets old events of a busy chat', async () => {
  const now = Date.now();
  const chat = await read('busy', (storage) =>
    storage.put({ 'done:old': now - DAY - 1, 'done:new': now - 1000 }),
  );

  expect(chat).toEqual({ keys: ['done:new'], alarm: now - 1000 + DAY });
});
