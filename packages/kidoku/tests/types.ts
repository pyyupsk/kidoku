import type { messagingApi } from '@line/bot-sdk';

import { action, Bot, buttons, choices, type FlexMessage, image } from '#bot';
import { handoff } from '#handoff';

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

const lines = ['a', 'b'].map((text) => text.toUpperCase());

export const lists = new Bot()
  .text('five', ['1', '2', '3', '4', '5'])
  // @ts-expect-error LINE takes five messages at most
  .text('six', ['1', '2', '3', '4', '5', '6'])
  // @ts-expect-error LINE takes five messages at most
  .text('six', () => ['1', '2', '3', '4', '5', '6'])
  // @ts-expect-error LINE takes five messages at most
  .text(() => Promise.resolve(['1', '2', '3', '4', '5', '6']))
  .text('mixed', ({ event }) => ['1', { type: 'text', text: event.message.text }])
  .text('empty', () => [])
  .text('lines', lines)
  .text('lines', () => Promise.resolve(lines))
  .text('more', () => ['first', ...lines])
  .text('either', ({ event }) => (event.message.text ? ['1', '2'] : 'none'))
  .use(async (_, next) => {
    const answer = await next();

    return Array.isArray(answer) ? answer.slice(0, 5) : answer;
  });

export const pushes = new Bot()
  .text(({ push }) => {
    push('C1', ['1', '2']);
    // @ts-expect-error LINE takes five messages at most
    push('C1', ['1', '2', '3', '4', '5', '6']);
    // @ts-expect-error a push needs a message
    push('C1', null);

    return null;
  })
  .text(async ({ pushNow }) => ((await pushNow('C1', ['1', '2'])) ? 'sent' : null))
  .use(({ push }, next) => {
    push('C1', 'hi');

    return next();
  });

export const chats = new Bot()
  .text(async ({ chat }) => (await chat.get<string>('name')) ?? null)
  // @ts-expect-error the value can be missing
  .text(async ({ chat }) => chat.get<string>('name'))
  // @ts-expect-error a value needs an end
  .use(async ({ chat }, next) => (await chat.set('name', 'a')) ?? next())
  .use(async ({ chat, openChat }, next) => ((await openChat(chat.id).get('off')) ? null : next()));

const person = handoff({ staff: () => 'C1' });

export const plugins = new Bot({ plugins: [person, { onEvent: (_, next) => next() }] })
  .text('help', person.start)
  .postback('help', person.start)
  .on('sticker', person.start)
  .text(async (context) => (context.event.message.text ? person.start(context) : null));

// @ts-expect-error the plugin drops the answer
export const broken = new Bot({ plugins: [{ onEvent: () => {} }] });
// @ts-expect-error the staff chat is missing
handoff({});

export const steps = new Bot()
  .text(async ({ step }) => (await step('id', () => Promise.resolve({ id: 'a' }))).id)
  // @ts-expect-error the result is a number
  .text(({ step }) => step('id', () => 1));

declare const url: string;
declare const links: Record<string, string>;
declare const bubble: messagingApi.FlexBubble;

export const messages = [
  choices(url, links),
  buttons(url, links),
  buttons(`Order ${url}?`, { Web: url, [url]: 'a' }),
  image(url),
  image(`${url}/menu.jpg`),
  image(`https://example.com/${url}.jpg`),
  choices('?', { ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่: 'a' }),
  choices('?', { 'twenty characters 🎉!': 'a' }),
  choices('?', {
    a: '',
    b: '',
    c: '',
    d: '',
    e: '',
    f: '',
    g: '',
    h: '',
    i: '',
    j: '',
    k: '',
    l: '',
    m: '',
  }),
  buttons('?', { a: '', b: '', c: '', d: '' }),
];

export const raw = new Bot()
  .text('cards', { type: 'flex', altText: 'a', contents: { type: 'carousel', contents: [bubble] } })
  .text('cards', () => ({
    type: 'flex',
    altText: 'a',
    contents: { type: 'carousel', contents: lines.map(() => bubble) },
  }))
  // @ts-expect-error LINE takes 12 bubbles at most
  .text('cards', {
    type: 'flex',
    altText: 'a',
    contents: {
      type: 'carousel',
      contents: [
        ...([bubble, bubble, bubble, bubble, bubble, bubble, bubble] as const),
        ...([bubble, bubble, bubble, bubble, bubble, bubble] as const),
      ],
    },
  });

// @ts-expect-error LINE takes 20 characters at most
choices('?', { 'more than 20 characters': 'a' });
// @ts-expect-error LINE takes 20 characters at most
buttons('?', { ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่ที่: 'a' });
// @ts-expect-error LINE takes 4 buttons at most
buttons('?', { a: '', b: '', c: '', d: '', e: '' });
// @ts-expect-error LINE takes 13 buttons at most
choices('?', {
  a: '',
  b: '',
  c: '',
  d: '',
  e: '',
  f: '',
  g: '',
  h: '',
  i: '',
  j: '',
  k: '',
  l: '',
  m: '',
  n: '',
});
// @ts-expect-error LINE needs a button
buttons('?', {});
// @ts-expect-error LINE needs a URL that starts with https://
image('http://example.com/menu.jpg');
// @ts-expect-error LINE needs a URL that starts with https://
image('/menu.jpg');
buttons(
  // @ts-expect-error LINE takes 160 characters at most
  'This text is much too long for the card, because LINE takes 160 characters at most above the buttons, and it refuses the whole message when the text has more than that.',
  { a: 'a' },
);

const hours: FlexMessage = {
  type: 'flex',
  altText: 'Opening hours',
  contents: { type: 'bubble', body: { type: 'box', layout: 'vertical', contents: [] } },
};
bot.text('hours', hours);
export const wrong: FlexMessage = {
  ...hours,
  // @ts-expect-error LINE has no such layout
  contents: { type: 'bubble', body: { type: 'box', layout: 'grid', contents: [] } },
};
