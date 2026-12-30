---
title: Start a bot
search: Start a LINE bot with TypeScript
description: Make a LINE bot in TypeScript and chat with it in your browser, without a LINE account.
---

You need [Bun](https://bun.sh) or [Node.js](https://nodejs.org). You do not need a LINE account yet, because the sandbox acts as LINE on your computer.

## Create the project

```sh
bun create kidoku my-bot
cd my-bot
bun install
bun run dev
```

## Send a message

Open the URL that the terminal shows after "Sandbox", and write `ping` in the chat:

```text chat
customer: ping
bot: pong
```

Then write `order tea` to get a card with two buttons, and select one of them:

```text chat
customer: order tea
order: tea
customer: M
bot: Size M, got it.
```

The list "What happened" shows each message that your bot got, and the calls that it made to LINE for it.

## Change an answer

The whole bot is in one file. Each line gives the answer to one kind of message:

```ts title="src/index.ts"
const bot = new Bot<Env>()
  .follow('Thanks for adding us!')
  .text('ping', 'pong')
  .text('order :item', ({ params }) => orderCard(params))
  .postback(size, ({ params }) => `Size ${params.size}, got it.`)
  .text(({ event }) => `You said: ${event.message.text}`);
```

A message goes to the first line that matches, and the last line takes every other text. Add an answer above it:

```ts title="src/index.ts"
  .text('ping', 'pong')
  .text('hours', 'We are open from 9:00 to 18:00.')
```

Save the file and write `hours` in the sandbox. The bot gives your new answer.

## Change the card

The card of `order tea` is in `cards/order.ts`. Select "Cards" in the sandbox, open the card and select a part of it. When you select "Save", the sandbox writes your edits into the file. [Cards](/docs/cards/) shows what else you can change.

## Write the bot with an AI agent

If your agent works in your project, such as Claude Code, Codex or Cursor, install the skill of kidoku:

```sh
npx skills add pyyupsk/kidoku
```

The agent then knows which page to read for a task, and the mistakes that are easy to make.

In a chat, an AI model can answer better when it reads these docs first. Each page has two buttons at the top:

- "Copy page for AI" copies the page as Markdown, so you can paste it in any chat
- "Use with AI" opens ChatGPT, Claude, Claude Code, Codex or Cursor with the address of the page

For an agent that reads links itself, use one of these files. You can also add `.md` to the address of a page, as in `/docs/routes.md`.

| File                            | What it has           |
| ------------------------------- | --------------------- |
| [llms.txt](/llms.txt)           | A list of all pages   |
| [llms-full.txt](/llms-full.txt) | All pages in one file |

## What is in the project

| File                   | What it does                                                        |
| ---------------------- | ------------------------------------------------------------------- |
| `src/index.ts`         | The bot and its webhook                                             |
| `cards/order.ts`       | The card, which you can also change in the sandbox                  |
| `cloudflare.config.ts` | The name of your Worker, its secrets and the storage for messages   |
| `.dev.vars`            | The secrets of your LINE account. Git ignores this file             |
| `vite.config.ts`       | Adds the sandbox when you develop. It is not in the code you deploy |
