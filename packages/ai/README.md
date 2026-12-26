# @kidoku/ai

Answer LINE messages with AI. It connects an agent of the [AI SDK](https://ai-sdk.dev) to a [kidoku](https://github.com/pyyupsk/kidoku#readme) bot.

- 🧠 Remembers the last messages of each chat, and deletes them after a day
- 💬 Shows that the bot is typing while the model thinks
- 🔁 Asks the model again when it fails, and does not pay twice for an answer that it has
- 🛠️ Uses your tools, and does not repeat a finished one when something fails later
- ✋ Asks a person with two buttons before an important tool runs
- 🙋 Calls a person when the customer asks for one, or when it cannot help
- 💸 Limits the messages of each chat, so that one person cannot use up your money

## Start

```sh
bun add @kidoku/ai ai zod workers-ai-provider
```

This example uses [Workers AI](https://developers.cloudflare.com/workers-ai/). Add `AI: bindings.ai({ dev: { remote: true } })` to `env` in `cloudflare.config.ts`. The model always runs on Cloudflare, also in `cf dev`, so run `cf auth login` first. Any other [model of the AI SDK](https://ai-sdk.dev/providers/ai-sdk-providers) works too.

```ts
import { ai } from '@kidoku/ai';
import { ToolLoopAgent } from 'ai';
import { Bot } from 'kidoku';
import { createWorkersAI } from 'workers-ai-provider';

const assistant = ai<Env>({
  agent: (env) =>
    new ToolLoopAgent({
      model: createWorkersAI({ binding: env.AI })('@cf/zai-org/glm-4.7-flash'),
      instructions: 'You work in a shirt shop. Answer in short, plain text without Markdown.',
    }),
});

const bot = new Bot<Env>().text('ping', 'pong').text(assistant.answer);
```

Put `assistant.answer` last. The routes before it answer first and cost nothing. Ask for plain text in `instructions`, because LINE shows Markdown as it is.

## Tools

A tool lets the agent look something up or do some work. `agent` also gets the `event` and the `chat`, so a tool knows who the customer is:

```ts
import { ai } from '@kidoku/ai';
import { tool, ToolLoopAgent } from 'ai';
import { z } from 'zod';

const assistant = ai<Env>({
  agent: (env, { event, chat }) =>
    new ToolLoopAgent({
      model: createModel(env),
      instructions: 'You work in a shirt shop. Answer in short, plain text without Markdown.',
      tools: {
        createOrder: tool({
          description: 'Orders one shirt for this customer.',
          inputSchema: z.object({ size: z.enum(['S', 'M', 'L']) }),
          execute: ({ size }) => createOrder(env, chat.id, size, event.webhookEventId),
        }),
      },
    }),
});
```

Take the customer from `chat.id`, and never from the input of a tool. A customer can write any id, and the model believes it.

kidoku saves each step of the agent, which is one answer of the model together with the results of its tools. If the model fails or the Worker stops later, the agent continues after the last saved step.

- A tool can still run twice if the Worker stops in the middle of its step. For orders and payments, also send an id such as `event.webhookEventId` to the other service, so that it can refuse the second request
- The model decides when to use a tool, so it can be wrong. Let a person [approve](#ask-before-a-tool-runs) work such as a refund
- If a tool throws, the model sees the text of the error and can tell the customer. Keep secrets out of it
- Return only what the model needs, because each result costs money and goes to the company that runs the model
- One message can use the model many times. Set the most steps with `stopWhen: isStepCount(5)` in the `ToolLoopAgent`. The default is 20

## Ask before a tool runs

Name the tool in `toolApproval`, and add the assistant to `plugins`, because it must see the taps on its buttons:

```ts
import { ai } from '@kidoku/ai';
import { tool, ToolLoopAgent } from 'ai';
import { Bot } from 'kidoku';
import { z } from 'zod';

const assistant = ai<Env>({
  agent: (env, { chat }) =>
    new ToolLoopAgent({
      model: createModel(env),
      instructions:
        'You work in a shirt shop. If a person does not allow a refund, do not ask again.',
      tools: {
        refund: tool({
          description: 'Pays money back to this customer.',
          inputSchema: z.object({ amount: z.number() }),
          execute: ({ amount }, { toolCallId }) => payBack(env, chat.id, amount, toolCallId),
        }),
      },
      toolApproval: { refund: 'user-approval' },
    }),
  staff: (env) => env.STAFF_GROUP,
  texts: {
    wait: 'รอพนักงานยืนยันสักครู่นะคะ',
  },
});

const bot = new Bot<Env>({ plugins: [assistant] }).text(assistant.answer);
```

With `staff`, the request goes to that chat, and everyone in it can decide. The customer then gets the answer as a push message. If LINE refuses the request, for example because the id of the chat is wrong, the customer gets `texts.unreachable`. Without `staff`, the customer decides, and in a group only the member who asked.

When a person does not allow the work, the tool does not run. The model learns who said no, and it answers the customer in its own words. If it returns no text, or asks for the same tool again, the customer gets `texts.notDone`. The model can still ask for another tool. When the customer writes again, the model can ask for the same tool again.

A decision counts once, and a request ends after a day. The customer can keep writing in that time. `toolCallId` stays the same when an approved tool runs again, so send it to your payment service to pay only once.

The card shows the name of the customer, the name of the tool and all of its input. Use your own words with `texts`:

```ts
const refundInput = z.object({ amount: z.number() }); // also the inputSchema of the tool

const assistant = ai<Env>({
  agent: createAgent,
  staff: (env) => env.STAFF_GROUP,
  texts: {
    label: 'รออนุมัติ',
    customer: 'ลูกค้า',
    message: 'ลูกค้าพิมพ์ว่า',
    request: ({ input }) => ({
      title: 'ขอคืนเงิน',
      rows: { ยอดเงิน: `${refundInput.parse(input).amount} บาท` },
    }),
    approveButton: 'อนุมัติ',
    denyButton: 'ไม่อนุมัติ',
  },
});
```

`request` also gets `tool`, so it can use other words for each tool. To design the card yourself, return a box of a [Flex Message](https://developers.line.biz/en/docs/messaging-api/using-flex-messages/) in place of the title and the rows. kidoku puts the two buttons under it.

If you write your own `request`, show all of `input`. The tool gets exactly that input, and the person must see what they allow. If LINE refuses a card that you design, kidoku logs the reason and sends the default one. Try your card in the [Flex Message Simulator](https://developers.line.biz/flex-simulator/) first.

## Call a person

Give the agent the tool `callPerson` and the [`handoff`](https://github.com/pyyupsk/kidoku/tree/main/packages/kidoku#readme) plugin of kidoku. The agent then hands the chat over when the customer asks for a person, or when it cannot help:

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
      instructions: 'You work in a shirt shop. Call a person for complaints.',
      tools: { callPerson },
    }),
  handoff: person,
});

const bot = new Bot<Env>({ plugins: [person, assistant] })
  .text('talk to a person', person.start)
  .text(assistant.answer);
```

The customer gets the `wait` text of `handoff`, your staff get its card, and the bot stays silent in this chat for 30 minutes. The card shows the last message of the customer.

- Set `handoff` in `ai()`. Without it, kidoku logs an error for the first message and does not ask the model
- Keep the name `callPerson` in `tools`, because kidoku looks for it
- Put `person` in `plugins`, or the bot keeps answering while your staff talk
- Keep a route such as `talk to a person`, because it works even when the model fails or the chat is over its limit

## Settings

```ts
const assistant = ai<Env>({
  agent: createAgent,
  memory: { messages: 20, minutes: 24 * 60 },
  limit: { messages: 50, minutes: 24 * 60 },
  texts: {
    limit: 'วันนี้ถามครบแล้วค่ะ ลองใหม่พรุ่งนี้นะคะ',
    empty: 'ขออภัยค่ะ ลองถามใหม่อีกครั้งนะคะ',
  },
});
```

- `memory` is how many messages the model sees again, from the customer and from the bot, and for how long after the last one. More messages cost more
- `limit` is how many messages of one chat go to the model in that time. After that, the bot answers with `texts.limit`. A group counts as one chat
- `texts.empty` is the answer when the model returns no text

## Good to know

- The messages of your customers go to the company that runs the model. Tell your customers, and ask them not to send secrets
- If an answer takes more than about a minute, kidoku sends it as a push message, which counts toward your message quota
- If the model fails, kidoku asks again for about 18 hours, up to 17 times. The customer gets no message in that time
- LINE shows the typing animation only in a chat with one person, for up to 60 seconds
- A long answer becomes up to five messages of 5,000 characters. The rest is cut

## License

[MIT](https://github.com/pyyupsk/kidoku/blob/main/LICENSE) License © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk)
