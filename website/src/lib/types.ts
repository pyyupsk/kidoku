import { dirname } from 'node:path';

import { createTwoslasher } from 'twoslash/core';
import ts from 'typescript-6';

const ENV = 'interface Env { LINE_CHANNEL_SECRET: string; LINE_CHANNEL_ACCESS_TOKEN: string }';

// TypeScript 7 has no API that twoslash can use, so only this file needs version 6.
const twoslash = createTwoslasher({
  tsModule: ts as never,
  tsLibDirectory: dirname(ts.sys.getExecutingFilePath()),
  vfsRoot: process.cwd(),
  compilerOptions: {
    strict: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    types: [],
    skipLibCheck: true,
  },
});

// The parameters of a method are long, and an editor also cuts them.
function shorten(hover: string) {
  const text = hover.replace('(alias) ', '').replace(/\nimport \w+$/, '');
  const from = text.indexOf('(', text.indexOf(' '));
  const to = text.lastIndexOf('): ');

  return text.includes('\n') && from !== -1 && to > from
    ? `${text.slice(0, from)}(…${text.slice(to)}`
    : text;
}

/** Asks TypeScript about each name. It throws if the code has an error that `@errors` does not name. */
export function readTypes(source: string) {
  const { code, hovers, errors } = twoslash(source, 'ts', { extraFiles: { 'env.d.ts': ENV } });

  return {
    code,
    names: hovers.map(({ start, length, text, docs }) => ({
      start,
      end: start + length,
      type: shorten(text),
      docs: docs?.replaceAll('\n', ' '),
    })),
    errors: errors.map(({ start, length, text, code: number }) => ({
      start: start ?? 0,
      end: (start ?? 0) + (length ?? 0),
      text,
      number,
    })),
  };
}
