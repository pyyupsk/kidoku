import type { APIRoute, InferGetStaticPropsType } from 'astro';

import { readPages } from '#lib/docs.ts';

export async function getStaticPaths() {
  return (await readPages()).map(({ id, markdown }) => ({
    params: { page: id },
    props: { markdown },
  }));
}

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = ({ props }) => new Response(props.markdown);
