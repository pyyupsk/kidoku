---
name: kidoku
description: Write, change or debug a LINE bot with kidoku, a TypeScript framework on Hono and Cloudflare Workers that stores each customer message before it answers. Use it when a project has `kidoku`, `@kidoku/ai` or `@kidoku/sandbox` in package.json, when code imports `Bot` from `kidoku`, or when the user wants a new LINE bot, LINE Official Account bot, Flex Message or LINE webhook on Cloudflare Workers.
---

# kidoku

kidoku is new, so do not write its API from memory. Read the page for the task first, and take names and options only from there or from the types in `node_modules/kidoku`.

## Read the page for the task

Each page is a Markdown file at `https://raw.githubusercontent.com/pyyupsk/kidoku/main/website/src/content/docs/<page>.md`. In these files, a link such as `/docs/steps/` means the page `steps`, and `/docs/` means `index`.

| Task                                                           | Page          |
| -------------------------------------------------------------- | ------------- |
| Start a new project                                            | `index`       |
| Add kidoku to a Hono app that exists                           | `existing`    |
| Match texts, buttons, stickers and photos                      | `routes`      |
| Send texts, pictures, quick replies and buttons                | `answers`     |
| Design a Flex Message                                          | `cards`       |
| Remember something about a chat, or ask more than one question | `memory`      |
| Write to a staff group, or let a person take over              | `staff`       |
| Run code around every message                                  | `plugins`     |
| Create an order, take a payment or call another service        | `steps`       |
| Fix "Invalid reply token", or a late answer                    | `reply-token` |
| Choose between kidoku and `@line/bot-sdk`, or use both         | `bot-sdk`     |
| Know what runs again after an error                            | `reliability` |
| Let an AI model answer                                         | `ai`          |
| Give the model tools, and ask a person first                   | `tools`       |
| Try the bot, and act as if LINE is down                        | `sandbox`     |
| Connect a LINE account and deploy                              | `online`      |
| Deploy a change, or rename a button                            | `deploy`      |
| Look up a method, a handler value or a helper                  | `bot`         |
| Look up the longest text, the most buttons and other limits    | `limits`      |
| Find the cause of an error or of a silent bot                  | `problems`    |

## Start a project

```sh
bun create kidoku my-bot
```

`npm create kidoku`, `pnpm create kidoku` and `yarn create kidoku` work too. The project runs in the sandbox without a LINE account, so do not ask the user for LINE secrets before they want to deploy.

## The shape of a bot

```ts
import { Hono } from 'hono';
import { action, Bot, choices } from 'kidoku';

const size = action('size/:size');

const bot = new Bot<Env>()
  .follow('Thanks for adding us!')
  .text('order', choices('Which size?', { S: size({ size: 'S' }), M: size({ size: 'M' }) }))
  .postback(size, async ({ env, event, params, step }) => {
    const id = await step('order', () => createOrder(env, params.size, event.webhookEventId));

    return `Your order is ${id}.`;
  })
  .text(({ event }) => `You said: ${event.message.text}`);

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox;

export default app;
```

`createOrder` is a function of the project, not of kidoku.

## Rules that are easy to miss

- Return the answer from the handler. Do not call the LINE API to reply, because kidoku then cannot send the answer again
- A handler can run more than once. Put each order, payment or email in its own `step` with its own name, and send `event.webhookEventId` to the other service, so that it can refuse a second request
- Return plain data from a `step`, not a `Response`. Call `push`, `pushNow` and `chat.set` outside of it
- When another service fails for a moment, let the handler throw, and kidoku tries again for about 18 hours. The customer gets no message in that time. When the service refuses for good, for example with status 400, return an answer instead
- The first route that matches wins, and a text pattern must match the whole text. Put the route that takes every text last, and write it as a function: `.text(() => 'Help')`
- To take the next text as an answer, whatever it says, check `chat.get` in `.use()` before the routes. The page `memory` has a sample
- The bot also gets the texts of the staff group, so a route that takes every text answers there too. Return `null` for that chat
- Export the Durable Object with the name `Inbox` from the entry file of the Worker, and declare it in `cloudflare.config.ts`
- Do not keep the state of a chat in a global variable. Use `chat.set` with `minutes`. It is not a database, so keep orders in real storage
- After you add a secret or a binding to `cloudflare.config.ts`, run `cf workers types`. Do not write the type `Env` by hand
- An answer has at most five messages, and LINE refuses the whole answer when one part is too long
- When you rename an `action`, keep a route for the old data, because old cards stay in the chat
- With `@kidoku/ai`, put `assistant.answer` in the last route. Give the `handoff` plugin and an assistant with `toolApproval` to `plugins`
- In a tool of the model, take the customer from `chat.id` and never from the input of the tool

## Check your work

1. Run `bun run typecheck`. A wrong pattern name, button or card field is a type error.
2. Run `bun run dev`, and open the URL after "Sandbox". Write to the bot there. If you have no browser, ask the user to do it and say what to write.
3. For a handler with a `step`, throw an error once after the step, and make sure that the next run does not repeat the work. Then remove the error.

Do not print or commit `.dev.vars`. Deploy only when the user asks for it, because a deploy changes the bot that real customers use.
