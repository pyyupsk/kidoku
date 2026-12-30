# <picture><source media="(prefers-color-scheme: dark)" srcset="brand/motion-dark.svg"><img alt="kidoku" src="brand/motion.svg" width="300"></picture>

[![NPM version](https://img.shields.io/npm/v/kidoku?label=npm&logo=npm&logoColor=white)](https://www.npmjs.com/package/kidoku)
[![Check](https://github.com/pyyupsk/kidoku/actions/workflows/check.yml/badge.svg)](https://github.com/pyyupsk/kidoku/actions/workflows/check.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflareworkers&logoColor=white)](https://workers.cloudflare.com)
[![License](https://img.shields.io/github/license/pyyupsk/kidoku)](https://github.com/pyyupsk/kidoku/blob/main/LICENSE)

Never leave a customer on read. kidoku is a TypeScript framework for LINE bots on Cloudflare Workers and Hono. It uses the LINE Messaging API, sends an answer again when LINE is down, and still answers when the AI is slow and the reply token expired.

- ภาษาไทย: เฟรมเวิร์ก TypeScript สำหรับสร้าง LINE bot และแชทบอท LINE OA บน Cloudflare Workers กับ Hono ถ้า AI ตอบช้าจน reply token หมดอายุ บอทจะส่งคำตอบเป็น push message แทน
- 日本語: Cloudflare Workers と Hono で LINE Bot（LINE公式アカウント）を作る TypeScript フレームワークです。AI の返信が遅くて replyToken の期限が切れても、プッシュメッセージで返信します。
- 繁體中文：用 Cloudflare Workers 和 Hono 製作 LINE Bot（LINE 官方帳號）的 TypeScript 框架。AI 回覆太慢、reply token 過期時，會改用推播訊息回覆。

[🌐 Website](https://kidoku.fasu.dev) · [📖 Docs](https://kidoku.fasu.dev/docs/) · [📝 Changelog](https://github.com/pyyupsk/kidoku/releases)

## Start a bot

```sh
bun create kidoku my-bot
```

The command creates a bot. Run `bun run dev` in its folder and chat with it in your browser, without a LINE account. The command also shows the steps to put it online.

![The sandbox: the calls that the bot made for each message, next to a chat with the bot](.github/assets/sandbox.png)

The bot starts with a sample card in `cards/order.ts`. Change a card in the browser, and the sandbox writes your edits into its file:

![The sandbox: the parts of a card, the card with one text selected, and the settings of that text](.github/assets/cards.png)

A bot looks like this:

```ts
import { Bot } from 'kidoku';

const bot = new Bot<Env>()
  .follow('Thanks for adding us!')
  .text('ping', 'pong')
  .text('order :item', ({ params }) => `One ${params.item}, got it.`);
```

If you write it with an AI agent, install the skill first. It tells the agent which page to read, and the mistakes that are easy to make:

```sh
npx skills add pyyupsk/kidoku
```

[Read the docs](https://kidoku.fasu.dev/docs/) for routes, buttons, memory, staff handoff and plugins.

## Packages

| Package                                      | What it does                                                                |
| -------------------------------------------- | --------------------------------------------------------------------------- |
| [`kidoku`](packages/kidoku#readme)           | The bot: receives, stores and answers messages                              |
| [`@kidoku/ai`](packages/ai#readme)           | Answers with an AI agent, which can use tools and ask a person              |
| [`@kidoku/sandbox`](packages/sandbox#readme) | Acts as LINE on your computer, so you can chat with your bot in the browser |
| [`create-kidoku`](packages/create-kidoku)    | Creates a new bot with one command                                          |

## Examples

- [AI shop](examples/ai-shop#readme): answers questions, looks up orders, and asks your staff before a refund
- [Basic bot](examples/basic#readme): shows routes, buttons and a handoff to your staff in one file, without AI

## Why?

In LINE, 既読 (_kidoku_) is the mark that shows that a message was read. Many bots tell LINE "got it" first and do the work after that. If the work then fails, the customer sees 既読 and no answer. kidoku stores the message first.

The name is that word, and you say it "kee-doh-koo". The logo is a daruma, a Japanese doll. When a wish comes true, people paint its second eye. Here, the wish is an answer for the customer.

kidoku is not affiliated with LINE or Cloudflare.

## License

[MIT](LICENSE) License © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk)

The MIT License does not cover the logo. See [what you can do with it](brand/LICENSE).
