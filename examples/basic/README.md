# Basic bot

A LINE bot without AI, with [kidoku](https://github.com/pyyupsk/kidoku/tree/main/packages/kidoku#readme). The whole bot is in [`src/index.ts`](src/index.ts), and it answers in Thai.

| The customer writes  | What happens                                                        |
| -------------------- | ------------------------------------------------------------------- |
| `เมนู`                | The bot sends a text and a picture                                  |
| `สั่ง เสื้อ`             | The bot asks for the size with buttons                              |
| `#42`                | The bot reads the number of the order from the text                 |
| `ติดต่อ`               | The bot sends a card with links                                     |
| `ขอคุยกับคน`           | Your staff get a card in LINE, and the bot is silent for 30 minutes |
| A sticker or a photo | The bot answers each kind in its own way                            |
| Something else       | The bot repeats the text                                            |

## Start

```sh
bunx giget gh:pyyupsk/kidoku/examples/basic basic
cd basic
bun install
cp .dev.vars.example .dev.vars
bun run dev
```

Open the URL after "Sandbox" and write as the customer from the table above. The [sandbox](https://github.com/pyyupsk/kidoku/tree/main/packages/sandbox#readme) acts as LINE on your computer. Select "Staff" there to see the cards that your staff get.

## Put it online

You need a Cloudflare account and a LINE Official Account with the [Messaging API](https://developers.line.biz/en/docs/messaging-api/getting-started/) turned on.

1. Fill in `LINE_CHANNEL_ACCESS_TOKEN` and `LINE_CHANNEL_SECRET` in `.dev.vars` from the [LINE Developers Console](https://developers.line.biz/console/).

2. Put the bot online:

   ```sh
   bun run login
   bun run deploy
   ```

3. In the LINE Developers Console, set the webhook URL to `https://<your-worker>/webhook`. Turn on "Use webhook", "Webhook redelivery" and "Allow bot to join group chats".

4. Add the bot to the group of your staff, and write `chat id` there. Put the answer in `STAFF_GROUP`, and deploy again:

   ```sh
   bun run deploy --durable-objects-code-update-mode immediate
   ```

Then write to your account.
