import { readdirSync, readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { readTypes } from '#lib/types.ts';

// What a short sample leaves out, because the page or the project already has it.
const GIVEN = {
  bot: 'const bot = new Bot<Env>();',
  size: "const size = action('size/:size');",
  orderCard: 'const orderCard = ({ item }: { item: string }) => buttons(item, { S: "size/S" });',
};

const FOLDER = 'src/content/docs';

const samples = readdirSync(FOLDER).flatMap(
  (file) =>
    [...readFileSync(`${FOLDER}/${file}`, 'utf8').matchAll(/```ts([^\n]*)\n(.*?)```/gs)]
      .map(([, meta = '', code = '']) => ({ file, meta, code }))
      .filter(({ meta }) => !meta.includes('config.ts')), // it needs `cf` or Vite
);

function complete(code: string) {
  const sample = code.trimStart().startsWith('.') ? `bot${code}` : code;
  const given = Object.entries(GIVEN)
    .filter(([name]) => !sample.includes(`const ${name} =`))
    .map(([, line]) => line);
  const own = /import \{ ([^}]+) \} from 'kidoku'/.exec(sample)?.[1]?.split(', ') ?? [];
  const names = ['action', 'Bot', 'buttons', 'choices', 'image'].filter(
    (name) => !own.includes(name),
  );

  return [`import { ${names.join(', ')} } from 'kidoku';`, ...given, sample].join('\n');
}

it.each(samples)('has the right types in $file: $code', ({ code }) => {
  expect(() => readTypes(complete(code))).not.toThrow();
});

it('finds a mistake in a sample', () => {
  expect(() =>
    readTypes(complete("bot.text('order :item', ({ params }) => params.itm);")),
  ).toThrow();
});
