import { action, Bot, choices } from '#bot';

// Only `tsc` reads this file. Each line marked as an error must stay one.
export const bot = new Bot()
  .text('สั่ง :countชิ้น :size_2', ({ params }) => params.count + params.size_2)
  // @ts-expect-error the pattern has no such name
  .text('สั่ง :item', ({ params }) => params.size)
  // @ts-expect-error a time is not a name
  .text('เปิด 10:30', ({ params }) => params['30'])
  // @ts-expect-error the handler returns nothing
  .text('ping', () => {})
  // @ts-expect-error a handler without a pattern has no names
  .text(({ params }) => params.item)
  .postback('buy/:item/:size', ({ params, event }) => [
    params.item + params.size,
    event.postback.data,
  ])
  // @ts-expect-error a tap has no message
  .postback(({ event }) => event.message.text)
  .follow(({ event }) => (event.follow.isUnblocked ? null : 'hi'))
  .on('location', ({ event }) => `${event.message.latitude}`)
  // @ts-expect-error a sticker has no place
  .on('sticker', ({ event }) => `${event.message.latitude}`)
  // @ts-expect-error text has its own method
  .on('text', 'hi')
  .use(({ event }, next) => (event.type === 'follow' ? null : next()))
  // @ts-expect-error the middleware drops the answer
  .use(async (_, next) => {
    await next();
  })
  .text(/^#(?<id>\d+)$/, ({ params }) => params.id ?? null)
  // @ts-expect-error a group can be missing
  .text(/^#(?<id>\d+)?$/, ({ params }) => params.id.trim())
  // @ts-expect-error LINE has no such message
  .text('ping', { type: 'nope' })
  // @ts-expect-error the answer is missing
  .text('ping');

const buy = action('buy/:item/:size');
const help = action('help');

export const question = choices('?', { S: buy({ item: 'shirt', size: 'S' }), Help: help() });

// @ts-expect-error the size is missing
buy({ item: 'shirt' });
// @ts-expect-error the pattern has no such name
buy({ item: 'shirt', size: 'S', color: 'red' });
// @ts-expect-error the pattern has no names
help({ item: 'shirt' });
// @ts-expect-error an action needs a call
choices('?', { Help: help });

export const taps = new Bot()
  .postback(buy, ({ params }) => params.item + params.size)
  .postback(help, 'We are here.')
  // @ts-expect-error the pattern has no such name
  .postback(buy, ({ params }) => params.color);
