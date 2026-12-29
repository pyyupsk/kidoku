import { readdirSync, readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { readTypes } from '#lib/types.ts';

// What a short sample leaves out, because the page or the project already has it.
const PROJECT = `declare global { interface Env { STAFF_GROUP: string; AI: any; ANTHROPIC_API_KEY: string } }
declare function createOrder(env: Env, item: string, id: string): Promise<number>;
declare function sendReceipt(env: Env, id: number): Promise<void>;
declare function saveItem(item: string): Promise<void>;
declare function orderShirt(
  env: Env,
  order: { customer: string; size: string; key: string },
): Promise<string>;
declare function payBack(
  env: Env,
  refund: { customer: string; amount: number; key: string },
): Promise<string>;`;

const GIVEN = {
  bot: 'const bot = new Bot<Env>();',
  size: "const size = action('size/:size');",
  createModel: "declare const createModel: (env: Env) => import('ai').LanguageModel;",
  createAgent: "declare const createAgent: (env: Env) => import('ai').ToolLoopAgent;",
  orderCard: 'const orderCard = ({ item }: { item: string }) => buttons(item, { S: "size/S" });',
};

const FOLDER = 'src/content/docs';

const FILES = [
  ...readdirSync(FOLDER).map((file) => `${FOLDER}/${file}`),
  '../skills/kidoku/SKILL.md',
];

const samples = FILES.flatMap(
  (file) =>
    [...readFileSync(file, 'utf8').matchAll(/```ts([^\n]*)\n(.*?)```/gs)]
      .map(([, meta = '', code = '']) => ({ file, meta, code }))
      .filter(({ meta }) => !meta.includes('config.ts')), // it needs `cf` or Vite
);

function complete(code: string) {
  const sample = (code.trimStart().startsWith('.') ? `bot${code}` : code).replace(
    /import \{ orderCard \} from .+\n/,
    '', // the file is in the project, not here
  );
  const given = Object.entries(GIVEN)
    .filter(([name]) => !sample.includes(`const ${name} =`))
    .map(([, line]) => line);
  const own = /import \{ ([^}]+) \} from 'kidoku'/.exec(sample)?.[1]?.split(', ') ?? [];
  const names = ['action', 'Bot', 'buttons', 'choices', 'image'].filter(
    (name) => !own.includes(name),
  );

  return [`import { ${names.join(', ')} } from 'kidoku';`, PROJECT, ...given, sample].join('\n');
}

it.each(samples)('has the right types in $file: $code', ({ code }) => {
  expect(() => readTypes(complete(code))).not.toThrow();
});

const read = (file: string) => readFileSync(file, 'utf8').replace('${minutes}', '30');

it('draws the card of handoff() with the texts that it has', () => {
  const [, texts = ''] = /const HANDOFF = \{(.+?)\n\};/s.exec(read('src/lib/chat.ts')) ?? [];
  const source = read('../packages/kidoku/src/handoff.ts').replaceAll('`', "'");
  const lines = texts.split('\n').filter((line) => line.trim());

  expect(lines).toHaveLength(5);
  expect(lines.filter((line) => !source.includes(line.trim()))).toEqual([]);
});

it('names only errors that the log can have', () => {
  const page = readFileSync(`${FOLDER}/problems.md`, 'utf8').split('## What the log says')[1] ?? '';
  const texts = [...page.matchAll(/^\| `([^`]+)`/gm)].map(([, text = '']) => text);
  const source = ['kidoku', 'ai']
    .flatMap((name) => {
      const folder = `../packages/${name}/src`;

      return readdirSync(folder, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.ts'))
        .map((file) => readFileSync(`${folder}/${file}`, 'utf8'));
    })
    .join('\n');

  expect(texts.length).toBeGreaterThan(15);
  expect(
    texts.filter((text) => !source.includes(text.replace(/answered \d+/, 'answered ${status}'))),
  ).toEqual([]);
});

it('finds a mistake in a sample', () => {
  expect(() =>
    readTypes(complete("bot.text('order :item', ({ params }) => params.itm);")),
  ).toThrow();
});
