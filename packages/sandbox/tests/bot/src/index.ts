import { Hono } from 'hono';
import { Bot, image } from 'kidoku';

type Env = { LINE_CHANNEL_ACCESS_TOKEN: string; LINE_CHANNEL_SECRET: string };

const bot = new Bot<Env>()
  .text('ping', 'pong')
  .text('menu', ['Today:', image('https://example.com/menu.jpg')])
  .text('push', ({ chat, push }) => {
    push(chat.id, 'pushed');
    push('C-staff', 'for the staff');

    return null;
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
