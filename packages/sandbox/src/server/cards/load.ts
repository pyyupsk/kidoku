import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { normalizePath, type Plugin, type ResolvedConfig, runnerImport } from 'vite';

import { checkMessages } from '#server/check/messages';
import { type Card, type CardMessage, CODE, NAME } from '#shared/card';
import { isObject, readPart } from '#shared/json';
import { printDetail } from '#shared/refusal';

import { readSource } from './source';

export const findFile = ({ root }: ResolvedConfig, file = '') => join(root, 'cards', file);

export const isCode = (file: string) => CODE.test(file);

// A card can use action() of kidoku, and that package also imports a module that only Workers have.
const workers: Plugin = {
  name: 'kidoku-workers',
  enforce: 'pre',
  resolveId: (id) => (id.startsWith('cloudflare:') ? '\0workers' : undefined),
  load: (id) => (id === '\0workers' ? 'export class DurableObject {}' : undefined),
};

// Each value that a card asks for is its own name, such as {{total}}.
function createValues() {
  const asked = new Set<string>();
  const values = new Proxy(
    {},
    {
      get(_, name) {
        asked.add(String(name));

        return `{{${String(name)}}}`;
      },
    },
  );

  return { asked, values };
}

const isCard = (value: unknown): value is CardMessage =>
  isObject(value) && value.type === 'flex' && isObject(value.contents);

// A name in place of a link or a color is not a mistake.
const findProblems = (message: CardMessage) =>
  checkMessages([message])
    ?.details?.filter(
      ({ property = '' }) => !NAME.test(String(readPart(message.contents, property))),
    )
    .map(printDetail) ?? [];

function draw(file: string, source: string, name: string, value: unknown): Card | undefined {
  const { asked, values } = createValues();

  try {
    const made: unknown = typeof value === 'function' ? value(values) : value;
    const message: unknown = JSON.parse(JSON.stringify(made) ?? 'null');

    return isCard(message)
      ? {
          file,
          name,
          message,
          ...(typeof value === 'function' && { values: [...asked] }),
          problems: findProblems(message),
          ...readSource(file, source, name, message),
        }
      : undefined;
  } catch (error) {
    return { file, name, error: String(error) };
  }
}

// Runs the source, which can be newer than the file.
export async function runSource(config: ResolvedConfig, file: string, source: string) {
  const { root, resolve } = config;
  const path = findFile(config, file);
  const newer: Plugin = {
    name: 'kidoku-card',
    enforce: 'pre',
    load: (id) => (id === normalizePath(path) ? source : undefined),
  };

  try {
    const { module } = await runnerImport<Record<string, unknown>>(path, {
      root,
      logLevel: 'silent',
      plugins: [workers, newer],
      resolve: { alias: resolve.alias, tsconfigPaths: resolve.tsconfigPaths },
      environments: { inline: { resolve: { noExternal: [/^@?kidoku(\/|$)/] } } },
    });
    const cards = Object.entries(module)
      .map(([name, value]) => draw(file, source, name, value))
      .filter((card) => card !== undefined);

    return cards.length > 0
      ? cards
      : [{ file, name: file, error: 'This file exports no Flex Message.' }];
  } catch (error) {
    return [{ file, name: file, error: String(error) }];
  }
}

export async function listFiles(config: ResolvedConfig) {
  const folder = findFile(config);

  return existsSync(folder)
    ? (await readdir(folder)).filter(isCode).toSorted((a, b) => a.localeCompare(b))
    : [];
}

export const readCode = (config: ResolvedConfig, file: string) =>
  readFile(findFile(config, file), 'utf8');

async function loadFile(config: ResolvedConfig, file: string): Promise<Card[]> {
  try {
    return await runSource(config, file, await readCode(config, file));
  } catch (error) {
    return [{ file, name: file, error: String(error) }]; // someone can delete it at this moment
  }
}

// Runs each file in cards/ again, so a change shows at once.
export async function loadCards(config: ResolvedConfig): Promise<Card[]> {
  const files = await listFiles(config);
  const cards = await Promise.all(files.map((file) => loadFile(config, file)));

  return cards.flat();
}
