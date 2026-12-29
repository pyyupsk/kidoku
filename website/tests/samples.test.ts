import { readdirSync, readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { readSample } from '#lib/samples.ts';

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

it.each(samples)('has the right types in $file: $code', ({ code }) => {
  const names = readSample(code).map(({ start, end }) => code.slice(start, end));

  expect(names.length).toBeGreaterThan(0);
  expect(names.filter((name) => !/^['"]?[$\w]+['"]?$/.test(name))).toEqual([]); // each at its place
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
  expect(() => readSample("bot.text('order :item', ({ params }) => params.itm);")).toThrow('2551');
});
