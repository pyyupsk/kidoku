---
title: Answer with AI
search: Answer LINE messages with an AI agent
description: Let an AI model answer the LINE messages that no route takes.
---

`@kidoku/ai` connects an agent of the [AI SDK](https://ai-sdk.dev) to your bot. An agent is a model with instructions and, if you want, [tools](/docs/tools/). Your routes still answer first, and the model gets the rest.

## Add the agent

This page starts with [Workers AI](https://developers.cloudflare.com/workers-ai/), which runs models on Cloudflare and needs no other account.

1. Install the packages:

   ```sh
   bun add @kidoku/ai ai zod agents @ai-sdk/provider
   ```

2. Add the binding to `env` in `cloudflare.config.ts`:

   ```ts title="cloudflare.config.ts"
   AI: bindings.ai({ dev: { remote: true } }),
   ```

3. Run `cf auth login`. The model runs on Cloudflare also while you develop, so it can cost money there.

Then add the agent to your bot:

```ts title="src/index.ts"
import { ai } from '@kidoku/ai';
import { createAI } from 'agents/models/ai-sdk';
import { ToolLoopAgent } from 'ai';
import { Bot } from 'kidoku';

const assistant = ai<Env>({
  agent: (env) =>
    new ToolLoopAgent({
      model: createAI({ binding: env.AI, collectLog: false })(
        '@cf/openai/gpt-oss-120b',
      ),
      maxOutputTokens: 2000,
      instructions:
        'You sell shirts. Answer in short, plain text without Markdown.',
    }),
});

const bot = new Bot<Env>().text('ping', 'pong').text(assistant.answer);
```

Put `assistant.answer` last. The routes before it answer first and cost nothing.

Ask for plain text in `instructions`, because LINE shows Markdown as it is. Set `maxOutputTokens`, because Workers AI stops after 256 tokens by default, and the thinking of the model counts too. kidoku does not send an answer that this limit cut. It logs an error, and the customer gets the text `empty`.

## Change the model

Only `model` changes. The rest of the bot stays the same.

With `createAI`, change the name. A name that starts with `@cf/` runs on Cloudflare. You pay for the other companies with the credits of your Cloudflare account:

```ts
import { createAI } from 'agents/models/ai-sdk';

const createModel = (env: Env) =>
  createAI({ binding: env.AI, collectLog: false })(
    'anthropic/claude-opus-5.6',
  );
```

`createAI` sends the messages through the AI Gateway of Cloudflare, which can store them in its log. `collectLog: false` turns that off.

To pay a company with your own key, use its package:

```sh
bun add @ai-sdk/anthropic
```

```ts
import { createAnthropic } from '@ai-sdk/anthropic';

const createModel = (env: Env) =>
  createAnthropic({ apiKey: env.ANTHROPIC_API_KEY })('claude-opus-5-6');
```

Write `ANTHROPIC_API_KEY` in `.dev.vars`, and add `ANTHROPIC_API_KEY: bindings.secret()` to `env` in `cloudflare.config.ts`.

| Company   | Package             | Function                   |
| --------- | ------------------- | -------------------------- |
| OpenAI    | `@ai-sdk/openai`    | `createOpenAI`             |
| Anthropic | `@ai-sdk/anthropic` | `createAnthropic`          |
| Google    | `@ai-sdk/google`    | `createGoogleGenerativeAI` |

Models use tools in different ways, so try your bot again after a change.

## Set the memory and the limit

```ts
import { ai } from '@kidoku/ai';

const assistant = ai<Env>({
  agent: createAgent,
  memory: { messages: 20, minutes: 24 * 60 },
  limit: { messages: 50, minutes: 24 * 60 },
  texts: {
    limit: 'You asked a lot today. Please try again tomorrow.',
    empty: 'Sorry, I do not know. Please ask in another way.',
  },
});
```

`createAgent` is your function that returns the `ToolLoopAgent`. The numbers here are the defaults.

- `memory` is how many messages the model sees again, from the customer and from the bot, and for how long after the last one. More messages cost more
- `limit` is how many messages of one chat go to the model in that time. After that, the bot answers with the text `limit`. A group counts as one chat
- `empty` is the answer when the model returns no text, or when `maxOutputTokens` cut it

## Let the agent call a person

Give the agent the tool `callPerson` and the plugin [`handoff`](/docs/staff/#hand-a-chat-over-to-a-person). The agent then hands the chat over when the customer asks for a person, or when it cannot help:

```ts
import { ai, callPerson } from '@kidoku/ai';
import { ToolLoopAgent } from 'ai';
import { Bot } from 'kidoku';
import { handoff } from 'kidoku/handoff';

const person = handoff<Env>({ staff: (env) => env.STAFF_GROUP });

const assistant = ai<Env>({
  agent: (env) =>
    new ToolLoopAgent({
      model: createModel(env),
      instructions:
        'You work in a shirt shop. Call a person for complaints.',
      tools: { callPerson },
    }),
  handoff: person,
});

const bot = new Bot<Env>({ plugins: [person, assistant] })
  .text('talk to a person', person.start)
  .text(assistant.answer);
```

`createModel` is the function from [Change the model](#change-the-model).

- Keep the name `callPerson` in `tools`, because kidoku looks for it
- Set `handoff` in `ai()`. Without it, kidoku logs an error and does not ask the model
- Put `person` in `plugins`, or the bot keeps answering while your staff talk
- Keep a route such as `talk to a person`. It works even when the model fails or the chat is over its limit

## When the model is slow or fails

- LINE shows that the bot is typing, for up to 60 seconds. It does this only in a chat with one person
- If an answer takes more than about a minute, kidoku sends it as a push message, which counts toward your message quota
- If the model fails, or one step takes more than 2 minutes, kidoku asks again for about 18 hours, up to 17 times. The customer gets no message in that time
- A long answer becomes up to five messages of 5,000 characters. kidoku cuts the rest

## Tell your customers

The messages of your customers go to the company that runs the model. Tell your customers that an AI answers, and ask them not to send secrets.

The [AI shop](https://github.com/pyyupsk/kidoku/tree/main/examples/ai-shop#readme) is a whole bot with an agent, a tool that needs approval, and a handoff.
