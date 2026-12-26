# kidoku

Never leave a customer on read. LINE bots for [Hono](https://hono.dev) and Cloudflare Workers.

In LINE, 既読 (_kidoku_) is the mark that shows that a message was read. A bot that reads a message and then loses it leaves the customer with that mark and no answer. kidoku stores each message in a Durable Object before it tells LINE that the message arrived, so a crash or an outage does not lose it.

```ts
const bot = new Bot<Env>()
  .follow('Thanks for adding us!')
  .text('ping', 'pong')
  .text('order :item', ({ params }) =>
    choices(`Which size of ${params.item}?`, { S: 'size/S', M: 'size/M' }),
  )
  .postback('size/:size', ({ params }) => `Size ${params.size}, got it.`);
```

## Features

- Routes messages like Hono routes requests, with typed parameters.
- Answers once, even if LINE delivers the same event twice.
- Sends the saved answer again if LINE is down, and does not run your handler again for it.
- Continues after the Worker stops in the middle of an answer.
- Pushes the answer if the free reply came too late.
- Runs without `nodejs_compat`.

## Set up a bot

You need a Cloudflare account and a LINE Official Account with the [Messaging API](https://developers.line.biz/en/docs/messaging-api/getting-started/) turned on.

1. Install the packages.

   ```sh
   bun add kidoku hono
   bun add -d cf vite @cloudflare/vite-plugin typescript
   ```

2. Write the bot in `src/index.ts`. The Durable Object must have the name `Inbox`.

   ```ts
   import { Hono } from 'hono';
   import { Bot } from 'kidoku';

   const bot = new Bot<Env>()
     .text('ping', 'pong')
     .text(({ event }) => `You said: ${event.message.text}`);

   const app = new Hono<{ Bindings: Env }>();

   app.post('/webhook', bot.webhook);

   export const Inbox = bot.inbox;

   export default app;
   ```

3. Describe the Worker in `cloudflare.config.ts`.

   ```ts
   import { bindings, defineConfig, exports } from 'cf/config';

   import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

   export default defineConfig({
     worker: {
       name: 'my-line-bot',
       compatibilityDate: '2026-12-17',
       entrypoint,
       env: {
         LINE_CHANNEL_ACCESS_TOKEN: bindings.secret(),
         LINE_CHANNEL_SECRET: bindings.secret(),
       },
       exports: {
         Inbox: exports.durableObject({ storage: 'sqlite' }),
       },
     },
   });
   ```

4. Add the Cloudflare plugin in `vite.config.ts`.

   ```ts
   import { cloudflare } from '@cloudflare/vite-plugin';
   import { defineConfig } from 'vite';

   export default defineConfig({ plugins: [cloudflare()] });
   ```

5. Copy the channel secret and a channel access token from the [LINE Developers Console](https://developers.line.biz/console/) into `.dev.vars`. Do not commit this file.

   ```sh
   LINE_CHANNEL_ACCESS_TOKEN=...
   LINE_CHANNEL_SECRET=...
   ```

6. Deploy the Worker with its secrets.

   ```sh
   bunx cf auth login
   bunx cf deploy --secrets-file .dev.vars
   ```

7. In the LINE Developers Console, set the webhook URL to `https://<your-worker>/webhook`. Turn on "Use webhook" and "Webhook redelivery". With redelivery on, LINE sends a message again if your Worker could not store it.

8. Send `ping` to your account. The bot answers `pong`.

To get the `Env` type, run `bunx cf workers types` and add `.cloudflare/types` to `include` in `tsconfig.json`. The config file imports a `.ts` path, so `tsconfig.json` also needs `"allowImportingTsExtensions": true`.

## Match an event

The first route that matches gives the answer. A route without a pattern matches every event of its kind.

| Method                        | Matches                                                          |
| ----------------------------- | ---------------------------------------------------------------- |
| `.text('order :item', ...)`   | The whole text, in upper or lower case. `:item` can have spaces. |
| `.text(/^#(?<id>\d+)$/, ...)` | A regex. Its named groups are in `params`.                       |
| `.postback('buy/:id', ...)`   | The data of a tapped button. `:id` stops at `/`.                 |
| `.follow(...)`                | A new friend, or a friend who unblocked the account.             |
| `.on('sticker', ...)`         | A sticker, `image`, `video`, `audio`, `file` or `location`.      |

A handler gets `event`, `env` and `params`.

## Give an answer

An answer is a text, a [LINE message object](https://developers.line.biz/en/reference/messaging-api/#message-objects), a list of up to five of them, or `null` for no answer. A handler can return the same values, also from a promise.

```ts
import { Bot, buttons, choices, image } from 'kidoku';

new Bot<Env>()
  .text('menu', ['Today:', image('https://example.com/menu.jpg')])
  .text('contact', buttons('Contact us', { Call: 'tel:021234567', Web: 'https://example.com' }))
  .text('size', choices('Which size?', { S: 'size/S', M: 'size/M' }))
  .text('thanks', null);
```

`choices` shows quick replies, which disappear after a tap. `buttons` shows a card that stays in the chat. A button with a URL or a `tel:` link opens it. Any other value goes to `.postback()`.

If a value in a postback can contain `/`, write it as `%2F`. kidoku turns it back.

```ts
const data = `buy/${'shirt/blue'.replaceAll('/', '%2F')}/M`;
```

## Split a bot

`.route()` adds the routes of another bot. `.use()` adds middleware to the routes after it, so put it before the routes that it protects.

```ts
const staff = new Bot<Env>()
  .use(({ event }, next) => (event.source?.userId === 'U123' ? next() : 'Staff only.'))
  .text('sales', 'We sold 12 shirts today.');

const bot = new Bot<Env>().route(staff).text('ping', 'pong');
```

Middleware runs only when a route matches. It can return its own answer, or change the one from `next()`.

## When something fails

- If your handler throws or LINE is down, kidoku tries again after 1 second, then 2, then 4, for about 18 hours. A new message in the same chat also starts a try.
- If LINE refuses a message with status 400, kidoku logs the reason and stops, because the same message would fail again.
- Your handler can run more than once if it throws, or if the Worker stops before the answer is saved. If the handler takes an order or a payment, use `event.webhookEventId` to make sure that it counts once.
- In rare cases a customer can get the same answer twice. This can happen if the Worker stops just after LINE took a reply and the next try comes more than a minute later.

A reply is free, but LINE accepts it only for about a minute. After that, kidoku sends the answer as a push message, which counts toward the message quota of your account. To turn this off, use `new Bot({ push: false })`. Late answers are then lost.

kidoku deletes a message from storage when the answer is sent. It keeps the event id for a day to recognize a repeat.

## Limits

- LINE allows 13 quick replies, 4 buttons on a card, 20 characters in a label and 300 characters in the data of a button. kidoku does not check these limits. LINE refuses the message, and you see the reason in the log.
- JavaScript puts keys that are whole numbers first, in ascending order. The labels `{ 40: ..., 38: ... }` show as 38, 40.

## License

[MIT](LICENSE)
