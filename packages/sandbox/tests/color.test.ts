import { expect, it } from 'vitest';

import { printHex, readHsl } from '#page/utils/color';

it.each([
  ['#FF0000', { hue: 0, saturation: 100, lightness: 50 }],
  ['#00FF00', { hue: 120, saturation: 100, lightness: 50 }],
  ['#0000FF', { hue: 240, saturation: 100, lightness: 50 }],
  ['#FF00FF', { hue: 300, saturation: 100, lightness: 50 }],
  ['#808080', { hue: 0, saturation: 0, lightness: 50 }],
  ['#FFFFFF', { hue: 0, saturation: 0, lightness: 100 }],
  ['#000000', { hue: 0, saturation: 0, lightness: 0 }],
])('reads and writes %s', (hex, hsl) => {
  expect(readHsl(hex)).toEqual(hsl);
  expect(printHex(hsl)).toBe(hex);
});

it('starts from a color that people can see when the text is not a color', () => {
  expect(printHex(readHsl('red'))).toBe('#D92626');
});
