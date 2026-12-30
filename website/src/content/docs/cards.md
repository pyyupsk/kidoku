---
title: Cards
search: Design LINE Flex Messages in TypeScript
description: Design a LINE Flex Message in the browser, and keep it in your code.
---

A card is a [Flex Message](https://developers.line.biz/en/docs/messaging-api/using-flex-messages/) of LINE. In a kidoku project, each card is a TypeScript function in the folder `cards/`. The sandbox shows all of them, and you can change them there.

## Write a card

```ts title="cards/receipt.ts"
import type { FlexMessage } from 'kidoku';

type Props = { item: string; price: string };

export const receiptCard = ({ item, price }: Props): FlexMessage => ({
  type: 'flex',
  altText: `Your receipt for ${item}`,
  contents: {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        {
          type: 'text',
          text: item,
          weight: 'bold',
          size: 'xl',
          wrap: true,
        },
        { type: 'text', text: `${price} baht` },
      ],
    },
  },
});
```

`altText` is the text in the chat list and in the notification on the phone. The type `FlexMessage` shows an error when a field has a wrong name or a wrong value.

You can also start in the browser. Select "Cards" in the sandbox, write a name such as `receipt`, and select "New card". The sandbox makes the file and opens it. It never writes over a file that is already there.

## Send it

A card is an answer like any other. Call the function in a route:

```ts title="src/index.ts"
import { Bot } from 'kidoku';

import { orderCard } from '../cards/order';

const bot = new Bot<Env>().text('order :item', ({ params }) =>
  orderCard(params),
);
```

```text chat
customer: order tea
order: tea
```

This card is in `cards/order.ts` of a project from `bun create kidoku`. Its buttons send data to a [route](/docs/routes/#answer-a-tap-on-a-button).

## Change it in the browser

1. Select "Cards" in the sandbox, and open the card.
2. Select a part, in the card or in the list of parts.
3. Change its text, its colors or its sizes. You can also move it, delete it, or add a part next to it.
4. Select "Save".

The sandbox writes only your edits into the file, so your comments and your format stay. Your bot uses the new card at once.

- Double-click a text to write in it. Select the space beside the card to pick the whole card
- A new label of a button also changes the text that the button sends, and a new title also changes the text in the chat list. To stop this, give them different words
- A reload drops the edits that you did not save, and the browser asks you first
- If the file changes while you edit the card, the page shows the new file and does not write over it
- "Use it in your bot" has the import and the call of the card for a file in `src/`

| Key                  | What it does                      |
| -------------------- | --------------------------------- |
| Ctrl+S               | Saves the card                    |
| Ctrl+Z, Ctrl+Shift+Z | Undoes an edit, and does it again |
| Up, Down             | Picks another part                |
| Alt+Up, Alt+Down     | Moves the part                    |
| Delete               | Removes the part                  |
| Esc                  | Picks the box around the part     |

On a Mac, use Cmd in place of Ctrl.

## Use a value in a card

The sandbox shows a value of your function as its name, for example `{{item}}`. Write `{{item}}` in another text to use the value there too.

Write a new name, such as `{{person}}`, to give the card one more value. "Save" adds it to the function as a `string`, and TypeScript then shows where your bot must give it. If the values have a type with its own name, such as `Props` above, add the new value to that type first.

## What the browser cannot change

- A card with a condition, a loop, a spread or a part from another file. You can look at it, and you change it in the file
- A value that comes from code, such as the data that `action()` makes. The page shows it as "made by code"
- A card that uses `env` or a binding, because the sandbox runs the file on your computer and not in the Worker

The sandbox does not look in the folders inside `cards/`, so you can keep shared parts there.

## Before you send it to customers

The page says why LINE refuses a card after you save it. The colors and sizes are close to LINE on a phone, but not equal, so look at an important card on a real phone too.
