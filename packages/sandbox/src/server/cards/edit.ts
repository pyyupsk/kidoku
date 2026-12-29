import type { ESTree } from 'vite';

import { type Edit, splitPath } from '#shared/card';

import {
  type Comment,
  isField,
  isPlain,
  type Node,
  parseCard,
  readKey,
  refuse,
  type Source,
  unwrap,
} from './source';

type Span = { start: number; end: number };

const NAME = /\{\{(\w+)\}\}/g;

const replace = (source: string, { start, end }: Span, text: string) =>
  source.slice(0, start) + text + source.slice(end);

const findProperty = (node: Node, name: string) =>
  node.type === 'ObjectExpression'
    ? node.properties.find(
        (property): property is ESTree.ObjectProperty =>
          isField(property) && readKey(property) === name,
      )
    : undefined;

function findNode(source: string, { root }: Source, path: string) {
  return path
    .split('/')
    .slice(1)
    .reduce<Node>((node, key) => {
      const item =
        node.type === 'ArrayExpression'
          ? node.elements[Number(key)]
          : findProperty(node, key)?.value;

      if (!item || item.type === 'SpreadElement') {
        throw refuse(source, node);
      }

      return unwrap(item);
    }, root);
}

function print(value: string | boolean, source: string, { names }: Source) {
  if (typeof value === 'boolean') {
    return String(value);
  }

  const parts = value.split(NAME);

  if (parts.length === 1) {
    return quote(value, source);
  }

  const isOnlyName = parts.length === 3 && !parts[0] && !parts[2];
  // Every second part is a name.
  const codes = parts.map((part, index) => {
    if (index % 2 === 0) {
      return part.replaceAll(/[\\`]|\$\{/g, String.raw`\$&`);
    }

    const code = names.write(part);

    if (!code) {
      throw new Error(`The card has no value with the name "${part}".`);
    }

    return isOnlyName ? code : `\${${code}}`;
  });
  const text = codes.join('');

  return isOnlyName ? text : `\`${text}\``;
}

// Uses the quotes that the file uses first.
function quote(value: string, source: string) {
  const text = JSON.stringify(value);

  if (/['"]/.exec(source)?.[0] === '"') {
    return text;
  }

  const inner = text
    .slice(1, -1)
    .replaceAll(String.raw`\"`, '"')
    .replaceAll("'", String.raw`\'`);

  return `'${inner}'`;
}

// The end of the item with its comma. A comma in a comment does not count.
function findComma(source: string, end: number, comments: Comment[]) {
  let at = end;

  while (/\s/.test(source.charAt(at)) || comments.some(({ start }) => start === at)) {
    at = comments.find(({ start }) => start === at)?.end ?? at + 1;
  }

  return source[at] === ',' ? at + 1 : undefined;
}

function removeItem(source: string, items: Span[], index: number, comments: Comment[]) {
  const item = items[index];

  if (!item) {
    return source;
  }

  const comma = findComma(source, item.end, comments);
  const end = comma ?? item.end;
  const indent = /\r?\n[ \t]*$/.exec(source.slice(0, item.start))?.[0];
  const before = items[index - 1];

  if (indent && /^[ \t]*(\r?\n|$)/.test(source.slice(end))) {
    return replace(source, { start: item.start - indent.length, end }, '');
  }

  // The last item in a line also takes the comma before it.
  if (!comma && before && /^\s*,\s*$/.test(source.slice(before.end, item.start))) {
    return replace(source, { start: before.end, end }, '');
  }

  const space = /^[ \t]*/.exec(source.slice(end))?.[0].length ?? 0;

  return replace(source, { start: item.start, end: comma ? end + space : end }, '');
}

function addProperty(source: string, node: ESTree.ObjectExpression, text: string) {
  const last = node.properties.at(-1);

  if (!last) {
    return replace(source, node, `{ ${text} }`);
  }

  const indent = /\r?\n[ \t]*$/.exec(source.slice(0, last.start))?.[0] ?? ' ';

  return replace(source, { start: last.end, end: last.end }, `,${indent}${text}`);
}

function setValue(source: string, card: Source, { path, value }: Edit & { type: 'set' }) {
  const { parent, key } = splitPath(path);
  const node = findNode(source, card, parent);

  if (node.type !== 'ObjectExpression' || !/^[a-z]\w*$/i.test(key)) {
    throw refuse(source, node);
  }

  const property = findProperty(node, key);

  if (property && !isPlain(unwrap(property.value), card.names)) {
    throw refuse(source, property);
  }

  if (value === undefined) {
    return property
      ? removeItem(source, node.properties, node.properties.indexOf(property), card.comments)
      : source;
  }

  const text = print(value, source, card);

  if (!property) {
    return addProperty(source, node, `${key}: ${text}`);
  }

  return property.shorthand
    ? replace(source, property, `${key}: ${text}`)
    : replace(source, unwrap(property.value), text);
}

function editOnce(source: string, card: Source, edit: Edit) {
  if (edit.type === 'set') {
    return setValue(source, card, edit);
  }

  const { parent, key } = splitPath(edit.path);
  const node = findNode(source, card, parent);
  const items =
    node.type === 'ArrayExpression' ? node.elements.filter((item) => item !== null) : [];
  const index = Number(key);

  if (edit.type === 'remove') {
    return removeItem(source, items, index, card.comments);
  }

  const [first, second] = [items[index], items[index + edit.by]].toSorted(
    (a, b) => (a?.start ?? 0) - (b?.start ?? 0),
  );

  if (!first || !second) {
    throw refuse(source, node);
  }

  return [
    source.slice(0, first.start),
    source.slice(second.start, second.end),
    source.slice(first.end, second.start),
    source.slice(first.start, first.end),
    source.slice(second.end),
  ].join('');
}

// Changes only the text of the values in the file, so the rest of the code stays as it is.
export const editSource = (file: string, source: string, name: string, edits: Edit[]) =>
  edits.reduce((text, edit) => editOnce(text, parseCard(file, text, name), edit), source);
