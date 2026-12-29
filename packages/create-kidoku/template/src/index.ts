import { Hono } from 'hono';
import { Bot } from 'kidoku';

import { orderCard, size } from '../cards/order';

const bot = new Bot<Env>()
  .follow('Thanks for adding us!')
  .text('ping', 'pong')
  .text('order :item', ({ params }) => orderCard(params))
  .postback(size, ({ params }) => `Size ${params.size}, got it.`)
  .text(({ event }) => `You said: ${event.message.text}`);

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox; // the name must be Inbox

export default app;
