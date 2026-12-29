import type { APIRoute } from 'astro';

import { readMenu } from '#lib/docs.ts';
import { writePage } from '#utils/markdown.ts';

export const GET: APIRoute = async () => {
  const pages = (await readMenu()).flatMap((group) => group.pages);

  return new Response(
    pages
      .map(({ entry }) => writePage({ ...entry.data, body: entry.body ?? '' }))
      .join('\n---\n\n'),
  );
};
