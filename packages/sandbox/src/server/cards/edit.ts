import type { ESTree } from 'vite';

import { type Edit, NAME, NEW_PARTS, splitPath, spreadEdits } from '#shared/card';

import { findComma, insertAfter, replace, type Span } from './insert';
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
import { addValue } from './value';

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

  // A name that the card does not have is only text here, because a later edit takes it away.
  if (!parts.some((part, index) => index % 2 === 1 && names.write(part))) {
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
      return `{{${part}}}`;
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

// Writes a new part as code.
function printPart(value: unknown, source: string): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => printPart(item, source)).join(', ')}]`;
  }

  if (typeof value === 'object' && value) {
    const fields = Object.entries(value).map(([key, item]) => `${key}: ${printPart(item, source)}`);

    return `{ ${fields.join(', ')} }`;
  }

  return typeof value === 'string' ? quote(value, source) : String(value);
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

  if (edit.type === 'add') {
    const part = printPart(NEW_PARTS[edit.kind], source);
    const before = items[index - 1];

    if (node.type !== 'ArrayExpression' || (items.length > 0 && !before)) {
      throw refuse(source, node);
    }

    return before
      ? insertAfter(source, before, part, card.comments)
      : replace(source, { start: node.start + 1, end: node.start + 1 }, part);
  }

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

// Changes only what the edits need. `values` are the names that the card uses after them.
export function editSource(
  ...[file, source, name, edits, values = []]: [string, string, string, Edit[], string[]?]
) {
  const ready = values.reduce((text, value) => addValue(file, text, name, value), source);

  return spreadEdits(edits).reduce(
    (text, edit) => editOnce(text, parseCard(file, text, name), edit),
    ready,
  );
}
