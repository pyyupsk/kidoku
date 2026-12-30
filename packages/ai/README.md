# @kidoku/ai

Answer the messages of your LINE Official Account with an AI agent. It connects an agent of the [AI SDK](https://ai-sdk.dev) to a [kidoku](https://github.com/pyyupsk/kidoku/tree/main/packages/kidoku#readme) bot on Cloudflare Workers, and works with models such as GPT, Claude, Gemini and Workers AI.

- 🧠 Remembers the last messages of each chat, and deletes them after a day
- 💬 Shows that the bot is typing while the model thinks
- 🔁 Asks the model again when it fails, and does not pay twice for an answer that it has
- 🛠️ Uses your tools, and does not repeat a finished one when something fails later
- ✋ Asks a person with two buttons before an important tool runs
- 🙋 Calls a person when the customer asks for one, or when it cannot help
- 💸 Limits the messages of each chat, so that one person cannot use up your money

Read [the docs](https://kidoku.fasu.dev/docs/ai/) on the website. To see it all in one bot, look at the [AI shop](https://github.com/pyyupsk/kidoku/tree/main/examples/ai-shop#readme).

## Start

```sh
bun add @kidoku/ai ai zod agents @ai-sdk/provider
```

This example uses [Workers AI](https://developers.cloudflare.com/workers-ai/). Add `AI: bindings.ai({ dev: { remote: true } })` to `env` in `cloudflare.config.ts`. The model always runs on Cloudflare, also in `cf dev`, so run `cf auth login` first. You can also use [another model](https://kidoku.fasu.dev/docs/ai/#change-the-model), for example with your own key of Anthropic, OpenAI or Google.

```ts
import { ai } from '@kidoku/ai';
import { createAI } from 'agents/models/ai-sdk';
import { ToolLoopAgent } from 'ai';
import { Bot } from 'kidoku';

const assistant = ai<Env>({
  agent: (env) =>
    new ToolLoopAgent({
      model: createAI({ binding: env.AI, collectLog: false })('@cf/openai/gpt-oss-120b'),
      maxOutputTokens: 2000,
      instructions: 'You work in a shirt shop. Answer in short, plain text without Markdown.',
    }),
});

const bot = new Bot<Env>().text('ping', 'pong').text(assistant.answer);
```

Put `assistant.answer` last. The routes before it answer first and cost nothing. Ask for plain text in `instructions`, because LINE shows Markdown as it is.

Set `maxOutputTokens`, because Workers AI stops after 256 tokens by default, and the thinking of the model counts too. kidoku does not send an answer that this limit cut. It logs an error, and the customer gets `texts.empty`.

The messages of your customers go to the company that runs the model. Tell your customers, and ask them not to send secrets.

## Docs

| Page                                                                                        | What you learn                                                  |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| [Answer with AI](https://kidoku.fasu.dev/docs/ai/)                                          | Change the model, and set the memory and the limit of each chat |
| [Let the agent call a person](https://kidoku.fasu.dev/docs/ai/#let-the-agent-call-a-person) | Hand the chat over to your staff                                |
| [Tools and approval](https://kidoku.fasu.dev/docs/tools/)                                   | Let the agent do work, and let a person decide first            |

## License

[MIT](https://github.com/pyyupsk/kidoku/blob/main/LICENSE) License © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk)
