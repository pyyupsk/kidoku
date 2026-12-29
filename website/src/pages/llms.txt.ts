import type { APIRoute } from 'astro';

import { readMenu } from '#lib/docs.ts';
import { LINKS } from '#lib/links.ts';

const INTRO = `# kidoku

> A TypeScript framework for LINE bots on Cloudflare Workers and Hono. It stores each message before LINE hears that it arrived, so an answer is not lost when LINE is down, the AI is slow or the Worker stops.

The packages are \`kidoku\`, \`@kidoku/ai\` (answers with an agent of the AI SDK) and \`@kidoku/sandbox\` (acts as LINE in the browser while you develop). \`bun create kidoku my-bot\` starts a project.

[All pages in one file](${LINKS.llmsFull})`;

const MORE = `## Optional

- [Examples](${LINKS.examples}): whole bots, one of them with AI
- [Releases](${LINKS.releases}): what changed in each version`;

export const GET: APIRoute = async () => {
  const groups = (await readMenu()).map(({ title, pages }) => {
    const lines = pages.map(
      ({ entry }) => `- [${entry.data.title}](/docs/${entry.id}.md): ${entry.data.description}`,
    );

    return `## ${title}\n\n${lines.join('\n')}`;
  });

  return new Response(`${[INTRO, ...groups, MORE].join('\n\n')}\n`);
};
