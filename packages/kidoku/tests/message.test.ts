import { expect, it } from 'vitest';

import { buttons, choices, image } from '#bot';
import { handoff } from '#handoff';

type Links = Record<string, string>;

const createLinks = (count: number): Links =>
  Object.fromEntries(Array.from({ length: count }, (_, index) => [`${index}`, 'a']));

it.each([
  { name: 'latin', letter: 'a' },
  { name: 'Thai marks', letter: 'ที่' },
  { name: 'emoji', letter: '👩‍💻' },
])('counts the letters of a label like LINE: $name', ({ letter }) => {
  expect(() => choices('?', { [letter.repeat(20)]: 'a' })).not.toThrow();
  expect(() => choices('?', { [letter.repeat(21)]: 'a' })).toThrow('20 characters');
  expect(() => buttons('?', { [letter.repeat(21)]: 'a' })).toThrow('20 characters');
});

it.each([
  { name: 'choices', create: (links: Links) => choices('?', links), most: 13 },
  { name: 'buttons', create: (links: Links) => buttons('?', links), most: 4 },
])('takes 1 to $most buttons in $name', ({ create, most }) => {
  expect(() => create(createLinks(most))).not.toThrow();
  expect(() => create(createLinks(most + 1))).toThrow(`1 to ${most} buttons`);
  expect(() => create(createLinks(0))).toThrow(`1 to ${most} buttons`);
});

it('takes 160 characters above the buttons', () => {
  expect(() => buttons('ที่'.repeat(160), { a: 'a' })).not.toThrow();
  expect(() => buttons('ที่'.repeat(161), { a: 'a' })).toThrow('160 characters');
});

it('refuses a link that LINE refuses', () => {
  const page: string = 'https://example.com/เมนู';

  expect(() => image(page)).toThrow('encodeURI');
  expect(() => image(page.replace('https', 'http'))).toThrow('https://');
  expect(() => buttons('?', { Menu: page })).toThrow('encodeURI');
  expect(() => image(encodeURI(page))).not.toThrow();
  expect(() => buttons('?', { Menu: encodeURI(page), Call: 'tel:021234567' })).not.toThrow();
});

const createHandoff = (resumeButton: string) =>
  handoff({ staff: () => 'C1', texts: { resumeButton } });

it('refuses a long button of the staff card when the Worker starts', () => {
  expect(() => createHandoff('ที่'.repeat(40))).not.toThrow();
  expect(() => createHandoff('ที่'.repeat(41))).toThrow('40 characters');
});
