import { Hono } from 'hono';
import { Bot } from 'kidoku';

const bot = new Bot<Env>()
  .text('ping', 'pong')
  .text('สั่ง :item', ({ params }) => `รับ ${params.item} แล้วครับ`)
  .text(({ event }) => `You said: ${event.message.text}`);

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox;

export default app;
