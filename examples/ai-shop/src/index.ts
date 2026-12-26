import { Hono } from 'hono';
import { Bot } from 'kidoku';

import { assistant, person } from './assistant';

const bot = new Bot<Env>({ plugins: [person, assistant] })
  .follow('Hello! Ask me about our T-shirts.')
  .text('chat id', ({ chat }) => chat.id) // write this in the group of your staff to get STAFF_GROUP
  .use(({ event }, next) => (event.source?.type === 'user' ? next() : null)) // stay silent in groups
  .text('talk to a person', person.start) // works even when the model is down
  .text(assistant.answer);

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox; // the name must be Inbox

export default app;
