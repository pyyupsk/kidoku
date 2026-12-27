import { validate } from 'line-flex-message-preview';

import { type Detail, type Fields, isLonger, isObject } from './rules';

type Issue = ReturnType<typeof validate>[number];

const MAX_BUBBLE = 30 * 1024;
const MAX_CAROUSEL = 50 * 1024;

const measure = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

const readPath = (value: unknown, path: string) =>
  path
    .split('/')
    .slice(1)
    .reduce<unknown>((part, key) => (isObject(part) ? part[key] : undefined), value);

// The library counts the marks of a Thai letter as characters, and LINE does not.
function isRefused(message: Fields, { path, severity, message: problem }: Issue) {
  const most = /at most (\d+) characters/.exec(problem)?.[1];

  return severity === 'error' && (!most || isLonger(readPath(message, path), Number(most)));
}

export function checkFlex(message: Fields): Detail[] {
  const [kind, most] =
    isObject(message.contents) && message.contents.type === 'carousel'
      ? ['carousel', MAX_CAROUSEL]
      : ['bubble', MAX_BUBBLE];

  if (measure(message.contents) > most) {
    return [
      {
        message: `Too large flex message. The maximum size of JSON data that defines a ${kind} is ${most / 1024} KB.`,
      },
    ];
  }

  return validate(message)
    .filter((issue) => isRefused(message, issue))
    .map(({ path, message: problem }) => ({
      property: path.replace(/^\/contents/, '') || '/',
      message: problem,
    }));
}
