---
title: kidoku or the LINE SDK
search: 'kidoku or @line/bot-sdk: which one for a LINE bot'
description: What the official LINE SDK does, what kidoku adds, and when the SDK alone is the better choice.
---

`@line/bot-sdk` is the official SDK of LINE for Node.js. It calls the Messaging API and checks signatures, and you write the rest of the bot. kidoku is a framework for the bot itself. It has routes, stores each message, and sends an answer again when something fails.

- Use the SDK alone if your bot does not run on Cloudflare Workers, or if you only send messages and do not answer any
- Use kidoku if your bot answers customers on Cloudflare Workers, and an answer must not get lost
- Use both if your bot also needs a part of LINE that kidoku does not have, such as a rich menu

## The differences

| Part                                  | `@line/bot-sdk`                  | kidoku                                              |
| ------------------------------------- | -------------------------------- | --------------------------------------------------- |
| Who makes it                          | LINE                             | An independent open source project                  |
| Where it runs                         | Node.js 22 or later              | Cloudflare Workers, with Hono                       |
| How to answer                         | You call `replyMessage`          | You return the answer from a [route](/docs/routes/) |
| The server stops before the answer    | You store the message yourself   | Starts again from the stored message                |
| LINE is down                          | You send it again yourself       | Tries again for about 18 hours                      |
| The reply token expired               | You send a push message yourself | [Sends a push message](/docs/reply-token/)          |
| LINE delivers a message twice         | You compare the ids yourself     | Answers once                                        |
| Rich menus, audiences, LIFF, insights | Has clients for them             | Does not have them                                  |
| Try the bot without a LINE account    | Not part of it                   | Has a [sandbox](/docs/sandbox/) in the browser      |
| Version                               | 11.5, on npm since 2017          | 0.2, so its methods can still change                |

LINE names only Node.js for the SDK. In a test with version 11.5.0, its signature check and its `replyMessage` also worked in the runtime of Cloudflare Workers.

## The same bot with each

This bot answers "ping" with "pong". With the SDK on Hono:

```ts title="With @line/bot-sdk"
import {
  messagingApi,
  validateSignature,
  type webhook,
} from '@line/bot-sdk';
import { Hono } from 'hono';

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', async (c) => {
  const body = await c.req.text();
  const signature = c.req.header('x-line-signature') ?? '';

  if (!validateSignature(body, c.env.LINE_CHANNEL_SECRET, signature)) {
    return c.text('Wrong signature', 401);
  }

  const client = new messagingApi.MessagingApiClient({
    channelAccessToken: c.env.LINE_CHANNEL_ACCESS_TOKEN,
  });
  const { events }: webhook.CallbackRequest = JSON.parse(body);

  for (const event of events) {
    if (
      event.type === 'message' &&
      event.message.type === 'text' &&
      event.message.text === 'ping' &&
      event.replyToken
    ) {
      await client.replyMessage({
        replyToken: event.replyToken,
        messages: [{ type: 'text', text: 'pong' }],
      });
    }
  }

  return c.body(null, 200);
});

export default app;
```

With kidoku:

```ts title="With kidoku"
import { Hono } from 'hono';
import { Bot } from 'kidoku';

const bot = new Bot<Env>().text('ping', 'pong');

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox;

export default app;
```

The first one is fine for a quick answer. If LINE is down at that moment, the customer gets nothing. The second one stores the message and tries again. For that it needs a Durable Object, which [Add it to your app](/docs/existing/) shows.

## Use both

Call the SDK in a handler for a part that kidoku does not have. This route gives a rich menu to a customer:

```ts
import { messagingApi } from '@line/bot-sdk';

bot.text('member', async ({ env, event, step }) => {
  const userId = event.source?.userId;

  if (!userId) {
    return 'We cannot see who you are here.';
  }

  const client = new messagingApi.MessagingApiClient({
    channelAccessToken: env.LINE_CHANNEL_ACCESS_TOKEN,
  });

  await step('menu', () =>
    client.linkRichMenuIdToUser(userId, 'richmenu-123'),
  );

  return 'You have the menu for members now.';
});
```

Do not answer with `replyMessage` in a handler of kidoku. The reply token works only once, so the answer that you return then has no token left.

## Change from the SDK to kidoku

1. [Add kidoku to your app](/docs/existing/), and give your webhook route to `bot.webhook`.
2. Move each `if` of your event loop to a [route](/docs/routes/), and return the messages instead of a call to `replyMessage`. A handler can also return the message objects that you have now.
3. Replace `pushMessage` to another chat with [`push`](/docs/staff/#send-a-message-to-the-group).
4. Put orders and payments in a [step](/docs/steps/), because a handler can run more than once.
5. Try it in the [sandbox](/docs/sandbox/), then deploy.
