import { expect, it } from 'vitest';

import { checkMessages } from '#server/check/messages';

import answers from './line-answers.json';
import { cases } from './line-cases';

type Refusal = NonNullable<ReturnType<typeof checkMessages>>;

const recorded: Record<string, Refusal | null> = answers;

// Only LINE knows which stickers and coupons exist.
const unknown = new Set(['sticker unknown', 'sticker letters', 'coupon']);
const names = Object.keys(cases).filter((name) => !unknown.has(name));

// LINE counts all the errors, and the checker can stop at the first one of a property.
const readTitle = ({ message }: Refusal) =>
  message
    .replaceAll('\u00A0', ' ')
    .replace(/\d error/, 'error')
    .split(' (line:')[0];

it.each(names)('answers as LINE: %s', (name) => {
  const mine = checkMessages(cases[name]);
  const line = recorded[name];

  expect(mine && readTitle(mine)).toBe(line ? readTitle(line) : undefined);
  expect(mine?.details === undefined).toBe(line?.details === undefined);

  for (const { property, message } of mine?.details ?? []) {
    // The library that checks a Flex Message has its own words.
    const found = line?.details?.some(
      (detail) =>
        name.includes('flex') ||
        (detail.message.toLowerCase() === message.toLowerCase() &&
          (detail.property === undefined || detail.property === property)),
    );

    expect(found, `${property}: ${message}`).toBe(true);
  }
});
