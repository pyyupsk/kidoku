---
title: Put it online
search: Deploy a LINE bot to Cloudflare Workers
description: Connect the bot to a LINE Official Account and deploy it to Cloudflare Workers.
---

You need a Cloudflare account and a LINE Official Account. In Thailand, an account that uses the Reply API must [register with LINE](https://lineforbusiness.com/th/news/20261221) from February 1, 2027.

## Get a LINE account for the bot

1. [Create a LINE Official Account](https://developers.line.biz/en/docs/messaging-api/getting-started/), or use one that you have.
2. Turn on the Messaging API in the [LINE Official Account Manager](https://manager.line.biz/). LINE asks you to choose a provider. You cannot change the provider later.
3. Open your channel in the [LINE Developers Console](https://developers.line.biz/console/).

## Copy the two secrets

In the console, copy the two values of your channel:

- The channel secret is in the "Basic settings" tab
- The long-lived channel access token is at the end of the "Messaging API" tab. If you do not see one, select "Issue"

Write them in `.dev.vars`, in place of the word `sandbox`:

```sh title=".dev.vars"
LINE_CHANNEL_ACCESS_TOKEN=your-access-token
LINE_CHANNEL_SECRET=your-channel-secret
```

Do not commit this file. A person who has the access token can send messages as your account.

## Deploy

```sh
bun run login
bun run deploy
```

The first command opens your browser to log in to Cloudflare. The second one uploads the bot with the values from `.dev.vars`, and shows the URL of your Worker.

## Tell LINE where the bot is

Open the "Messaging API" tab of your channel in the LINE Developers Console.

1. Set the webhook URL to the URL of your Worker with `/webhook` at the end, for example `https://my-bot.example.workers.dev/webhook`.
2. Select "Verify". LINE shows "Success" when the bot answers. If it shows an error right after your first deploy, wait two minutes and try again, because a new URL does not work everywhere at once.
3. Turn on "Use webhook".
4. Turn on "Webhook redelivery" and confirm the note about duplicate events, because kidoku skips an event that it already has. LINE then sends a message again if your Worker could not store it.
5. Turn off "Auto-reply messages" and "Greeting messages". They are on in a new account, and LINE sends them next to the answers of your bot.

## Try it on your phone

Scan the QR code in the same tab to add the account as a friend, and send `ping`. The bot answers `pong`.

If "Verify" shows an error or no answer comes, see [Fix a problem](/docs/problems/).
