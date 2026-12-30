---
title: Bot and handler
search: 'LINE bot API reference: bot, handler and helpers'
description: Every method of a LINE bot, every value of a handler, and every helper, on one page.
---

This page is for looking things up. To learn how the parts work together, start with [Routes](/docs/routes/).

## The bot

```ts
const bot = new Bot<Env>({ push: true, plugins: [] });
```

| Option    | Default | What it does                                                                                                              |
| --------- | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| `push`    | `true`  | Sends an answer as a push message when the free reply is too late. With `false`, the customer does not get such an answer |
| `plugins` | `[]`    | Runs these [plugins](/docs/plugins/) around the routes, the first one first                                               |

| Property      | What it is                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------- |
| `bot.webhook` | The Hono handler for the webhook                                                             |
| `bot.inbox`   | The Durable Object that stores the messages. Export it from the Worker with the name `Inbox` |

`Env` is the type of your secrets and bindings. `cf workers types` makes it from `cloudflare.config.ts`.

## The routes

Each method returns the bot, so you can write one after the other. The first route that matches gives the answer.

| Method                      | What it takes                                                     |
| --------------------------- | ----------------------------------------------------------------- |
| `.text(handler)`            | Every text                                                        |
| `.text(pattern, answer)`    | A text that matches a pattern such as `'order :item'`, or a regex |
| `.postback(handler)`        | Every tap on a button that sends data                             |
| `.postback(action, answer)` | A tap whose data matches an `action()` or a pattern               |
| `.follow(answer)`           | A new friend, or a person who unblocked the account               |
| `.on(kind, answer)`         | A `sticker`, `image`, `video`, `audio`, `file` or `location`      |
| `.use(check)`               | Runs `check` before each route after it, when that route matches  |
| `.route(bot)`               | Adds the routes that another bot has now, but not its plugins     |

kidoku ignores the other events of LINE, for example when a person blocks the account or when the bot joins a group.

## The answer

| Answer           | What the customer gets                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| A string         | A text                                                                                         |
| A message object | Any [message of LINE](https://developers.line.biz/en/reference/messaging-api/#message-objects) |
| A list           | Up to five of them, in this order                                                              |
| `null`           | Nothing                                                                                        |
| A function       | What the function returns, which is one of the answers above. It can be async                  |

An empty string also sends nothing.

## The values of a handler

| Value                                | What it is or does                                                                                 |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `event`                              | The [event of LINE](https://developers.line.biz/en/reference/messaging-api/#webhook-event-objects) |
| `event.webhookEventId`               | An id that stays the same when the handler runs again                                              |
| `event.source?.userId`               | The person who wrote, also in a group                                                              |
| `env`                                | Your secrets and bindings                                                                          |
| `params`                             | The values from the pattern                                                                        |
| `chat.id`                            | The id of the user, the group or the room                                                          |
| `chat.get(name)`                     | Reads a value, or gives `undefined`                                                                |
| `chat.set(name, value, { minutes })` | Remembers a value for that time                                                                    |
| `chat.delete(name)`                  | Forgets a value                                                                                    |
| `openChat(id)`                       | The memory of another chat. It saves each change at once                                           |
| `push(id, answer)`                   | Sends a message to another chat, after the handler ends without an error                           |
| `pushNow(id, answer)`                | Sends it at once, and gives `false` when LINE refuses it                                           |
| `step(name, work)`                   | Saves the result of `work`, so that it does not run again after an error                           |

[Memory](/docs/memory/), [Staff and other chats](/docs/staff/) and [Do work once](/docs/steps/) explain them with samples.

A plugin gets the same values without `params`. A plugin and `.use()` also get `next`, which runs the rest and gives its answer.

## The helpers

```ts
import { action, buttons, choices, image } from 'kidoku';

const size = action('size/:size');

const photo = image('https://example.com/menu.jpg');
const question = choices('Which size?', { S: size({ size: 'S' }) });
const card = buttons('Contact us', { Web: 'https://example.com' });
```

| Helper                 | What it makes                                                            |
| ---------------------- | ------------------------------------------------------------------------ |
| `action(pattern)`      | A function that makes the data of a button. Give it to `.postback()` too |
| `image(url)`           | A picture                                                                |
| `choices(text, links)` | A text with quick replies, which disappear after a tap                   |
| `buttons(text, links)` | A card with buttons, which stays in the chat                             |

`links` has the label of each button and what it does. A value that starts with `https:`, `http:`, `tel:` or `line:` opens that link. Any other value is data for `.postback()`.

JavaScript puts keys that are whole numbers first and sorts them, so the labels `{ 40: …, 38: … }` show as 38, 40.

## The types

```ts
import type { Context, FlexMessage, Plugin } from 'kidoku';
```

| Type           | Use it for                                            |
| -------------- | ----------------------------------------------------- |
| `Context<Env>` | A handler that you write in its own function          |
| `FlexMessage`  | A [card](/docs/cards/) that you write in its own file |
| `Plugin<Env>`  | A [plugin](/docs/plugins/)                            |

`handoff` comes from `kidoku/handoff`, and `ai` and `callPerson` come from `@kidoku/ai`. Do not import from `kidoku/card`. It is for `@kidoku/ai`, and it can change in any version.
