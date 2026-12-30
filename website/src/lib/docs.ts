import { getEntry } from 'astro:content';

import { writePage } from '#lib/markdown.ts';
import { writeFile, writePath } from '#utils/address.ts';

// The order of the menu, and of "Next" at the end of each page.
const GROUPS = [
  { title: 'Start', ids: ['index', 'online', 'existing', 'bot-sdk'] },
  { title: 'Build', ids: ['routes', 'answers', 'cards', 'memory', 'staff', 'plugins'] },
  { title: 'Never lose a message', ids: ['reliability', 'reply-token', 'steps', 'deploy'] },
  { title: 'AI', ids: ['ai', 'tools'] },
  { title: 'Sandbox', ids: ['sandbox'] },
  { title: 'Reference', ids: ['bot', 'limits', 'problems'] },
];

export type DocsPage = Awaited<ReturnType<typeof readPage>>;

async function readPage(id: string) {
  const entry = await getEntry('docs', id);

  if (!entry) {
    throw new Error(`The menu of the docs has "${id}", but there is no such page.`);
  }

  return {
    id,
    entry,
    ...entry.data,
    href: writePath(id),
    file: writeFile(id),
    markdown: writePage({ ...entry.data, body: entry.body ?? '' }),
  };
}

export const readMenu = () =>
  Promise.all(
    GROUPS.map(async ({ title, ids }) => ({ title, pages: await Promise.all(ids.map(readPage)) })),
  );

export const readPages = async () => (await readMenu()).flatMap(({ pages }) => pages);
