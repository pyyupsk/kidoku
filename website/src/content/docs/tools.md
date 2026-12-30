---
title: Tools and approval
search: AI tools and human approval in a LINE bot
description: Let the AI agent of your LINE bot do work, and let a person decide about the important part.
---

A tool is a function that the model can call, for example to find an order or to pay money back. The model decides when to use it, so it can be wrong. For work that costs money, a person can decide first.

The samples use `createModel` from [Answer with AI](/docs/ai/#change-the-model).

## Give the agent a tool

`agent` also gets the `event` and the `chat`, so a tool knows who the customer is:

```ts
import { ai } from '@kidoku/ai';
import { tool, ToolLoopAgent } from 'ai';
import { z } from 'zod';

const assistant = ai<Env>({
  agent: (env, { event, chat }) =>
    new ToolLoopAgent({
      model: createModel(env),
      instructions:
        'You work in a shirt shop. Answer in short, plain text.',
      tools: {
        orderShirt: tool({
          description: 'Orders one shirt for this customer.',
          inputSchema: z.object({ size: z.enum(['S', 'M', 'L']) }),
          execute: ({ size }) =>
            orderShirt(env, {
              customer: chat.id,
              size,
              key: event.webhookEventId,
            }),
        }),
      },
    }),
});
```

Take the customer from `chat.id`, and never from the input of a tool. A customer can write any id, and the model believes it.

Return only what the model needs. Each result costs money and goes to the company that runs the model. If a tool throws an error, the model sees its text and can tell the customer, so keep secrets out of it.

## Do the work once

kidoku saves each step of the agent, which is one answer of the model together with the results of its tools. If something fails later, the agent continues after the last saved step, and a finished tool does not run again.

A tool can still run twice if the Worker stops in the middle of its step. For orders and payments, send an id such as `event.webhookEventId` to the other service, so that it can refuse the second request. In the sample above, this is `key`.

One message can use the model many times. Set the most steps with `stopWhen: isStepCount(5)` in the `ToolLoopAgent`, with `isStepCount` from `ai`. The default is 20.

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
      instructions: `You work in a shirt shop.
If a person did not allow a refund, use the tool again only when
the customer asks for it again or gives a reason.`,
      tools: {
        refund: tool({
          description: 'Pays money back to this customer.',
          inputSchema: z.object({ amount: z.number() }),
          execute: ({ amount }, { toolCallId }) =>
            payBack(env, { customer: chat.id, amount, key: toolCallId }),
        }),
      },
      toolApproval: { refund: 'user-approval' },
    }),
  staff: (env) => env.STAFF_GROUP,
});

const bot = new Bot<Env>({ plugins: [assistant] }).text(assistant.answer);
```

`STAFF_GROUP` is the [id of the group](/docs/staff/#get-the-id-of-the-group) of your staff. The request goes there, and everyone in the group can decide:

```text chat
note: The chat with the customer
customer: The shirt has a hole. Can I get my money back?
bot: I asked a person. Please wait for the answer.
note: The group of your staff
approval: The shirt has a hole. Can I get my money back?
```

The tool runs only after a tap on "Allow". The customer then gets the answer of the model as a push message, which counts toward your message quota.

`toolCallId` stays the same when an approved tool runs again. Send it to your payment service, so that it pays only once.

Without `staff`, the customer decides. In a group, only the member who asked can do it.

## After the decision

| What happens                                    | What the customer gets                                            |
| ----------------------------------------------- | ----------------------------------------------------------------- |
| Your staff allow the work                       | The tool runs, and the model answers                              |
| Your staff do not allow it                      | The model learns that and answers in its own words                |
| The customer decides, and says no               | The text `notDone`. The model does not run                        |
| LINE does not take the request                  | The text `unreachable`, for example because the group id is wrong |
| The input has more than 20,000 characters or so | The text `tooLong`, because a person must see all of it           |

- A decision counts once, and a request ends after a day. The customer can keep writing in that time
- While a request waits, the same customer cannot start another one for the same tool
- After the decision, the model can ask again. So let the tool refuse work that is already done, for example a second refund of one order
- After a no from your staff, the customer gets `notDone` if the model returns no text or asks for the same tool again

kidoku writes in the memory of the chat what your staff did not allow, so that the model asks again only for a new reason. If the model asks for the same tool within a day, kidoku first asks it once more, with only the last message of the customer. Your staff get a new card only if the model asks for the tool both times. This also happens after work that your staff allowed, because some models ask for a refund again when the customer only asks if it was paid.

Models differ here, so try your bot with a "no" too.

## Use your own words

The card shows the name of the customer, the name of the tool and all of its input. Change the words with `texts`:

```ts
import { ai } from '@kidoku/ai';
import { z } from 'zod';

const refundInput = z.object({ amount: z.number() });

const assistant = ai<Env>({
  agent: createAgent,
  staff: (env) => env.STAFF_GROUP,
  texts: {
    wait: 'One moment, please. I ask our staff.',
    request: ({ input }) => ({
      title: 'Pay money back',
      rows: { Amount: `${refundInput.parse(input).amount} baht` },
    }),
    approveButton: 'Pay',
    denyButton: 'Do not pay',
  },
});
```

`createAgent` is your function that returns the `ToolLoopAgent`. Use `refundInput` as the `inputSchema` of the tool too. `request` also gets the name of the `tool`, so it can use other words for each one.

Show all of `input`, because the tool gets exactly that, and a person must see what they allow.

| Text                          | Where it shows                                           |
| ----------------------------- | -------------------------------------------------------- |
| `wait`                        | The answer to the customer while your staff decide       |
| `unreachable`                 | The answer to the customer when LINE refuses the request |
| `tooLong`                     | The answer to the customer when the input is too long    |
| `notDone`                     | The answer to the customer after a no                    |
| `label`                       | The small line at the top of the card                    |
| `customer`                    | The name of the row with the customer                    |
| `message`                     | The line above the message of the customer               |
| `approveButton`, `denyButton` | The two buttons, up to 40 characters each                |
| `approved`, `denied`          | The answer to your staff after they decide               |
| `expired`                     | The answer to a tap on a request that has ended          |

To design the card yourself, return a box of a Flex Message from `request`, as in [handoff](/docs/staff/#design-the-card-yourself). kidoku puts the two buttons under it. If LINE refuses your card, kidoku logs the reason and sends the default one.
