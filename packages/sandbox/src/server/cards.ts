import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { type Plugin, type ResolvedConfig, runnerImport } from 'vite';

import type { Card } from '#shared/card';

import { isObject } from './check/rules';

export const isCode = (file: string) => /\.[jt]sx?$/.test(file);

// A card can use action() of kidoku, and that package also imports a module that only Workers have.
const workers: Plugin = {
  name: 'kidoku-workers',
  enforce: 'pre',
  resolveId: (id) => (id.startsWith('cloudflare:') ? '\0workers' : undefined),
  load: (id) => (id === '\0workers' ? 'export class DurableObject {}' : undefined),
};

// Each value that a card asks for is its own name, such as {{total}}.
const names = new Proxy({}, { get: (_, name) => `{{${String(name)}}}` });

function draw(file: string, name: string, value: unknown): Card | undefined {
  try {
    const message: unknown = typeof value === 'function' ? value(names) : value;

    return isObject(message) && message.type === 'flex' && isObject(message.contents)
      ? { file, name, label: String(message.altText), card: message.contents }
      : undefined;
  } catch (error) {
    return { file, name, error: String(error) };
  }
}

async function loadFile({ root, resolve }: ResolvedConfig, file: string): Promise<Card[]> {
  try {
    const { module } = await runnerImport<Record<string, unknown>>(join(root, 'cards', file), {
      root,
      logLevel: 'silent',
      plugins: [workers],
      resolve: { alias: resolve.alias, tsconfigPaths: resolve.tsconfigPaths },
      environments: { inline: { resolve: { noExternal: [/^@?kidoku(\/|$)/] } } },
    });
    const cards = Object.entries(module)
      .map(([name, value]) => draw(file, name, value))
      .filter((card) => card !== undefined);

    return cards.length > 0
      ? cards
      : [{ file, name: file, error: 'This file exports no Flex Message.' }];
  } catch (error) {
    return [{ file, name: file, error: String(error) }];
  }
}

// Runs each file in cards/ again, so a change shows at once.
export async function loadCards(config: ResolvedConfig) {
  const folder = join(config.root, 'cards');

  if (!existsSync(folder)) {
    return [];
  }

  const files = (await readdir(folder)).filter(isCode).toSorted((a, b) => a.localeCompare(b));

  return (await Promise.all(files.map((file) => loadFile(config, file)))).flat();
}
