---
title: Answers
search: Send texts, images and buttons from a LINE bot
description: Send texts, pictures, buttons and cards from your LINE bot, or stay silent.
---

An answer is a text, a message, a list of up to five of them, or `null`. You can write it in the route, or return it from a handler.

## Send more than one message

```ts
import { Bot, image } from 'kidoku';

const bot = new Bot<Env>()
  .text('hours', ['We are open every day.', 'From 9:00 to 18:00.'])
  .text('menu', ['Today:', image('https://example.com/menu.jpg')]);
```

```text chat
customer: hours
bot: We are open every day.
bot: From 9:00 to 18:00.
```

`image` needs a public URL that starts with `https://`.

## Ask with quick replies

`choices` shows buttons under the chat. They disappear after a tap, so they fit a question that the customer answers now:

```ts
const size = action('size/:size');

bot.text(
  'size',
  choices('Which size?', {
    S: size({ size: 'S' }),
    M: size({ size: 'M' }),
  }),
);
```

```text chat
customer: size
choices: Which size? [S] [M]
```

To answer the tap, add a [route for the button](/docs/routes/#answer-a-tap-on-a-button).

## Show a card with buttons

`buttons` shows a card that stays in the chat, so the customer can use it again later:

```ts
bot.text(
  'contact',
  buttons('Contact us', {
    Call: 'tel:021234567',
    Web: 'https://example.com',
  }),
);
```

```text chat
customer: contact
card: Contact us [Call] [Web]
```

A `tel:` link calls the number, and a URL opens the page. Any other value goes to `.postback()`.

## Stay silent

`null` sends nothing. Use it for a message that needs no answer:

```ts
bot.text('thanks', null);
```

The route still matches, so the routes after it do not run.

## Send any LINE message

An answer can also be a [message object of LINE](https://developers.line.biz/en/reference/messaging-api/#message-objects), for example a sticker:

```ts
bot.text('hi', { type: 'sticker', packageId: '446', stickerId: '1988' });
```

For your own design, write a Flex Message with the type `FlexMessage`. The project from `bun create kidoku` has one in `cards/order.ts`, and you can [change it in the sandbox](/docs/cards/).

## Keep it short enough

LINE refuses the whole answer when one part is too long, and the customer then gets nothing.

| Part                   | Limit          |
| ---------------------- | -------------- |
| Messages in one answer | 5              |
| Characters in a text   | 5,000          |
| Buttons in `choices`   | 13             |
| Buttons in `buttons`   | 4              |
| Characters in a label  | 20             |
| Text of `buttons`      | 160 characters |
| Data of a button       | 300 characters |

A Thai letter with its marks counts as one character in a label and in the text of `buttons`. [LINE limits](/docs/limits/) has the limits of other messages, cards and pictures.

TypeScript shows an error when the texts in your code break the limits of `choices` and `buttons`. For a value that only the running code knows, they throw an error, and kidoku runs the handler again later. kidoku does not check the length of a text or of the data of a button, so try a long one in the sandbox. It refuses what LINE refuses.
