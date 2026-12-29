import type { APIRoute, InferGetStaticPropsType } from 'astro';

import { readMenu } from '#lib/docs.ts';
import { writePage } from '#utils/markdown.ts';

export async function getStaticPaths() {
  const pages = (await readMenu()).flatMap((group) => group.pages);

  return pages.map(({ entry }) => ({ params: { page: entry.id }, props: { entry } }));
}

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = ({ props: { entry } }) =>
  new Response(writePage({ ...entry.data, body: entry.body ?? '' }));
