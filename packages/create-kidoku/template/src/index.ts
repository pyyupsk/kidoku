import { Hono } from 'hono';
import { action, Bot, choices } from 'kidoku';

const size = action('size/:size');

const bot = new Bot<Env>()
  .follow('Thanks for adding us!')
  .text('ping', 'pong')
  .text('order :item', ({ params }) =>
    choices(`Which size of ${params.item}?`, { S: size({ size: 'S' }), M: size({ size: 'M' }) }),
  )
  .postback(size, ({ params }) => `Size ${params.size}, got it.`)
  .text(({ event }) => `You said: ${event.message.text}`);

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox; // the name must be Inbox

export default app;
