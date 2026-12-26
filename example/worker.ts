import { Hono } from 'hono';
import { Bot } from 'kidoku';

const bot = new Bot<Env>().text(({ event }) => `You said: ${event.message.text}`);

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox;

export default app;
