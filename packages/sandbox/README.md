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

Your bot runs as it is, with its real webhook signature and its real Durable Object. The sandbox catches each call to LINE, so nothing goes to your LINE account. A call to another service, such as an AI model, is real. The plugin works only in development and adds nothing to the code that you deploy.

- 💬 Lets you write as a customer or as your staff, and send images, stickers and locations
- 🔍 Shows each call that your bot made to LINE, and the reason when it failed
- 🚫 Refuses a message that LINE refuses, for example a text that is too long
- 🎨 Shows the Flex Messages in your folder `cards/`, where you can change them and save them in your code
- 🔌 Simulates a problem: LINE is down or slow, no push is left, or each webhook comes twice

## Docs

| Page                                                                                     | What you learn                                      |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------- |
| [Chat and problems](https://kidoku.fasu.dev/docs/sandbox/)                               | Use the chat, read the calls and simulate a problem |
| [Cards](https://kidoku.fasu.dev/docs/cards/)                                             | Make a card and change it in the browser            |
| [What only LINE can show](https://kidoku.fasu.dev/docs/sandbox/#what-only-line-can-show) | Know what to try on a real phone                    |

The reasons for a wrong Flex Message come from [line-flex-message-preview](https://github.com/linyiru/line-flex-message-preview).

The sandbox is not a product of LINE. kidoku is not affiliated with LINE or Cloudflare.

## License

[MIT](https://github.com/pyyupsk/kidoku/blob/main/LICENSE) License © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk)

The page shows the logo of kidoku, and the MIT License does not cover the logo. See [what you can do with it](https://github.com/pyyupsk/kidoku/blob/main/brand/LICENSE).
