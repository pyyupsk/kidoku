import { expect, it } from 'vitest';

import { createRequest, type Describe, describe } from '#lib/approval';

import { readTexts } from './support';

const says = {
  request: describe,
  label: 'Needs approval',
  customer: 'Customer',
  message: 'Message',
  approveButton: 'Allow',
  denyButton: 'Do not allow',
};

const own: Describe = ({ name, text }) => ({
  type: 'box',
  layout: 'vertical',
  contents: [{ type: 'text', text: `${name}: ${text}` }],
});

function read(inputs: unknown[], request: Describe = describe, isForStaff = true) {
  const created = createRequest(
    inputs.map((input) => ({ id: 'a', tool: 'refund', input })),
    { id: 'event-1', asker: { chat: 'U1', name: 'Somchai', text: 'hi' }, isForStaff },
    { ...says, request },
  );

  if (!created) {
    return null;
  }

  const { texts, card } = created;
  const { contents } = card as unknown as { contents: { body: Parameters<typeof readTexts>[0] } };

  return { texts, card: readTexts(contents.body) };
}

it('shows every value that the tool gets, without empty texts', () => {
  const input = { amount: 500, note: '', to: { bank: 'A' }, tags: ['x'], none: null };

  expect(read([input])?.card).toEqual([
    'Needs approval',
    'refund',
    'Customer',
    'Somchai',
    'amount',
    '500',
    'note',
    '""',
    'to',
    '{"bank":"A"}',
    'tags',
    '["x"]',
    'none',
    'null',
    'Message',
    'hi',
  ]);
  expect(read(['all'])?.card).toContain('all');
});

it('does not let the input of the model replace the name of the customer', () => {
  expect(read([{ Customer: 'Somsri' }])?.card).toEqual(
    expect.arrayContaining(['Somchai', 'Somsri']),
  );
});

it('shows the customer only the work, because they know the rest', () => {
  expect(read([{ amount: 1 }], describe, false)?.card).toEqual([
    'Needs approval',
    'refund',
    'amount',
    '1',
  ]);
});

it('takes your own title and rows, or your own card', () => {
  expect(read([1], () => ({ title: 'Pay back', rows: { Money: '1 baht' } }))?.card).toEqual(
    expect.arrayContaining(['Pay back', 'Money', '1 baht', 'Somchai']),
  );

  expect(read([1], own)?.card).toEqual(['Somchai: hi']);
});

it('shows all the work of one step in one card', () => {
  expect(read([{ amount: 1 }, { amount: 2 }])?.card).toEqual(expect.arrayContaining(['1', '2']));
});

it.each([
  ['one long input', [{ reason: 'ก'.repeat(9000) }]],
  ['many inputs', Array.from({ length: 5 }, () => ({ reason: 'ก'.repeat(1900) }))],
  ['many rows', [Object.fromEntries(Array.from({ length: 250 }, (_, row) => [`k${row}`, row]))]],
])('sends the input as text before the card when the card is too large for %s', (_, inputs) => {
  const { texts, card } = read(inputs) ?? { texts: [], card: [] };

  expect(texts.join('')).toBe(
    inputs
      .map((input) =>
        ['refund', ...Object.entries(input).map(([name, value]) => `${name}: ${value}`)].join('\n'),
      )
      .join('\n\n'),
  );
  expect(card.slice(0, 4)).toEqual(['Needs approval', 'refund', 'Customer', 'Somchai']);
  expect(card.slice(-2)).toEqual(['Message', 'hi']);
  expect(card).not.toContain('reason');
});

it('makes no card when the input does not fit in four messages before it', () => {
  const free = 20_000 - 'refund\nreason: '.length;

  expect(read([{ reason: 'ก'.repeat(free) }])?.texts.join('')).toHaveLength(20_000);
  expect(read([{ reason: 'ก'.repeat(free + 1) }])).toBeNull();
});
