import { expect, it } from 'vitest';

import { editSource } from '#server/cards/edit';
import { readSource } from '#server/cards/source';

const order = `import { action } from 'kidoku';

const track = action('track/:number');

// ใบสั่งซื้อ 😀
export const orderCard = ({ number, total: sum = '0' }: { number: string; total?: string }) => ({
  type: 'flex',
  altText: \`ออเดอร์ \${number}\`,
  contents: {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      contents: [
        { type: 'text', text: 'รับแล้ว', wrap: true }, // the title
        {
          type: 'text',
          text: sum, // keep me
        },
        { type: 'button', action: { type: 'postback', label: 'Track', data: track({ number }) } },
      ],
    },
  },
} satisfies object);
`;

const TITLE = '/contents/body/contents/0';
const TOTAL = '/contents/body/contents/1';
const edit = (...changes: Parameters<typeof editSource>[3]) =>
  editSource('order.ts', order, 'orderCard', changes);

it('changes one value and nothing else in the file', () => {
  expect(edit({ type: 'set', path: `${TITLE}/text`, value: "It's ready" })).toBe(
    order.replace("'รับแล้ว'", String.raw`'It\'s ready'`),
  );
});

it('writes the values of a card back as code', () => {
  expect(edit({ type: 'set', path: `${TITLE}/text`, value: 'No. {{number}}: `{{total}}`' })).toBe(
    order.replace("'รับแล้ว'", '`No. ${number}: \\`${sum}\\``'),
  );
  expect(edit({ type: 'set', path: '/altText', value: '{{number}}' })).toBe(
    order.replace('`ออเดอร์ ${number}`', 'number'),
  );
});

const addLine = (index: number) =>
  edit({ type: 'add', path: `/contents/body/contents/${index}`, kind: 'separator' });

it('adds a part after another one, and keeps the comments', () => {
  expect(addLine(1)).toBe(
    order.replace('// the title\n', "// the title\n        { type: 'separator' },\n"),
  );
  expect(addLine(3)).toBe(
    order.replace('({ number }) } },\n', "({ number }) } },\n        { type: 'separator' },\n"),
  );
  expect(() => addLine(9)).toThrow('code on line');
});

const writeList = (contents: string) =>
  `export const a = { contents: ${contents.replace('ITEM', "{ type: 'text' }")} };`;

it.each([
  ['[]', "[{ type: 'separator' }]"],
  ['[ITEM]', "[ITEM, { type: 'separator' }]"],
  ['[ITEM, ]', "[ITEM, { type: 'separator' }, ]"],
  ['[\n  ITEM // one\n]', "[\n  ITEM, // one\n  { type: 'separator' }\n]"],
])('adds a part to %j', (list, wanted) => {
  const index = list.includes('ITEM') ? 1 : 0;

  expect(
    editSource('a.ts', writeList(list), 'a', [
      { type: 'add', path: `/contents/${index}`, kind: 'separator' },
    ]),
  ).toBe(writeList(wanted));
});

const writeCard = (params: string, text: string) =>
  `export const a = ${params} => ({ type: 'flex', altText: ${text} });`;

it.each([
  ['a.ts', '()', '({ x }: { x: string })'],
  ['a.js', '()', '({ x })'],
  ['a.ts', '({}: {})', '({ x }: { x: string })'],
  ['a.ts', '({ b }: { b: string })', '({ b, x }: { b: string; x: string })'],
  [
    'a.ts',
    '({\n  b,\n}: {\n  b: string; // one\n})',
    '({\n  b,\n  x,\n}: {\n  b: string;\n  x: string; // one\n})',
  ],
  ['a.js', '({ b = 1 })', '({ b = 1, x })'],
])('gives a new value to a card in %s with %j', (file, before, after) => {
  const edits = [{ type: 'set', path: '/altText', value: '{{x}}' } as const];
  expect(editSource(file, writeCard(before, "'a'"), 'a', edits, ['x'])).toBe(writeCard(after, 'x'));
});

it('gives a new value to a function', () => {
  const source = "export function a() { return { type: 'flex', altText: 'a' }; }";

  expect(
    editSource('a.ts', source, 'a', [{ type: 'set', path: '/altText', value: '{{x}}' }], ['x']),
  ).toBe("export function a({ x }: { x: string }) { return { type: 'flex', altText: x }; }");
});

