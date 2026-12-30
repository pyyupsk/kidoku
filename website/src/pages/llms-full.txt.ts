import type { APIRoute } from 'astro';

import { readPages } from '#lib/docs.ts';

export const GET: APIRoute = async () =>
  new Response((await readPages()).map(({ markdown }) => markdown).join('\n---\n\n'));
