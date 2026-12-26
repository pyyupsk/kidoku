# kidoku

[![NPM version](https://img.shields.io/npm/v/kidoku?label=npm&logo=npm&logoColor=white)](https://www.npmjs.com/package/kidoku)
[![Check](https://github.com/pyyupsk/kidoku/actions/workflows/check.yml/badge.svg)](https://github.com/pyyupsk/kidoku/actions/workflows/check.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflareworkers&logoColor=white)](https://workers.cloudflare.com)
[![License](https://img.shields.io/github/license/pyyupsk/kidoku)](https://github.com/pyyupsk/kidoku/blob/main/LICENSE)

Never leave a customer on read. LINE bots for Hono and Cloudflare Workers.

[🤖 Example bot](https://github.com/pyyupsk/kidoku/blob/main/packages/kidoku/example/worker.ts) · [📝 Changelog](https://github.com/pyyupsk/kidoku/releases) · [🐛 Issues](https://github.com/pyyupsk/kidoku/issues)

## Features

- 💬 Routes messages the way Hono routes requests, with types for `:name` parameters
- 📥 Stores each message in a Durable Object before it tells LINE that the message arrived
- 🔁 Sends the saved answer again when LINE is down, without a second call to your handler
- 🛟 Continues after the Worker stops in the middle of an answer
- ☝️ Answers once when LINE delivers the same event twice
- ⏰ Pushes the answer when the free reply is too late
- 🧹 Deletes a message from storage once the answer is out
- 🪶 No `nodejs_compat`

## Install

You need a Cloudflare account and a LINE Official Account with the [Messaging API](https://developers.line.biz/en/docs/messaging-api/getting-started/) turned on.

```sh
bun add kidoku hono
bun add -D cf vite @cloudflare/vite-plugin typescript
```

## Usage

```ts
// src/index.ts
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
```

```ts
// cloudflare.config.ts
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

```ts
// vite.config.ts
import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [cloudflare()] });
```

For the `Env` type, run `bunx cf workers types`. Then add `.cloudflare/types` to `include` in `tsconfig.json`, and turn on `allowImportingTsExtensions`.

### Deploy

Copy the channel secret and a channel access token from the [LINE Developers Console](https://developers.line.biz/console/) into `.dev.vars`. Keep this file out of Git.

```sh
LINE_CHANNEL_ACCESS_TOKEN=...
LINE_CHANNEL_SECRET=...
```

```sh
bunx cf auth login
bunx cf deploy --secrets-file .dev.vars
```

Then set the webhook URL in the console to `https://<your-worker>/webhook`, and turn on "Use webhook" and "Webhook redelivery". If "Verify" shows an error, read the log of the Worker: kidoku says there when `Inbox` is missing. With redelivery, LINE sends a message again if your Worker could not store it.

Send `ping` to your account. The bot answers `pong`.

## Routes

The first route that matches gives the answer. Without a pattern, a route matches every event of its kind.

| Route                         | Matches                                                         |
| ----------------------------- | --------------------------------------------------------------- |
| `.text('order :item', ...)`   | The whole text, in upper or lower case. `:item` can have spaces |
| `.text(/^#(?<id>\d+)$/, ...)` | A regex, with its named groups in `params`                      |
| `.postback(size, ...)`        | A tap on a button made with that `action()`                     |
| `.follow(...)`                | A new friend, or one who unblocked the account                  |
| `.on('sticker', ...)`         | A `sticker`, `image`, `video`, `audio`, `file` or `location`    |

A handler gets `event`, `env` and `params`, and can be async.

## Answers

An answer is a text, a [LINE message object](https://developers.line.biz/en/reference/messaging-api/#message-objects), a list of up to five of them, or `null` to say nothing:

```ts
import { action, Bot, buttons, choices, image } from 'kidoku';

const size = action('size/:size');

new Bot<Env>()
  .text('menu', ['Today:', image('https://example.com/menu.jpg')])
  .text('contact', buttons('Contact us', { Call: 'tel:021234567', Web: 'https://example.com' }))
  .text('size', choices('Which size?', { S: size({ size: 'S' }), M: size({ size: 'M' }) }))
  .text('thanks', null);
```

`choices` shows quick replies, which disappear after a tap. `buttons` shows a card that stays in the chat. A button with a URL or a `tel:` link opens it, and any other value goes to `.postback()`.

`action` names the data of a button once. TypeScript then checks the button and `params` in `.postback()` against the same pattern, and a value can contain `/`. A plain string such as `'size/S'` works too, but TypeScript does not check it, and you must write `/` in a value as `%2F`.

## Split a bot

`.route()` adds the routes of another bot, and `.use()` adds middleware:

```ts
const staff = new Bot<Env>()
  .use(({ event }, next) => (event.source?.userId === 'U123' ? next() : 'Staff only.'))
  .text('sales', 'We sold 12 shirts today.');

const bot = new Bot<Env>().route(staff).text('ping', 'pong');
```

Middleware covers only the routes after it, so put it before the routes that it protects. It runs when one of them matches.

## When something fails

| What happens                                  | What kidoku does                                                     |
| --------------------------------------------- | -------------------------------------------------------------------- |
| LINE is down, or your handler throws          | Tries again after 1 second, then 2, then 4, for about 18 hours       |
| The Worker stops in the middle of an answer   | Starts again from the stored message                                 |
| The reply token expired, after about 1 minute | Sends a push message, which counts toward your message quota         |
| LINE refuses the message with status 400      | Logs the reason and stops, because the same message would fail again |
| LINE delivers the same event again            | Ignores it. kidoku keeps the id of an answered event for a day       |

To spend no quota on late answers, use `new Bot({ push: false })`. The customer then does not get them.

Your handler can run twice if it throws, or if the Worker stops before the answer is saved. If it takes an order or a payment, use `event.webhookEventId` to count it once.

## Limits

- LINE allows 13 quick replies, 4 buttons on a card, 20 characters in a label and 300 in the data of a button. kidoku does not check these, so read the log if an answer does not arrive
- JavaScript sorts keys that are whole numbers, so the labels `{ 40: ..., 38: ... }` show as 38, 40
- A new message does not wait for an older one that failed, so answers can arrive out of order after LINE was down
- A customer can get the same answer twice if the Worker stops just after LINE took a reply, and the next try comes more than a minute later

## Why?

In LINE, 既読 (_kidoku_) is the mark that shows that a message was read. Many bots tell LINE "got it" first and do the work after that. If the Worker stops or LINE is down at that moment, the message is gone, and the customer sees 既読 and no answer. kidoku stores the message first.

kidoku is not affiliated with LINE or Cloudflare.

## License

[MIT](https://github.com/pyyupsk/kidoku/blob/main/LICENSE) License © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk)
