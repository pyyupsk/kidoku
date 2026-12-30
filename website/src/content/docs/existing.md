---
title: Add it to your app
search: Add a LINE bot to a Hono app
description: Add a LINE bot to a Hono app that already runs on Cloudflare Workers.
---

This page is for an app that already runs on Cloudflare Workers and has a `cloudflare.config.ts`. For a new project, [start a bot](/docs/) with one command.

## Install the package

```sh
bun add kidoku
```

## Add the webhook

Add the bot to the file that exports your app:

```ts title="src/index.ts"
import { Hono } from 'hono';
import { Bot } from 'kidoku';

const bot = new Bot<Env>().text('ping', 'pong');

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox;

export default app;
```

`Inbox` is the Durable Object that stores each message before LINE hears that it arrived. The name must be `Inbox`, and the export must be in the entry file of the Worker.

If a middleware of your app asks for a login, add the webhook before it. kidoku checks the signature of LINE itself.

## Add the storage and the secrets

```ts title="cloudflare.config.ts"
import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'my-app',
    compatibilityDate: '2026-12-17',
    entrypoint,
    env: {
      LINE_CHANNEL_ACCESS_TOKEN: bindings.secret(),
      LINE_CHANNEL_SECRET: bindings.secret(),
    },
    exports: {
      Inbox: exports.durableObject({ storage: 'sqlite' }),
    },
  },
});
```

Keep the values that your app already has, and add the two secrets and `Inbox`. Then run `cf workers types`, so that TypeScript knows them in `Env`.

## Add the sandbox

The sandbox lets you chat with the bot in your browser. It is a Vite plugin for development:

```sh
bun add --dev @kidoku/sandbox
```

```ts title="vite.config.ts"
import { cloudflare } from '@cloudflare/vite-plugin';
import { sandbox } from '@kidoku/sandbox';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [cloudflare(), sandbox()] });
```

```sh title=".dev.vars"
LINE_CHANNEL_ACCESS_TOKEN=sandbox
LINE_CHANNEL_SECRET=sandbox
```

Run `cf dev` and open the URL after "Sandbox". If your webhook is not at `/webhook`, use `sandbox({ webhook: '/your/path' })`.

When the bot works there, [put it online](/docs/online/).
