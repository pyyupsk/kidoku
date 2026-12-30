import { buttons } from '@repo/packages/kidoku/src/message.ts';

/** The sample bot of the home page. Each route has its line of code and its messages. */
export const ROUTES = [
  {
    code: ".follow('Thanks for adding us!')",
    note: 'A new friend',
    answer: 'Thanks for adding us!',
  },
  { code: ".text('ping', 'pong')", customer: 'ping', answer: 'pong' },
  {
    code: ".text('order :item', ({ params }) => `One ${params.item}, got it.`)",
    customer: 'order tea',
    answer: 'One tea, got it.',
  },
  {
    code: ".text('size', buttons('Which size?', { S: 'size/S', M: 'size/M' }))",
    customer: 'size',
    answer: buttons('Which size?', { S: 'size/S', M: 'size/M' }),
  },
  {
    code: ".postback('size/:size', ({ params }) => `Size ${params.size}, got it.`)",
    customer: 'M',
    answer: 'Size M, got it.',
  },
];
