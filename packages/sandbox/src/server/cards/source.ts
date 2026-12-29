import { createHash } from 'node:crypto';

import { type ESTree, parseSync } from 'vite';

import { readPart } from '#shared/card';

export type Node = ESTree.Expression;

type Names = {
  // The name of the value that the code reads, such as number in {{number}}.
  read: (node: Node | ESTree.PrivateIdentifier) => string | undefined;
  // The code that reads the value with this name.
  write: (name: string) => string | undefined;
};

export type Comment = ReturnType<typeof parseSync>['comments'][number];

export type CardFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

export type Source = {
  // Missing when the card is not a function.
  made?: CardFunction;
  root: ESTree.ObjectExpression;
  names: Names;
  comments: Comment[];
  // The part of the file that makes the card.
  code: string;
};

const LITERALS = new Set(['string', 'number', 'boolean']);

export function refuse(source: string, { start }: { start: number }) {
  const line = source.slice(0, start).split('\n').length;

  return new Error(`This page cannot change the code on line ${line}.`);
}

// Skips the brackets and the types around a value.
export function unwrap(node: Node): Node {
  switch (node.type) {
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
      return unwrap(node.expression);
    default:
      return node;
  }
}

function readNames(param: ESTree.ParamPattern | undefined, code: string): Names {
  if (param?.type === 'Identifier') {
    const write = (name: string) => `${param.name}.${name}`;

    return {
      read: (node) =>
        node.type === 'MemberExpression' &&
        !node.computed &&
        node.object.type === 'Identifier' &&
        node.object.name === param.name
          ? node.property.name
          : undefined,
      write: (name) => (code.includes(write(name)) ? write(name) : undefined),
    };
  }

  const locals = new Map<string, string>();

  for (const property of param?.type === 'ObjectPattern' ? param.properties : []) {
    if (property.type === 'Property' && property.key.type === 'Identifier') {
      const { value } = property;
      const local = value.type === 'AssignmentPattern' ? value.left : value;

      if (local.type === 'Identifier') {
        locals.set(property.key.name, local.name);
      }
    }
  }

  return {
    read: (node) =>
      node.type === 'Identifier'
        ? [...locals].find(([, local]) => local === node.name)?.[0]
        : undefined,
    write: (name) => locals.get(name),
  };
}

function findExport({ body }: ESTree.Program, name: string) {
  for (const statement of body) {
    const declared = statement.type === 'ExportNamedDeclaration' ? statement.declaration : null;

    if (declared?.type === 'FunctionDeclaration' && declared.id?.name === name) {
      return { statement, made: declared };
    }

    if (declared?.type === 'VariableDeclaration') {
      const found = declared.declarations.find(
        ({ id }) => id.type === 'Identifier' && id.name === name,
      );

      if (found?.init) {
        return { statement, made: unwrap(found.init) };
      }
    }
  }

  return undefined;
}

// A function must only return the card, because other statements can change what it returns.
function readResult(body: ESTree.FunctionBody | Node | null) {
  if (body?.type !== 'BlockStatement') {
    return body;
  }

  const [first] = body.body;

  return body.body.length === 1 && first?.type === 'ReturnStatement' ? first.argument : null;
}

export function parseCard(file: string, source: string, name: string): Source {
  const { program, comments } = parseSync(file, source);
  const found = findExport(program, name);

  if (!found) {
    throw refuse(source, { start: 0 });
  }

  const { statement, made } = found;
  const isFunction =
    made.type === 'ArrowFunctionExpression' ||
    made.type === 'FunctionExpression' ||
    made.type === 'FunctionDeclaration';
  const result = isFunction ? readResult(made.body) : made;
  const root = result && unwrap(result);

  if (root?.type !== 'ObjectExpression') {
    throw refuse(source, made);
  }

  const code = source.slice(statement.start, statement.end);

  return {
    root,
    names: readNames(isFunction ? made.params[0] : undefined, code),
    comments,
    code,
    ...(isFunction && { made }),
  };
}

// Whether the value is written as it is, except for the values that the card gets.
export function isPlain(node: Node, names: Names): boolean {
  switch (node.type) {
    case 'Literal':
      return LITERALS.has(typeof node.value);
    case 'UnaryExpression':
      return node.operator === '-' && node.argument.type === 'Literal';
    case 'TemplateLiteral':
      return node.expressions.every((part) => names.read(part) !== undefined);
    default:
      return names.read(node) !== undefined;
  }
}

// Whether the property is written as `name: value`.
export const isField = (property: ESTree.ObjectPropertyKind): property is ESTree.ObjectProperty =>
  property.type === 'Property' &&
  property.kind === 'init' &&
  !property.method &&
  !property.computed;

export const readKey = ({ key }: ESTree.ObjectProperty) =>
  key.type === 'Identifier' ? key.name : String(key.type === 'Literal' && key.value);

function findLocked(source: string, message: unknown, { root, names }: Source) {
  const locked: string[] = [];

  function visit(value: Node, path: string) {
    const node = unwrap(value);

    if (node.type === 'ObjectExpression') {
      for (const property of node.properties) {
        if (!isField(property)) {
          throw refuse(source, property);
        }

        visit(property.value, `${path}/${readKey(property)}`);
      }
    } else if (node.type === 'ArrayExpression') {
      for (const [index, item] of node.elements.entries()) {
        if (!item || item.type === 'SpreadElement') {
          throw refuse(source, item ?? node);
        }

        visit(item, `${path}/${index}`);
      }
    } else if (!isPlain(node, names)) {
      const isChoice = node.type === 'ConditionalExpression' || node.type === 'LogicalExpression';

      if (isChoice || !LITERALS.has(typeof readPart(message, path))) {
        throw refuse(source, node);
      }

      locked.push(path);
    }
  }

  visit(root, '');

  return locked;
}

// Finds what the page can change in a card. `message` is the card that the code makes.
export function readSource(file: string, source: string, name: string, message: unknown) {
  try {
    const card = parseCard(file, source, name);

    return {
      version: createHash('sha256').update(card.code).digest('hex'),
      locked: findLocked(source, message, card),
    };
  } catch (error) {
    return { readOnly: error instanceof Error ? error.message : String(error) };
  }
}
