import { expect, it } from 'vitest';

import { splitText } from '#utils/split';

it.each([
  ['an empty text', '', []],
  ['a short text', 'hi\nyou', ['hi\nyou']],
  ['a text of the largest size', 'a'.repeat(5000), ['a'.repeat(5000)]],
  ['a long text', `${'a'.repeat(5000)}b`, ['a'.repeat(5000), 'b']],
  ['an emoji at the edge', `${'a'.repeat(4999)}😀`, ['a'.repeat(4999), '😀']],
  ['more than five parts', 'a'.repeat(30_000), Array.from({ length: 5 }, () => 'a'.repeat(5000))],
])('splits %s', (_, text, parts) => {
  expect(splitText(text)).toEqual(parts);
});
