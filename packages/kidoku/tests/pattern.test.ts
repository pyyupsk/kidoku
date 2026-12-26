import { expect, it } from 'vitest';

import { matchPath, matchText } from '#utils/pattern';

it.each([
  { pattern: 'ping', text: 'PING', params: {} },
  { pattern: 'ping', text: 'pinging', params: null },
  { pattern: 'ราคา (บาท)?', text: 'ราคา (บาท)?', params: {} },
  { pattern: 'เปิด 10:30', text: 'เปิด 10:30', params: {} },
  { pattern: 'สั่ง :item', text: 'สั่ง', params: null },
  { pattern: 'สั่ง :item', text: 'สั่ง   เสื้อ', params: { item: 'เสื้อ' } },
  { pattern: 'สั่ง :item', text: 'สั่ง เสื้อ\nกางเกง', params: { item: 'เสื้อ\nกางเกง' } },
  { pattern: 'สั่ง :countชิ้น', text: 'สั่ง 3ชิ้น', params: { count: '3' } },
  { pattern: 'สั่ง :item :size', text: 'สั่ง เสื้อ M ดำ', params: { item: 'เสื้อ', size: 'M ดำ' } },
])('matches "$text" against "$pattern"', ({ pattern, text, params }) => {
  expect(matchText(pattern)(text)).toEqual(params);
});

it.each([
  { pattern: 'buy/:item/:size', path: 'buy/เสื้อ ดำ/M', params: { item: 'เสื้อ ดำ', size: 'M' } },
  { pattern: 'buy/:item/:size', path: 'buy/a%2Fb/M', params: { item: 'a/b', size: 'M' } },
  { pattern: 'buy/:item/:size', path: 'buy/50%/M', params: { item: '50%', size: 'M' } },
  { pattern: 'buy/:item/:size', path: 'buy/a/b/M', params: null },
  { pattern: 'menu', path: 'MENU', params: null },
])('matches the path "$path" against "$pattern"', ({ pattern, path, params }) => {
  expect(matchPath(pattern)(path)).toEqual(params);
});