it.each(['', '({ b }: Props) =>', '({ ...b }: { b: string }) =>', '(b: { c: string }) =>'])(
  'does not give a new value to a card with %j',
  (start) => {
    const source = `export const a = ${start} ({ type: 'flex', altText: 'a' });`;

    expect(() => editSource('a.ts', source, 'a', [], ['x'])).toThrow('cannot add "x" to a.');
  },
);

it('does not take a word of the language as a name', () => {
  const source = "export const a = () => ({ type: 'flex', altText: 'a' });";

  expect(() => editSource('a.ts', source, 'a', [], ['class'])).toThrow('"class" cannot be');
});

it('adds a property in the style of the object', () => {
  expect(edit({ type: 'set', path: `${TITLE}/size`, value: 'xl' })).toBe(
    order.replace('wrap: true }', "wrap: true, size: 'xl' }"),
  );
  expect(edit({ type: 'set', path: `${TOTAL}/size`, value: 'xl' })).toBe(
    order.replace('text: sum, // keep me', "text: sum, // keep me\n          size: 'xl',"),
  );
});

it('removes a property', () => {
  expect(edit({ type: 'set', path: `${TITLE}/wrap` })).toBe(order.replace(', wrap: true', ''));
  expect(edit({ type: 'set', path: `${TITLE}/size` })).toBe(order);
});

it('keeps the line ends of Windows', () => {
  const windows = order.replaceAll('\n', '\r\n');
  const change = (wanted: Parameters<typeof editSource>[3][number]) =>
    editSource('order.ts', windows, 'orderCard', [wanted]).replaceAll('\r\n', '');

  expect(change({ type: 'set', path: `${TOTAL}/size`, value: 'xl' })).not.toMatch(/[\r\n]/);
  expect(change({ type: 'remove', path: '/contents/body/contents/2' })).not.toMatch(/[\r\n]/);
});

it('moves and removes a part, and keeps the comments', () => {
  const moved = edit({ type: 'move', path: TITLE, by: 1 });
  expect(moved.indexOf('text: sum')).toBeLessThan(moved.indexOf('รับแล้ว'));
  expect(moved).toContain('// keep me');

  const removed = edit({ type: 'remove', path: TITLE });
  expect(removed).not.toContain('รับแล้ว');
  expect(removed).toContain('// the title');
  expect(edit({ type: 'remove', path: '/contents/body/contents/2' })).toBe(
    order.replace(/\n +\{ type: 'button'.*/, ''),
  );
});

it('never writes over code', () => {
  const data = '/contents/body/contents/2/action/data';

  const button = { type: 'button', action: { data: 'track/{{number}}' } };
  const message = { contents: { body: { contents: [{}, {}, button] } } };

  expect(readSource('order.ts', order, 'orderCard', message)).toMatchObject({ locked: [data] });
  expect(() => edit({ type: 'set', path: data, value: 'x' })).toThrow('code');
});

it.each([
  ['a condition', "export const a = ({ x }) => ({ type: 'flex', altText: x ? 'a' : 'b' });"],
  ['a list from code', "export const a = ({ x }) => ({ type: 'flex', contents: x.map(String) });"],
  ['a spread', "export const a = () => ({ type: 'flex', ...base });"],
  ['a part from elsewhere', "export const a = () => ({ type: 'flex', contents: makeBubble() });"],
  ['more than one statement', "export function a() { log(); return { type: 'flex' }; }"],
  ['another file', "export { a } from './b';"],
])('does not edit a card with %s', (_, source) => {
  const message = { type: 'flex', altText: 'a', contents: {} };

  expect(readSource('a.ts', source, 'a', message).readOnly).toMatch(/line 1/);
});

it.each([
  "export function a({ x }) {\n  return { type: 'flex', altText: `a ${x}` };\n}",
  "export const a = { type: 'flex', altText: 'a' };",
  "export const a = (order: Order) => ({ type: 'flex', altText: order.x });",
])('edits a card that is written as %s', (source) => {
  const edited = editSource('a.ts', source, 'a', [{ type: 'set', path: '/altText', value: 'b' }]);

  expect(edited).toContain("altText: 'b'");
});
