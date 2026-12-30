---
title: Routes
search: LINE bot routes for texts, buttons and photos
description: A route says which LINE messages it takes, such as a text, a photo or a tap on a button, and what the bot answers.
---

A bot is a list of routes. The first route that matches gives the answer, and the rest do not run:

```ts
const bot = new Bot<Env>()
  .follow('Thanks for adding us!')
  .text('ping', 'pong')
  .text(({ event }) => `You said: ${event.message.text}`);
```

```text chat
note: A new friend
bot: Thanks for adding us!
customer: ping
bot: pong
customer: hello
bot: You said: hello
```

The last route has no pattern, so it takes every text. Put such a route at the end. If no route matches, the bot stays silent.

## Match a text

A pattern must match the whole text. Upper and lower case are the same, and spaces at the start and the end do not count.

A word with `:` in front takes any text, also with spaces, and its value is in `params`:

```ts
bot.text('order :item', ({ params }) => `One ${params.item}, got it.`);
```

```text chat
customer: order tea
bot: One tea, got it.
customer: Order green tea
bot: One green tea, got it.
```

TypeScript reads the names from the pattern, so `params.itm` is an error in your editor. To see the type of a name in these samples, point at it or tap it.

## Match with a regex

For a stricter match, use a regex. Its named groups are in `params`:

```ts
bot.text(
  /^#(?<id>\d+)$/,
  ({ params }) => `Order ${params.id} is on its way.`,
);
```

```text chat
customer: #42
bot: Order 42 is on its way.
```

A regex finds its match anywhere in the text, so use `^` and `$` to match all of it. It also sees upper and lower case as different, unless you add the flag `i`.

## Answer a tap on a button

A button can send data that the customer does not see. `action` gives that data a name, and `.postback()` takes it:

```ts
import { action, Bot, choices } from 'kidoku';

const size = action('size/:size');

const bot = new Bot<Env>()
  .text(
    'order',
    choices('Which size?', {
      S: size({ size: 'S' }),
      M: size({ size: 'M' }),
    }),
  )
  .postback(size, ({ params }) => `Size ${params.size}, got it.`);
```

```text chat
customer: order
choices: Which size? [S] [M]
customer: M
bot: Size M, got it.
```

TypeScript checks the button and the route against the same pattern, and a value can contain `/`.

A plain string such as `'size/S'` works too. TypeScript does not check it then, and you must write `/` in a value as `%2F`.

## Answer a sticker or a photo

`.on()` takes a message that is not a text. The kinds are `sticker`, `image`, `video`, `audio`, `file` and `location`:

```ts
bot
  .on('sticker', 'Nice sticker!')
  .on('location', ({ event }) => `You are at ${event.message.latitude}.`);
```

`.follow()` takes a new friend, and also a person who unblocked the account.

## What a handler gets

An answer can be a function, which can be async. It gets one object with these values:

| Name       | What it is                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------- |
| `event`    | The event from LINE, with the message and the person who sent it                            |
| `params`   | The values from the pattern                                                                 |
| `env`      | The secrets and bindings of your Worker                                                     |
| `chat`     | The id of this chat, and what the bot [remembers](/docs/memory/) about it                   |
| `openChat` | Opens the memory of another chat                                                            |
| `push`     | Sends a message to [another chat](/docs/staff/), together with the answer                   |
| `pushNow`  | Sends a message to another chat at once, and tells you if LINE took it                      |
| `step`     | [Saves the result](/docs/steps/) of some work, so that it does not run again after an error |

If a handler throws an error, kidoku runs it again later. Read [Do work once](/docs/steps/) before a handler takes an order or a payment.

## Split a bot in parts

`.route()` adds the routes of another bot, so each part can have its own file. `.use()` adds a check that runs before the routes after it:

```ts
const staff = new Bot<Env>()
  .use(({ event }, next) =>
    event.source?.userId === 'U123' ? next() : 'Staff only.',
  )
  .text('sales', 'We sold 12 shirts today.');

const bot = new Bot<Env>().route(staff).text('ping', 'pong');
```

```text chat
customer: sales
bot: Staff only.
customer: ping
bot: pong
```

The check runs only when one of its routes matches, so `ping` works for everyone.
