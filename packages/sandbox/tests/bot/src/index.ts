import { Hono } from 'hono';
import { action, Bot, buttons, choices, image } from 'kidoku';
import { handoff } from 'kidoku/handoff';

type Env = { LINE_CHANNEL_ACCESS_TOKEN: string; LINE_CHANNEL_SECRET: string };

const size = action('size/:size');
const person = handoff<Env>({ staff: () => 'C-staff' });

const pushAgain = () =>
  fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-line-retry-key': 'again' },
    body: JSON.stringify({ to: 'C-again', messages: [{ type: 'text', text: 'once' }] }),
  });

const bot = new Bot<Env>({ plugins: [person] })
  .follow('Thanks for adding us!')
  .text('ping', 'pong')
  .text('menu', ['Today:', image('https://example.com/menu.jpg')])
  .text('push', ({ chat, push }) => {
    push(chat.id, 'pushed');
    push('C-other', 'for another group');

    return null;
  })
  .text('order', choices('Which size?', { S: size({ size: 'S' }) }))
  .postback(size, ({ params }) => `Size ${params.size}`)
  .text('contact', buttons('Contact us', { Call: 'tel:021234567' }))
  .text('site', buttons('Our site', { Open: 'https://example.com/shop' }))
  .text('sticker', { type: 'sticker', packageId: '446', stickerId: '1988' })
  .text('shelf', {
    type: 'template',
    altText: 'Our drinks',
    template: {
      type: 'carousel',
      columns: ['Tea', 'Coffee', 'Cocoa'].map((name) => ({
        text: `${name} of the day`,
        actions: [{ type: 'message', label: `Buy ${name}`, text: `buy ${name}` }],
      })),
    },
  })
  .text('gallery', {
    type: 'template',
    altText: 'Our shop',
    template: {
      type: 'image_carousel',
      columns: ['Front', 'Garden'].map((label) => ({
        imageUrl: 'https://example.com/shop.jpg',
        action: { type: 'message', label, text: `see ${label}` },
      })),
    },
  })
  .on('image', async ({ event }) => {
    const url = `https://api-data.line.me/v2/bot/message/${event.message.id}/content`;
    const response = await fetch(url);
    const { byteLength } = await response.arrayBuffer();

    return `Got ${response.headers.get('content-type')} of ${byteLength} bytes`;
  })
  .on('sticker', ({ event: { message } }) => `Got ${message.packageId}/${message.stickerId}`)
  .on('location', ({ event: { message } }) => `Got ${message.latitude}, ${message.longitude}`)
  .text('where', {
    type: 'text',
    text: 'Where are you?',
    quickReply: {
      items: [
        { type: 'action', action: { type: 'location', label: 'Send a location' } },
        { type: 'action', action: { type: 'cameraRoll', label: 'Send a photo' } },
      ],
    },
  })
  .text('silent', null)
  .text('later', ({ push }) => {
    push('C-other', 'for another group');

    return null;
  })
  .text('person', person.start)
  .text('chat id', ({ chat }) => chat.id)
  .text('long', ({ push }) => {
    push('C-other', 'a'.repeat(5001));

    return ['fine', 'a'.repeat(5001)];
  })
  .text('again', async () => {
    const first = await pushAgain();
    const second = await pushAgain();

    return `LINE answered ${first.status}, ${second.status}`;
  })
  .text('late', async () => {
    const response = await fetch('https://api.line.me/v2/bot/message/reply', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ replyToken: 'used', messages: [{ type: 'text', text: 'late' }] }),
    });

    return `LINE answered ${response.status}`;
  })
  .text('name', async ({ event }) => {
    const response = await fetch(`https://api.line.me/v2/bot/profile/${event.source?.userId}`);
    const { displayName }: { displayName: string } = await response.json();

    return displayName;
  });

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox;

export default app;
