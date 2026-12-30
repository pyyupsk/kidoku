import { getEntry } from 'astro:content';

// The order of the menu, and of "Next" at the end of each page.
const GROUPS = [
  { title: 'Start', ids: ['index', 'online', 'existing', 'bot-sdk'] },
  { title: 'Build', ids: ['routes', 'answers', 'cards', 'memory', 'staff', 'plugins'] },
  { title: 'Never lose a message', ids: ['reliability', 'reply-token', 'steps', 'deploy'] },
  { title: 'AI', ids: ['ai', 'tools'] },
  { title: 'Sandbox', ids: ['sandbox'] },
  { title: 'Reference', ids: ['bot', 'limits', 'problems'] },
];

async function readPage(id: string) {
  const entry = await getEntry('docs', id);

  if (!entry) {
    throw new Error(`The menu of the docs has "${id}", but there is no such page.`);
  }

  return { entry, title: entry.data.title, href: id === 'index' ? '/docs/' : `/docs/${id}/` };
}

export const readMenu = () =>
  Promise.all(
    GROUPS.map(async ({ title, ids }) => ({ title, pages: await Promise.all(ids.map(readPage)) })),
  );
