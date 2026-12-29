import { type ESTree, parseSync } from 'vite';

import { insertAfter, readIndent, replace } from './insert';
import { type CardFunction, type Comment, parseCard } from './source';

const isName = (value: string) =>
  parseSync('name.ts', `export const a = ({ ${value} }) => 0;`).errors.length === 0;

const insert = (source: string, at: number, text: string) =>
  replace(source, { start: at, end: at }, text);

// The members of a type can end with a semicolon, a comma or only a new line.
function addMember(source: string, { start, members }: ESTree.TSTypeLiteral, text: string) {
  const last = members.at(-1);

  if (!last) {
    return insert(source, start + 1, ` ${text} `);
  }

  const mark = /[;,]$/.exec(source.slice(last.start, last.end))?.[0];

  return insert(
    source,
    last.end,
    `${mark ? '' : ';'}${readIndent(source, last)}${text}${mark ?? ''}`,
  );
}

function addToPattern(
  ...[source, pattern, value, comments]: [string, ESTree.ObjectPattern, string, Comment[]]
) {
  const last = pattern.properties.at(-1);

  return last
    ? insertAfter(source, last, value, comments)
    : insert(source, pattern.start + 1, ` ${value} `);
}

function addParameter(
  ...[source, made, value, comments, isTyped]: [string, CardFunction, string, Comment[], boolean]
) {
  const [param] = made.params;

  if (!param) {
    const start = made.typeParameters?.end ?? made.id?.end ?? made.start;
    const type = isTyped ? `: { ${value}: string }` : '';

    return insert(source, source.indexOf('(', start) + 1, `{ ${value} }${type}`);
  }

  if (param.type !== 'ObjectPattern' || param.properties.at(-1)?.type === 'RestElement') {
    return undefined;
  }

  const type = param.typeAnnotation?.typeAnnotation;

  if (!type) {
    return addToPattern(source, param, value, comments);
  }

  // The type comes later in the file, so the pattern does not move.
  return type.type === 'TSTypeLiteral'
    ? addToPattern(addMember(source, type, `${value}: string`), param, value, comments)
    : undefined;
}

// Lets the bot give one more value to the card.
export function addValue(file: string, source: string, name: string, value: string) {
  const { made, names, comments } = parseCard(file, source, name);

  if (names.write(value)) {
    return source;
  }

  if (!isName(value)) {
    throw new Error(`"${value}" cannot be the name of a value.`);
  }

  const added = made && addParameter(source, made, value, comments, /\.tsx?$/.test(file));

  if (!added) {
    throw new Error(`This page cannot add "${value}" to ${name}. Add it in cards/${file} first.`);
  }

  return added;
}
