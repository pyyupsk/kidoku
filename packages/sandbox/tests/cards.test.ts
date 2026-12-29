import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveConfig } from 'vite';
import { expect, it } from 'vitest';

import { loadCards } from '#server/cards';

const load = async (root: string) =>
  loadCards(await resolveConfig({ root, configFile: false }, 'serve'));

const bot = fileURLToPath(new URL('bot', import.meta.url));

it('shows each value of a card as its name, and keeps the actions of kidoku', async () => {
  const card = (await load(bot)).find(({ name }) => name === 'orderCard');

  expect(card).toMatchObject({ file: 'order.ts', label: 'Order {{number}}' });
  expect(JSON.stringify(card?.card)).toContain('Total {{total}}');
  expect(JSON.stringify(card?.card)).toContain('track/');
});

it('takes a card without values, and skips an export that is not a card', async () => {
  const names = (await load(bot)).map(({ name }) => name);

  expect(names).toEqual(['hoursCard', 'itemsCard', 'orderCard']);
});

it('says why it cannot show a card', async () => {
  const card = (await load(bot)).find(({ name }) => name === 'itemsCard');

  expect(card?.card).toBeUndefined();
  expect(card?.error).toContain('items.map is not a function');
});

it('has no cards when the project has no folder for them', async () => {
  const root = await mkdtemp(join(tmpdir(), 'kidoku-'));

  expect(await load(root)).toEqual([]);
  await rm(root, { recursive: true });
});
