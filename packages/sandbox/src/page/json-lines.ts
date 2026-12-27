import type { Refusal } from '#shared/call';

export type JsonLine = {
  path: string;
  indent: string;
  name?: string;
  value: string;
  isText?: boolean;
};

// The lines of JSON.stringify, and the path of what each one says.
export function readLines(
  value: unknown,
  keys: string[] = [],
  name?: string,
  end = '',
): JsonLine[] {
  const line = { path: keys.join('/'), indent: '  '.repeat(keys.length), name };
  const entries = typeof value === 'object' && value !== null ? Object.entries(value) : [];

  if (entries.length === 0) {
    return [
      { ...line, value: `${JSON.stringify(value)}${end}`, isText: typeof value === 'string' },
    ];
  }

  const isList = Array.isArray(value);
  const [open, close] = isList ? (['[', ']'] as const) : (['{', '}'] as const);

  return [
    { ...line, value: open },
    ...entries.flatMap(([key, child], index) =>
      readLines(
        child,
        [...keys, key],
        isList ? undefined : key,
        index < entries.length - 1 ? ',' : '',
      ),
    ),
    { path: '', indent: line.indent, value: `${close}${end}` },
  ];
}

// An answer that is not JSON shows as it is.
export const readBody = (body: unknown) =>
  typeof body === 'string'
    ? body.split('\n').map((value): JsonLine => ({ path: '', indent: '', value }))
    : readLines(body);

// LINE names a property from the body, from its message, or from the contents of a Flex Message.
function readPath(property: string, message: string) {
  const parent = /messages\[\d+\]/.exec(message)?.[0] ?? '';
  const start = property.startsWith('/') ? `${parent}.contents` : parent;
  const full = property.startsWith('messages') ? property : `${start}/${property}`;

  return full.split(/[.[\]/]+/).filter(Boolean);
}

// The lines that LINE refuses. A property that is missing marks its parent.
export function findWrong(lines: JsonLine[], response: unknown) {
  const { message = '', details = [] } = (response ?? {}) as Refusal;
  const paths = new Set(lines.map(({ path }) => path));
  const wrong = new Set<string>();

  for (const { property } of details) {
    const keys = property ? readPath(property, message) : [];

    while (keys.length > 0 && !paths.has(keys.join('/'))) {
      keys.pop();
    }

    if (keys.length > 0) {
      wrong.add(keys.join('/'));
    }
  }

  return wrong;
}
