# @kidoku/sandbox

Chat with your LINE bot in the browser while you develop it. The sandbox acts as LINE on your computer, so you do not need a LINE account, a tunnel or a webhook URL.

It is a [Vite](https://vite.dev) plugin for bots that run on Cloudflare Workers, such as the ones that you write with [kidoku](https://github.com/pyyupsk/kidoku/tree/main/packages/kidoku).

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

Write any text for `LINE_CHANNEL_ACCESS_TOKEN` and `LINE_CHANNEL_SECRET` in `.dev.vars`. Then run `cf dev` and open the URL that it shows after "Sandbox". If your webhook is not at `/webhook`, use `sandbox({ webhook: '/your/path' })`.

## What it does

Your bot runs as it is, with its real webhook signature and its real Durable Object. The sandbox catches each call to `api.line.me` and `api-data.line.me`, so nothing goes to your LINE account. A call to another service, such as an AI model, is real. The plugin works only in development and adds nothing to the code that you deploy.

Each start of `cf dev` makes a new customer.

## Limits

- The page shows text only. An image or a card shows as its alternative text or its type
- The sandbox takes a message that LINE refuses, for example a text that is too long
- A push to another chat does not show
