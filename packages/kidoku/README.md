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
- 🤖 Answers with an AI agent, through [`@kidoku/ai`](https://kidoku.fasu.dev/docs/ai/)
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

When the bot is ready, [put it online](https://kidoku.fasu.dev/docs/online/) with your LINE Official Account. If you already have an app with Hono, [add kidoku to it](https://kidoku.fasu.dev/docs/existing/).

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

The first route that matches gives the answer. The card is in its own file, `cards/order.ts`, and you can [change it in the browser](https://kidoku.fasu.dev/docs/cards/).

## Docs

| Page                                                         | What you learn                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------ |
| [Routes](https://kidoku.fasu.dev/docs/routes/)               | Match texts, button taps, stickers and photos                      |
| [Answers](https://kidoku.fasu.dev/docs/answers/)             | Send texts, quick replies, buttons and pictures                    |
| [Memory](https://kidoku.fasu.dev/docs/memory/)               | Remember what a customer said                                      |
| [Do work once](https://kidoku.fasu.dev/docs/steps/)          | Keep an order or a payment from running twice                      |
| [Staff and other chats](https://kidoku.fasu.dev/docs/staff/) | Tell your staff, and hand a chat over to a person                  |
| [Answer with AI](https://kidoku.fasu.dev/docs/ai/)           | Use an agent of the AI SDK                                         |
| [How it works](https://kidoku.fasu.dev/docs/reliability/)    | What kidoku does when something fails, and what can still go wrong |
| [LINE limits](https://kidoku.fasu.dev/docs/limits/)          | How long a text can be, and how many buttons fit                   |
| [Fix a problem](https://kidoku.fasu.dev/docs/problems/)      | Find out why the bot does not answer                               |

[All pages](https://kidoku.fasu.dev/docs/) are on the website. For an AI agent, there is also [one file with all of them](https://kidoku.fasu.dev/llms-full.txt).

## Why?

In LINE, 既読 (_kidoku_) is the mark that shows that a message was read. Many bots tell LINE "got it" first and do the work after that. If the Worker stops or LINE is down at that moment, the message is gone, and the customer sees 既読 and no answer. kidoku stores the message first.

kidoku is not affiliated with LINE or Cloudflare.

## License

[MIT](https://github.com/pyyupsk/kidoku/blob/main/LICENSE) License © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk)

The types of the LINE messages come from [@line/bot-sdk](https://github.com/line/line-bot-sdk-nodejs), and the build keeps only the ones that kidoku uses. They have the Apache License 2.0, which is in `dist/line-bot-sdk.LICENSE`.
