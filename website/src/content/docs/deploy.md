---
title: Deploy a change
search: Update a LINE bot while customers write to it
description: Put new code online while customers write to your LINE bot.
---

Run the same command as the first time:

```sh
bun run deploy
```

A deploy does not lose a message that kidoku stored. The new code continues with it.

## Old code can run for 5 more minutes

After a deploy, a chat that is active can run your old code for up to 5 minutes, because Cloudflare [lets a running Durable Object finish first](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/). Other chats use the new code at once.

This includes the values from `env`. If you change the id of your staff group, an active chat can use the old one in that time.

## Use the new code at once

If you test a change or fix an urgent bug, do not wait:

```sh
bun run deploy --durable-objects-code-update-mode immediate
```

This stops the answers that are in progress. kidoku starts them again from the stored messages, so a handler can run twice. Work in a [step](/docs/steps/) that is already saved does not run again.

## Change a secret

Write the new value in `.dev.vars` and deploy. The command sends the file together with the code. When you change the channel secret in the LINE Developers Console, deploy at once, because the bot refuses each message with the old secret.

## Keep old buttons working

A card stays in the chat, so a customer can tap a button that you sent last month. When you rename an `action`, keep a route for the old name:

```ts
const size = action('order-size/:size');

bot
  .postback(size, ({ params }) => `Size ${params.size}, got it.`)
  .postback('size/:size', ({ params }) => `Size ${params.size}, got it.`);
```
