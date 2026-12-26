import { exports } from 'cloudflare:workers';
import { expect, it } from 'vitest';

import { Bot } from '#bot';
import { findInbox } from '#lib/inbox';

it.each([
  { name: 'does not export the inbox', workerExports: {} },
  {
    name: 'exports the inbox but leaves it out of the config',
    workerExports: { Inbox: new Bot().inbox },
  },
])('says how to fix a Worker that $name', ({ workerExports }) => {
  expect(() => findInbox(workerExports)).toThrow('export const Inbox = bot.inbox');
});

it('finds the inbox of a Worker that is set up', () => {
  expect(() => findInbox(exports)).not.toThrow();
});
