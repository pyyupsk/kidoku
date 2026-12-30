# kidoku

[![NPM version](https://img.shields.io/npm/v/kidoku?label=npm&logo=npm&logoColor=white)](https://www.npmjs.com/package/kidoku)
[![Check](https://github.com/pyyupsk/kidoku/actions/workflows/check.yml/badge.svg)](https://github.com/pyyupsk/kidoku/actions/workflows/check.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflareworkers&logoColor=white)](https://workers.cloudflare.com)
[![License](https://img.shields.io/github/license/pyyupsk/kidoku)](https://github.com/pyyupsk/kidoku/blob/main/LICENSE)

Never leave a customer on read. kidoku is a TypeScript framework for LINE bots on Cloudflare Workers and Hono. It uses the LINE Messaging API, sends an answer again when LINE is down, and still answers when the AI is slow and the reply token expired.

- ภาษาไทย: เฟรมเวิร์ก TypeScript สำหรับสร้าง LINE bot และแชทบอท LINE OA บน Cloudflare Workers กับ Hono ถ้า AI ตอบช้าจน reply token หมดอายุ บอทจะส่งคำตอบเป็น push message แทน
- 日本語: Cloudflare Workers と Hono で LINE Bot（LINE公式アカウント）を作る TypeScript フレームワークです。AI の返信が遅くて replyToken の期限が切れても、プッシュメッセージで返信します。
- 繁體中文：用 Cloudflare Workers 和 Hono 製作 LINE Bot（LINE 官方帳號）的 TypeScript 框架。AI 回覆太慢、reply token 過期時，會改用推播訊息回覆。

[📖 Docs](https://kidoku.fasu.dev/docs/) · [🤖 Basic bot](https://github.com/pyyupsk/kidoku/tree/main/examples/basic#readme) · [🛍️ AI shop](https://github.com/pyyupsk/kidoku/tree/main/examples/ai-shop#readme) · [📝 Changelog](https://github.com/pyyupsk/kidoku/releases) · [🐛 Issues](https://github.com/pyyupsk/kidoku/issues)

## Features

- 💬 Routes messages the way Hono routes requests, with types for `:name` parameters
- 📥 Stores each message in a Durable Object before it tells LINE that the message arrived
- 🔁 Sends the saved answer again when LINE is down, without a second call to your handler
- 🛟 Continues after the Worker stops in the middle of an answer
- ☝️ Answers once when LINE delivers the same event twice
- ⏰ Sends a push message when the reply token expired
- 🤖 Answers with an AI agent, through [`@kidoku/ai`](#answer-with-ai)
- 🙋 Hands a chat over to a person, and stays silent until they are done
- 🧹 Deletes a message from storage once the answer is out
- 🧪 Runs in a [sandbox](https://github.com/pyyupsk/kidoku/tree/main/packages/sandbox#readme) in your browser, without a LINE account
- 🎨 Shows your Flex Messages in the sandbox, where you can change them and save them in your code
- 🪶 No `nodejs_compat`

## Start a bot

```sh
bun create kidoku my-bot
cd my-bot
bun install
bun run dev
```

Open the URL after "Sandbox" and send `ping`. The bot answers `pong`. Send `order tea` to get a card with buttons. `npm create kidoku my-bot` works too.

The [sandbox](https://github.com/pyyupsk/kidoku/tree/main/packages/sandbox#readme) acts as LINE on your computer. It shows each call to LINE, refuses a message that LINE refuses, and can simulate a problem, for example that LINE is down.

## Put the bot online

You need a Cloudflare account and a LINE Official Account with the [Messaging API](https://developers.line.biz/en/docs/messaging-api/getting-started/) turned on. Write the access token and the secret of your account in `.dev.vars`, and then run:

```sh
bun run login
bun run deploy
```

In the [LINE Developers Console](https://developers.line.biz/console/), set the webhook URL to `https://<your-worker>/webhook`, and turn on "Use webhook" and "Webhook redelivery". With redelivery, LINE sends a message again if your Worker could not store it. Then send `ping` to your account.

In Thailand, an account that uses the Reply API must [register with LINE](https://lineforbusiness.com/th/news/20261221) from February 1, 2027.

## Usage

```ts
// src/index.ts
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
```

The card is in its own file, so you can also change it in the browser. Select "Cards" in the [sandbox](https://github.com/pyyupsk/kidoku/tree/main/packages/sandbox#see-your-cards), and "Save" writes your edits into this file:

```ts
// cards/order.ts
import { action, type FlexMessage } from 'kidoku';

export const size = action('size/:size');

export const orderCard = ({ item }: { item: string }): FlexMessage => ({
  type: 'flex',
  altText: `Which size of ${item}?`,
  contents: {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        { type: 'text', text: item, weight: 'bold', size: 'xl', wrap: true },
        { type: 'text', text: 'Which size?', color: '#5B6470' },
      ],
    },
    footer: {
      type: 'box',
      layout: 'horizontal',
      spacing: 'sm',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#0B7A3B',
          action: { type: 'postback', label: 'S', data: size({ size: 'S' }), displayText: 'S' },
        },
        {
          type: 'button',
          style: 'primary',
          color: '#0B7A3B',
          action: { type: 'postback', label: 'M', data: size({ size: 'M' }), displayText: 'M' },
        },
      ],
    },
  },
});
```

To add kidoku to an app that you have, run `bun add kidoku` and copy the `Inbox` export and the settings in `cloudflare.config.ts` from the [template](https://github.com/pyyupsk/kidoku/tree/main/packages/create-kidoku/template). To chat with it in the browser, also [add the sandbox](https://github.com/pyyupsk/kidoku/tree/main/packages/sandbox#set-up). If "Verify" in the console shows an error, read the log of the Worker: kidoku says there when `Inbox` is missing.

## Routes

The first route that matches gives the answer. Without a pattern, a route matches every event of its kind.

| Route                         | Matches                                                         |
| ----------------------------- | --------------------------------------------------------------- |
| `.text('order :item', ...)`   | The whole text, in upper or lower case. `:item` can have spaces |
| `.text(/^#(?<id>\d+)$/, ...)` | A regex, with its named groups in `params`                      |
| `.postback(size, ...)`        | A tap on a button made with that `action()`                     |
| `.follow(...)`                | A new friend, or one who unblocked the account                  |
| `.on('sticker', ...)`         | A `sticker`, `image`, `video`, `audio`, `file` or `location`    |

A handler gets `event`, `env`, `params`, `push`, `pushNow`, `chat`, `openChat` and `step`, and can be async.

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

LINE refuses a whole message when one part is too long, so the customer gets no answer. `choices` takes 13 buttons and `buttons` takes 4, with labels of up to 20 characters. The text of `buttons` has up to 160 characters, and a Flex carousel has up to 12 bubbles. TypeScript shows a mistake in the text that you write in your code. For values that only the running code knows, `choices`, `buttons` and `image` throw an error, and kidoku runs the handler again later, as for any error in a handler. A Thai letter with its marks counts as one character.

If you write a Flex Message in its own function or file, use the type `FlexMessage` from `kidoku`, as `cards/order.ts` does.

`action` names the data of a button once. TypeScript then checks the button and `params` in `.postback()` against the same pattern, and a value can contain `/`. A plain string such as `'size/S'` works too, but TypeScript does not check it, and you must write `/` in a value as `%2F`.

## Remember something

`chat` remembers values for one chat, for example the question that the customer must answer next:

```ts
new Bot<Env>()
  .text('order', async ({ chat }) => {
    await chat.set('asked', 'size', { minutes: 10 });

    return 'Which size?';
  })
  .text(async ({ chat, event }) => {
    if ((await chat.get<string>('asked')) !== 'size') {
      return null;
    }

    await chat.delete('asked');

    return `One shirt, size ${event.message.text}.`;
  });
```

kidoku saves the changes together with the answer, so if your handler fails, nothing changes and the next run starts from the same values. After the given minutes, kidoku deletes the value. A value can be anything that `structuredClone` copies, up to 8 MB.

A group has one memory for all its members. TypeScript trusts the type that you give to `get`, so use the same type in `set`.

`openChat(id)` opens the memory of another chat, with the same `get`, `set` and `delete`. It saves each change at once, so a change stays even if your handler fails later. `chat.id` is the id of the current chat.

## Do work once

If a handler fails, kidoku runs it again from the start. Put work that must not happen twice in a `step`:

```ts
new Bot<Env>().text('order :item', async ({ env, event, params, step }) => {
  const id = await step('order', () => createOrder(env, params.item, event.webhookEventId));
  await step('email', () => sendReceipt(env, id));

  return `Your order is ${id}.`;
});
```

kidoku saves the result of each step at once. If `sendReceipt` fails, the next run gets the saved `id` and does not create a second order.

- Give each step of a handler its own name. In a loop, put the item in the name, for example `` `save ${item.id}` ``
- A result can be anything that `structuredClone` copies, up to 8 MB, so return `await response.json()` and not the `Response`. If kidoku cannot save a result, it logs the reason and does not run the handler again. The customer then gets no answer
- Each step has 2 minutes, and so has the work between two steps. After that, kidoku runs the handler again, but it cannot stop the old code. Give your own `fetch` calls a shorter limit, for example `signal: AbortSignal.timeout(10_000)`
- Do not call `push` or `chat.set` in a step, because the next run skips them. Call them after it
- A step can still run twice if it takes more than 2 minutes, or if the Worker stops after the work is done and before the result is saved. For payments, also send an id such as `event.webhookEventId` to the other service, so that it can refuse the second request

## Tell another chat

`push` sends a message to another chat, for example to a group of your staff:

```ts
new Bot<Env>().text('talk to a person', ({ env, push }) => {
  push(env.STAFF_GROUP, 'A customer wants to talk to a person.');

  return 'One moment, please.';
});
```

kidoku saves the push together with the answer, so it goes out once even if your handler fails and runs again. If LINE is down, kidoku tries again, as it does for an answer. A push counts toward your message quota.

To know if LINE accepts the message before you answer, use `pushNow`. It returns `false` when LINE refuses the message, for example because the id is wrong or your quota is empty:

```ts
new Bot<Env>().text('talk to a person', async ({ env, pushNow }) => {
  const isSent = await pushNow(env.STAFF_GROUP, 'A customer wants to talk to a person.');

  return isSent ? 'One moment, please.' : 'Sorry, nobody is here now.';
});
```

It also goes out once. When the handler runs again, kidoku counts the messages to each chat and does not compare their text. So if the choice of the message can change, make it in a `step`. If LINE is down, the handler fails, and kidoku runs it again later. LINE does not say if someone read the message, or if a user blocked you.

`push` and `pushNow` take the id of a user, a group or a room. To find the id of a group, add the bot to it and log `event.source` when someone writes there.

## Hand over to a person

The `handoff` plugin stops the bot in one chat, so that your staff can answer there:

```ts
import { Bot } from 'kidoku';
import { handoff } from 'kidoku/handoff';

const person = handoff<Env>({ staff: (env) => env.STAFF_GROUP });

const bot = new Bot<Env>({ plugins: [person] })
  .text('talk to a person', person.start)
  .text(({ event }) => `You said: ${event.message.text}`);
```

`person.start` pushes a card with the name and last message of the customer to the staff chat, and then asks the customer to wait. The bot then ignores this customer for 30 minutes, and your staff answer in the LINE Official Account Manager. The card has two buttons: one starts the bot again, and the other pauses it for 30 more minutes. The buttons work only in the staff chat.

If LINE refuses the card, for example because the id of the chat is wrong, the customer gets `texts.unreachable` and the bot stays on.

Set another time with `minutes`, and your own words with `texts`:

```ts
const person = handoff<Env>({
  staff: (env) => env.STAFF_GROUP,
  minutes: 60,
  texts: {
    wait: 'รอสักครู่นะคะ พนักงานกำลังมา',
    unreachable: 'ขออภัยค่ะ ตอนนี้ติดต่อพนักงานไม่ได้ ลองใหม่อีกครั้งนะคะ',
    label: 'ขอคุยกับพนักงาน',
    message: 'ลูกค้าพิมพ์ว่า',
    note: 'บอทหยุดตอบแชทนี้ 60 นาที คุยเสร็จแล้วกดเปิดบอท',
    resumeButton: 'เปิดบอท',
    pauseButton: 'หยุดบอทต่อ',
    resumed: 'เปิดบอทแล้วค่ะ',
    paused: 'หยุดบอทต่ออีก 60 นาทีค่ะ',
  },
});
```

To design the card yourself, return a box of a [Flex Message](https://developers.line.biz/en/docs/messaging-api/using-flex-messages/) from `request`. kidoku puts the two buttons under it:

```ts
const person = handoff<Env>({
  staff: (env) => env.STAFF_GROUP,
  texts: {
    request: ({ name, text }) => ({
      type: 'box',
      layout: 'vertical',
      contents: [
        { type: 'text', text: name, size: 'xl', weight: 'bold' },
        { type: 'text', text: text || 'No text', wrap: true },
      ],
    }),
  },
});
```

LINE refuses a card with an empty text, and `text` is empty when the customer sent a sticker or an image. If LINE refuses your card, kidoku logs the reason and sends the default one. Try your card in the [sandbox](https://github.com/pyyupsk/kidoku/tree/main/packages/sandbox#readme) first.

LINE gives the name of a friend or a group member. If it does not give one, `name` is the end of the chat id, such as `…2345`.

kidoku ignores the messages that arrive in the pause, and does not answer them later.

## Answer with AI

[`@kidoku/ai`](https://github.com/pyyupsk/kidoku/tree/main/packages/ai#readme) answers messages with an agent of the AI SDK, and remembers each chat.

## Write a plugin

A plugin runs around the routes, for every event that kidoku can answer, even when no route matches:

```ts
import { Bot, type Plugin } from 'kidoku';

const timer: Plugin<Env> = {
  async onEvent({ event }, next) {
    const start = Date.now();
    const answer = await next();
    console.log(`${event.type}: ${Date.now() - start} ms`);

    return answer;
  },
};

const bot = new Bot<Env>({ plugins: [timer] }).text('ping', 'pong');
```

`onEvent` gets the same tools as a handler, without `params`. Return an answer, or call `next()` to continue. The first plugin in the list runs first. Put the plugins on the bot that has the webhook, because `.route()` does not copy them.

Do not import from `kidoku/card`. It is for `@kidoku/ai`, and it can change in any version.

## Split a bot

`.route()` adds the routes of another bot, and `.use()` adds middleware:

```ts
const staff = new Bot<Env>()
  .use(({ event }, next) => (event.source?.userId === 'U123' ? next() : 'Staff only.'))
  .text('sales', 'We sold 12 shirts today.');

const bot = new Bot<Env>().route(staff).text('ping', 'pong');
```

Middleware covers only the routes after it, so put it before the routes that it protects. It runs when one of them matches.

## Deploy a change

```sh
bun run deploy
```

After a deploy, a chat that is active can run your old code for up to 5 minutes, because Cloudflare [lets a running Durable Object finish first](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/). This includes the values from `env`, such as the id of your staff group. Other chats use the new code at once.

If you test a change or fix an urgent bug, make every chat use the new code at once:

```sh
bun run deploy --durable-objects-code-update-mode immediate
```

This stops the answers that are in progress. kidoku starts them again from the stored messages, so a handler can run twice.

## When something fails

| What happens                                  | What kidoku does                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------- |
| LINE is down, or your handler throws          | Tries again after 1 second, then 2, then 4, for about 18 hours         |
| Your handler makes no progress for 2 minutes  | Stops the wait, answers newer messages, and tries again                |
| The Worker stops in the middle of an answer   | Starts again from the stored message                                   |
| Your handler or the AI is slow                | Answers LINE before the handler runs, so the webhook does not time out |
| The reply token expired, after about 1 minute | Sends a push message, which counts toward your message quota           |
| LINE refuses the message with status 400      | Logs the reason and stops, because the same message would fail again   |
| LINE delivers the same event again            | Ignores it. kidoku keeps the id of an answered event for a day         |

To spend no quota on late answers, use `new Bot({ push: false })`. The customer then does not get them. `push` in a handler still works.

Your handler can run twice if it throws, if it takes too long, or if the Worker stops before the answer is saved. If it takes an order or a payment, put that work in a [step](#do-work-once).

## Limits

- LINE takes 300 characters in the data of a button and 5,000 in a text. kidoku does not check these, or the parts of your own message objects, so try your messages in the sandbox, which refuses them as LINE does
- JavaScript sorts keys that are whole numbers, so the labels `{ 40: ..., 38: ... }` show as 38, 40
- A new message does not wait for an older one that failed, so answers can arrive out of order after LINE was down
- A customer can get the same answer twice if the Worker stops just after LINE took a reply, and the next try comes more than a minute later

## Why?

In LINE, 既読 (_kidoku_) is the mark that shows that a message was read. Many bots tell LINE "got it" first and do the work after that. If the Worker stops or LINE is down at that moment, the message is gone, and the customer sees 既読 and no answer. kidoku stores the message first.

kidoku is not affiliated with LINE or Cloudflare.

## License

[MIT](https://github.com/pyyupsk/kidoku/blob/main/LICENSE) License © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk)

The types of the LINE messages come from [@line/bot-sdk](https://github.com/line/line-bot-sdk-nodejs), and the build keeps only the ones that kidoku uses. They have the Apache License 2.0, which is in `dist/line-bot-sdk.LICENSE`.
