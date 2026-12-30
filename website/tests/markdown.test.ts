import { readdirSync, readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { writePage } from '#utils/markdown.ts';

const read = (path: string) => readFileSync(`dist/${path}`, 'utf8');

it('writes the cards of a chat in words, and links to the other Markdown pages', () => {
  const body = [
    'See [Routes](/docs/routes/#match-a-text), [the start](/docs/) and [LINE](https://line.me/docs/).',
    '```text chat\ncustomer: order\nchoices: Which size? [S] [M]\norder: tea\n```',
    '```ts\nconst order: string;\n```',
  ].join('\n\n');

  expect(writePage({ title: 'Cards', description: 'Send one.', body })).toBe(
    `# Cards

Send one.

All pages: [llms.txt](/llms.txt)

See [Routes](/docs/routes.md#match-a-text), [the start](/docs/index.md) and [LINE](https://line.me/docs/).

\`\`\`text
customer: order
bot: Which size? [S] [M]
bot sends a card: tea [S] [M]
\`\`\`

\`\`\`ts
const order: string;
\`\`\`
`,
  );
});

it('has each page in llms.txt, and each link goes to a file', () => {
  const files = readdirSync('src/content/docs').map((file) => `/docs/${file}`);
  const list = [...read('llms.txt').matchAll(/\]\(https:\/\/kidoku\.fasu\.dev(\/[^)]+)\)/g)].map(
    ([, path = '']) => path,
  );

  expect(list.toSorted()).toEqual([...files, '/llms-full.txt'].toSorted());

  const pages = files.map(read);
  const full = read('llms-full.txt');

  expect(pages.filter((page) => !full.includes(page))).toEqual([]);
  const links = pages.flatMap((page) =>
    page
      .split('](/')
      .slice(1)
      .map((rest) => `/${rest.split(/[#)]/, 1)[0]}`),
  );

  expect(links.length).toBeGreaterThan(20);
  expect(links.filter((path) => ![...files, '/llms.txt', '/llms-full.txt'].includes(path))).toEqual(
    [],
  );
  expect(pages.filter((page) => /```text (chat|timeline)/.test(page))).toEqual([]);
});

it('has each page in the skill for AI agents', () => {
  const skill = readFileSync('../skills/kidoku/SKILL.md', 'utf8');
  const pages = [...skill.matchAll(/^\| .+ \| `([\w-]+)` +\|$/gm)].map(
    ([, page = '']) => `${page}.md`,
  );

  expect(pages.toSorted()).toEqual(readdirSync('src/content/docs').toSorted());
  expect(skill).toContain('kidoku/main/website/src/content/docs/<page>.md');
});
