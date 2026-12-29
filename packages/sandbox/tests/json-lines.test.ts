import { expect, it } from 'vitest';

import { findWrong, readBody, readLines } from '#page/utils/json-lines';

const write = (value: unknown) =>
  readLines(value)
    .map(({ indent, name, value: text }) =>
      [indent, name === undefined ? '' : `${JSON.stringify(name)}: `, text].join(''),
    )
    .join('\n');

const request = {
  replyToken: 'a',
  messages: [
    { type: 'text', text: 'hi' },
    { type: 'template', template: { actions: [{ type: 'uri', uri: 'js:' }] } },
    { type: 'flex', contents: { body: { contents: [{ type: 'text', text: '' }] } } },
  ],
};

const find = (message: string, property?: string) =>
  findWrong(readLines(request), { message, details: [{ message: 'no', property }] });

it('writes the same text as JSON.stringify', () => {
  const values = [request, {}, [], [1, null, true, [], {}], 'a "b"\n', { 'a/b': { c: [{}] } }];

  for (const value of values) {
    expect(write(value)).toBe(JSON.stringify(value, null, 2));
  }
});

it.each([
  ['The request body has 1 error(s)', 'messages[0].text', 'messages/0/text'],
  ['A message (messages[1]) in the', 'template/actions/0/uri', 'messages/1/template/actions/0/uri'],
  [
    'A message (messages[2]) in the',
    '/body/contents/0/text',
    'messages/2/contents/body/contents/0/text',
  ],
  ['A message (messages[2]) in the', '/', 'messages/2/contents'],
])('finds the line that LINE means: %s %s', (message, property, line) => {
  expect(find(message, property)).toEqual(new Set([line]));
});

it('marks the parent when the property is missing', () => {
  expect(find('The request body has 1 error(s)', 'messages[0].quickReply.items')).toEqual(
    new Set(['messages/0']),
  );
});

it('marks nothing when LINE names nothing in the request', () => {
  expect(find('The request body has 1 error(s)')).toEqual(new Set());
  expect(find('The request body has 1 error(s)', 'other')).toEqual(new Set());
  expect(findWrong(readLines(request), 'Not JSON')).toEqual(new Set());
  expect(findWrong(readLines(request), undefined)).toEqual(new Set());
});

it('keeps an answer that is not JSON', () => {
  expect(readBody('Error: "no"\n  at bot').map(({ value }) => value)).toEqual([
    'Error: "no"',
    '  at bot',
  ]);
});
