export type Fields = Record<string, unknown>;

export const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null;

// The part of a value at a path such as /contents/body.
export const readPart = (value: unknown, path: string) =>
  path
    .split('/')
    .slice(1)
    .reduce<unknown>((part, key) => (isObject(part) ? part[key] : undefined), value);
