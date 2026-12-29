import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import type { ResolvedConfig } from 'vite';

import { applyEdits, type Card, type Edit, listNames } from '#shared/card';

import { editSource } from './edit';
import { listFiles, readCode, runSource } from './load';

export type SaveRequest = { file: string; name: string; version: string; edits: Edit[] };

const find = (cards: Card[], name: string) => cards.find((card) => card.name === name);

// Writes the edits into the file of the card, and returns the new card.
export async function saveCard(config: ResolvedConfig, request: SaveRequest): Promise<Card> {
  const { file, name, version, edits } = request;

  // The list also keeps a path such as ../index.ts out.
  if (!(await listFiles(config)).includes(file)) {
    throw new Error(`cards/${file} does not exist.`);
  }

  const source = await readCode(config, file);
  const card = find(await runSource(config, file, source), name);

  if (!card?.message || card.readOnly) {
    throw new Error(card?.error ?? card?.readOnly ?? `cards/${file} does not export ${name}.`);
  }

  if (card.version !== version) {
    throw new Error(`cards/${file} changed after you opened it.`);
  }

  const message = applyEdits(card.message, edits);
  // An edit can have a name that a later one takes away.
  const used = listNames(message);
  const values = listNames(edits).filter((value) => used.includes(value));
  const edited = editSource(file, source, name, edits, values);
  const saved = find(await runSource(config, file, edited), name);

  // The file changes only if its new code makes the card that the page shows.
  if (!isDeepStrictEqual(saved?.message, message) || !saved) {
    throw new Error(`The new code does not make this card, so cards/${file} did not change.`);
  }

  await writeFile(join(config.root, 'cards', file), edited);

  return saved;
}
