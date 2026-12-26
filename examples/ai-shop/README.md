# AI shop

A LINE bot for a T-shirt shop, with [kidoku](https://github.com/pyyupsk/kidoku/tree/main/packages/kidoku#readme) and [`@kidoku/ai`](https://github.com/pyyupsk/kidoku/tree/main/packages/ai#readme). The shop is pretend, so no money moves.

| The customer writes          | What happens                                                  |
| ---------------------------- | ------------------------------------------------------------- |
| `How much is a T-shirt?`     | The AI answers                                                |
| `Where is my order?`         | The AI looks up the order with a tool                         |
| `I want my 500 baht back`    | Your staff get a card in LINE, and the refund waits for a tap |
| `The shirt has a hole in it` | The AI calls a person, and the bot stays silent               |
| `talk to a person`           | The same, without the AI, so it works when the model is down  |

## Start

You need a Cloudflare account and a LINE Official Account with the [Messaging API](https://developers.line.biz/en/docs/messaging-api/getting-started/) turned on. The model runs on [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/), which costs money after a free amount for each day.

1. Copy this folder and install the packages:

   ```sh
   bunx giget gh:pyyupsk/kidoku/examples/ai-shop ai-shop
   cd ai-shop
   bun install
   cp .dev.vars.example .dev.vars
   ```

2. Fill in `LINE_CHANNEL_ACCESS_TOKEN` and `LINE_CHANNEL_SECRET` in `.dev.vars` from the [LINE Developers Console](https://developers.line.biz/console/). For now, write `none` for `STAFF_GROUP`.

3. Put the bot online:

   ```sh
   bun run login
   bun run deploy
   ```

4. In the LINE Developers Console, set the webhook URL to `https://<your-worker>/webhook`. Turn on "Use webhook", "Webhook redelivery" and "Allow bot to join group chats".

5. Add the bot to the group of your staff, and write `chat id` there. Put the answer in `STAFF_GROUP`, and deploy again:

   ```sh
   bun run deploy --durable-objects-code-update-mode immediate
   ```

Then write to your account from the table above.

## Make it yours

- [`src/shop.ts`](src/shop.ts) has the pretend order and refund. Connect your own database and payment service here
- [`src/assistant.ts`](src/assistant.ts) has the model, the instructions and the tools
- [`src/index.ts`](src/index.ts) has the routes

After the bot calls a person, it stays silent in that chat for 30 minutes, or until your staff tap "Start the bot" on the card.
