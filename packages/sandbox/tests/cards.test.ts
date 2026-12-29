import { cp, mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveConfig } from 'vite';
import { expect, it } from 'vitest';

import { createCard } from '#server/cards/create';
import { loadCards } from '#server/cards/load';
import { saveCard } from '#server/cards/save';

const configure = (root: string) => resolveConfig({ root, configFile: false }, 'serve');
const load = async (root: string) => loadCards(await configure(root));

const bot = fileURLToPath(new URL('bot', import.meta.url));

it('shows each value of a card as its name, and keeps the actions of kidoku', async () => {
  const card = (await load(bot)).find(({ name }) => name === 'orderCard');

  expect(card).toMatchObject({
    file: 'order.ts',
    message: { altText: 'Order {{number}}' },
    values: ['number', 'total'],
    locked: ['/contents/footer/contents/0/action/data'],
    problems: [],
  });
  expect(JSON.stringify(card?.message)).toContain('Total {{total}}');
  expect(JSON.stringify(card?.message)).toContain('track/');
});

it('takes a card without values, and skips an export that is not a card', async () => {
  const names = (await load(bot)).map(({ name }) => name);

  expect(names).toEqual(['hoursCard', 'itemsCard', 'orderCard']);
});

it('says why it cannot show a card', async () => {
  const card = (await load(bot)).find(({ name }) => name === 'itemsCard');

  expect(card?.message).toBeUndefined();
  expect(card?.error).toContain('items.map is not a function');
});

it('has no cards when the project has no folder for them', async () => {
  const root = await mkdtemp(join(tmpdir(), 'kidoku-'));

  expect(await load(root)).toEqual([]);
  await rm(root, { recursive: true });
});

// A copy, because the tests write into it.
async function copyBot() {
  const root = await mkdtemp(join(tmpdir(), 'kidoku-'));
  await cp(join(bot, 'cards'), join(root, 'cards'), { recursive: true });
  await symlink(join(bot, '../../node_modules'), join(root, 'node_modules'));
  const card = (await load(root)).find(({ name }) => name === 'orderCard');
  const request = { file: 'order.ts', name: 'orderCard', version: card?.version ?? '' };

  return {
    config: await configure(root),
    request,
    read: () => readFile(join(root, 'cards/order.ts'), 'utf8'),
    remove: () => rm(root, { recursive: true }),
  };
}

const TEXT = '/contents/body/contents/0/text';

it('saves the edits of a card in its file', async () => {
  const { config, request, read, remove } = await copyBot();
  const before = await read();
  const edits = [{ type: 'set', path: TEXT, value: 'Sum {{total}}' } as const];
  const saved = await saveCard(config, { ...request, edits });

  expect(await read()).toBe(before.replace('`Total ${total}`', '`Sum ${total}`'));
  expect(JSON.stringify(saved.message)).toContain('Sum {{total}}');
  await expect(saveCard(config, { ...request, edits })).rejects.toThrow('changed after you opened');
  await remove();
});

it('adds only the new values that the card still uses at the end', async () => {
  const { config, request, read, remove } = await copyBot();
  const saved = await saveCard(config, {
    ...request,
    edits: [
      { type: 'set', path: TEXT, value: '{{nam}}' },
      { type: 'add', path: '/contents/body/contents/1', kind: 'box' },
      { type: 'set', path: '/contents/body/contents/1/contents/0/text', value: 'คุณ {{ชื่อ}}' },
      { type: 'add', path: '/contents/body/contents/2', kind: 'button' },
      { type: 'set', path: TEXT, value: '{{name}}' },
    ],
  });

  expect(saved).toMatchObject({ problems: [] });
  expect(await read()).toContain('name: string');
  expect(await read()).toContain('คุณ ${ชื่อ}');
  expect(await read()).not.toMatch(/\bnam\b/);
  await remove();
});

it('creates a card that the page can edit, and never writes over a file', async () => {
  const root = await mkdtemp(join(tmpdir(), 'kidoku-'));
  await symlink(join(bot, '../../node_modules'), join(root, 'node_modules'));
  const config = await configure(root);

  expect(await createCard(config, 'opening-hours')).toEqual({
    file: 'opening-hours.ts',
    name: 'openingHoursCard',
  });
  const [card] = await loadCards(config);
  expect(card).toMatchObject({ name: 'openingHoursCard', locked: [], problems: [] });

  await expect(createCard(config, 'opening-hours')).rejects.toThrow('already exists');
  await expect(createCard(config, '../index')).rejects.toThrow('letters');
  await expect(createCard(config, '')).rejects.toThrow('letters');
  await rm(root, { recursive: true });
});

it('changes the text in the chat list together with the title', async () => {
  const { config, request, read, remove } = await copyBot();
  const edit = { type: 'set', path: TEXT, value: 'Hi', also: '/altText' } as const;
  await saveCard(config, { ...request, edits: [edit] });

  expect(await read()).toContain("altText: 'Hi'");
  expect(await read()).toContain("text: 'Hi'");
  await remove();
});

it('says why LINE refuses a card, but not for a value that has only its name', async () => {
  const { config, request, remove } = await copyBot();
  const body = '/contents/body/contents/0';
  const saved = await saveCard(config, {
    ...request,
    edits: [
      { type: 'set', path: `${body}/color`, value: '{{total}}' },
      { type: 'set', path: `${body}/size`, value: 'huge' },
    ],
  });

  expect(saved.problems).toEqual([expect.stringContaining('/body/contents/0/size')]);
  await remove();
});

it('does not write a file when it cannot save the edits', async () => {
  const { config, request, read, remove } = await copyBot();
  const before = await read();
  const save = (changes: object) => saveCard(config, { ...request, edits: [], ...changes });
  const edit = { type: 'set', path: '/contents/footer/contents/0/action/data', value: 'x' };

  await expect(save({ file: '../cards/order.ts' })).rejects.toThrow('does not exist');
  await expect(save({ name: 'other' })).rejects.toThrow('does not export other');
  await expect(save({ edits: [edit] })).rejects.toThrow('cannot change the code on line');
  await expect(save({ edits: [{ ...edit, path: '/a: 1, b' }] })).rejects.toThrow();
  expect(await read()).toBe(before);
  await remove();
});
