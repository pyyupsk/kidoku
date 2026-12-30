# @kidoku/sandbox

Chat with your LINE bot in the browser while you develop it. The sandbox acts as LINE on your computer, so you do not need a LINE account, a tunnel or a webhook URL.

It is a [Vite](https://vite.dev) plugin for bots that run on Cloudflare Workers, such as the ones that you write with [kidoku](https://github.com/pyyupsk/kidoku/tree/main/packages/kidoku).

Try it in your browser on [the website](https://kidoku.fasu.dev/), or read [the docs](https://kidoku.fasu.dev/docs/sandbox/).

## Set up

```sh
bun add --dev @kidoku/sandbox
```

```ts
// vite.config.ts
import { cloudflare } from '@cloudflare/vite-plugin';
import { sandbox } from '@kidoku/sandbox';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [cloudflare(), sandbox()] });
```

Write `sandbox` as the value of `LINE_CHANNEL_ACCESS_TOKEN` and `LINE_CHANNEL_SECRET` in `.dev.vars`. If you deploy the bot with this secret, kidoku refuses each webhook until you write the real one. Then run `cf dev` and open the URL that it shows after "Sandbox". If your webhook is not at `/webhook`, use `sandbox({ webhook: '/your/path' })`.

## What it does

Your bot runs as it is, with its real webhook signature and its real Durable Object. The sandbox catches each call to `api.line.me` and `api-data.line.me`, so nothing goes to your LINE account. A call to another service, such as an AI model, is real. The plugin works only in development and adds nothing to the code that you deploy.

The page has two people. Select one to write as that person:

- Customer: the person who talks to your bot. Each start of `cf dev` makes a new one
- Staff: a group for the bot and your staff, for example for the cards of `handoff()`. Every chat that your bot pushes to shows here. If your bot reads the id of the group from `.dev.vars`, you can write any id there, such as `STAFF_GROUP=C-staff`

Select "Add as friend" to send the event of a new friend to your bot, so you can see the answer of `.follow()`. If you select it again, the event says that the person unblocked your bot.

Select "+" to send an image, a sticker or a location to your bot. A quick reply that asks for a location or a photo opens the same form. For a location, the browser asks you first and fills in where you are, or you write a place yourself. It goes to your bot only. Your bot can read the image from `https://api-data.line.me/v2/bot/message/{id}/content`, as with LINE, but the sandbox gives the file as you picked it, and LINE can make it smaller.

Text, images, stickers, buttons, carousels, quick replies and Flex Messages show as in LINE. A tap on a button sends its message or postback to your bot, and a link opens in a new tab. A tap on an image opens the whole image. If an image does not load, the chat says so and shows its address. The page loads the picture of a sticker from the server of LINE.

The list "What happened" shows each message and new friend that your bot got, with the newest first, and the calls that your bot made to LINE for it. Select a call to read the data that was sent and the answer. A failed call shows its reason in red and marks the wrong line of the data, and "Failed" shows only the messages with such a call that still have no answer. A push does not say which message it is for, so the list puts it with the last message before it. On a narrow screen, the button "What happened" shows the list in place of the chat, and the menu has the people and the problems.

The sandbox refuses a message that LINE refuses, for example a text that is too long, a link that is not encoded or a wrong Flex Message. The rules and the reasons are the ones of LINE, except that a Flex Message has reasons of [line-flex-message-preview](https://github.com/linyiru/line-flex-message-preview).

## See your cards

Save each Flex Message as a TypeScript file in the folder `cards/`, next to your `vite.config.ts`. Select "Cards" in the sidebar to see all of them, and import the same file in your bot.

```ts
// cards/order.ts
import type { FlexMessage } from 'kidoku';

export const orderCard = ({ number }: { number: string }): FlexMessage => ({
  type: 'flex',
  altText: `Order ${number}`,
  contents: {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      contents: [{ type: 'text', text: `Order ${number}` }],
    },
  },
});
```

The page shows each value as its name, here `Order {{number}}`, and draws the card again when you save a file. A card shows an error if it needs more than text, for example if it calls `items.map()`. The page runs the files on your computer and not in the Worker, so a card cannot use `env` or a binding.

The sandbox does not look in the folders inside `cards/`, so you can keep shared parts there.

### Make a card

A bot from `bun create kidoku` already has a card in `cards/order.ts`. Write a name, such as `receipt`, and select "New card". The page makes the file `cards/receipt.ts` with the function `receiptCard`, and opens it. It never writes over a file that is already there.

### Edit a card

Open a card to change it in the page. Select a part in the card or in the list of parts, then change its text, its colors or its sizes, or move and delete it. "Add a part" puts a text, a button, a box or a line below the picked part, beside it or inside it. "Save" writes the edits into the file of the card. It changes only what you edited, so your comments and your format stay, and your bot uses the new card at once.

- The address of the page keeps the open card, so Back, a reload and a bookmark work. A reload drops the edits that you did not save, and the browser asks you first
- Double-click a text to write in it. A click beside the card picks the whole card
- Ctrl+S saves, Ctrl+Z undoes and Ctrl+Shift+Z does it again. On a Mac, use Cmd
- The up and down keys pick another part, and with Alt they move it. Delete removes it, and Esc picks the box around it
- Write `{{number}}` in a text to use a value that the card already gets. The file then has `${number}`
- Write a new name, such as `{{person}}`, to give the card one more value. "Save" adds it to the function as a `string`, and your bot must then give it. If the values of the card have a type with its own name, such as `Props`, or the card is not a function, add the value in the file first
- "Use it in your bot" has the import and the call of the card. "Copy" takes both. The import is for a file in `src/`, next to `cards/`
- A new label of a button also changes the text that the button sends, and a new title also changes the text in the chat list. This stops when you give them different words
- A value that comes from code, such as the data that `action()` makes, shows as "made by code", and you change it in the file
- If a card has a condition, a loop, a spread or a part from another file, you can only look at it in the page
- If the file changes while you edit the card, the page shows the new file and does not write over it
- The page says why LINE refuses a card after you save it

## Simulate a problem

Select a problem in the sidebar to see what your bot does. It stays until you select "No problem" or start `cf dev` again.

- LINE is down: each call to LINE fails with 500
- LINE is slow: LINE takes a message at once, but it answers after 12 seconds. A bot that waits less and sends the message again must not send it twice
- No push left: each push fails with 429, as when the quota of the month is empty. A reply still works
- Webhooks twice: your bot gets each webhook two times with the same `webhookEventId`

## Limits

- A video, an audio, an imagemap or a coupon shows as its alternative text or its type
- A button that opens a date picker does not work, and you cannot send a video, an audio or a file
- Only LINE knows if your bot can send a sticker, also when the page shows it, if a coupon exists, if a link to a picture works, and which names it forbids for a sender
- The colors and sizes are close to LINE on a phone, but not equal. Look at an important card on a real phone too

The sandbox is not a product of LINE. kidoku is not affiliated with LINE or Cloudflare.

## License

[MIT](https://github.com/pyyupsk/kidoku/blob/main/LICENSE) License © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk)

The page shows the logo of kidoku, and the MIT License does not cover the logo. See [what you can do with it](https://github.com/pyyupsk/kidoku/blob/main/brand/LICENSE).
