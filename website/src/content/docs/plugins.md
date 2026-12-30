---
title: Plugins
search: 'LINE bot plugins: run code for every message'
description: Run code around every LINE message, also when no route matches.
---

A plugin runs before the routes and sees every event that the bot can answer. kidoku has one, [`handoff`](/docs/staff/#hand-a-chat-over-to-a-person), and you can write your own.

## Write a plugin

This one logs how long each answer takes:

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

`onEvent` gets the same values as a [handler](/docs/routes/#what-a-handler-gets), without `params`. Call `next()` to go on to the routes, and return its answer.

## Answer before the routes

A plugin that does not call `next()` gives the answer itself, and no route runs:

```ts
import { Bot, type Plugin } from 'kidoku';

const closed: Plugin<Env> = {
  onEvent: (_, next) => {
    const isSunday = new Date().getUTCDay() === 0;

    return isSunday ? 'We are closed on Sunday.' : next();
  },
};

const bot = new Bot<Env>({ plugins: [closed] }).text('ping', 'pong');
```

```text chat
note: On Sunday
customer: ping
bot: We are closed on Sunday.
```

Return `null` to stay silent.

## The order of plugins

The first plugin in the list runs first, and its `next()` runs the second one. Put a plugin that can stop the bot, such as `handoff`, before one that costs money.

Give the plugins to the bot that has the webhook. `.route()` adds the routes of another bot, but not its plugins.

## Plugin or `.use()`

| Question              | Plugin                       | [`.use()`](/docs/routes/#split-a-bot-in-parts) |
| --------------------- | ---------------------------- | ---------------------------------------------- |
| Runs                  | For every event              | When a route after it matches                  |
| Gets `params`         | No                           | Yes                                            |
| Moves with `.route()` | No                           | Yes                                            |
| Use it for            | Logs, opening hours, a pause | A check for some routes, such as staff only    |
