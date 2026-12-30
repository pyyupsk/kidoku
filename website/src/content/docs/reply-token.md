---
title: Expired reply tokens
search: 'LINE invalid reply token: causes and fixes'
description: Why LINE says that a reply token is invalid, and how a bot can still answer when its AI or another service is slow.
---

LINE answers a reply with status 400 and `Invalid reply token` when the token expired, or when you already used it. A token works once, and only for one minute after your bot gets the message. If your answer takes longer, send it as a push message.

kidoku does this for you. The first part of this page is for every LINE bot, also without kidoku.

## The rules of a reply token

These are the rules in the [reference of LINE](https://developers.line.biz/en/reference/messaging-api/#send-reply-message):

- A token works for one reply, which can have up to five messages
- You have one minute after your bot gets the webhook. LINE does not promise that a later reply works
- When LINE delivers a webhook again, the token gets a new minute. It does not work if you already used it, or if the event is more than 20 minutes old
- LINE can change the time without notice, so do not write code that counts on the exact time

## Find the cause

| What happens                                            | What to do                                                       |
| ------------------------------------------------------- | ---------------------------------------------------------------- |
| An AI or another service needs more than a minute       | Send the answer as a push message                                |
| Your code replies twice to one message                  | Put all messages in one reply                                    |
| LINE delivers the same message twice                    | Keep each `webhookEventId`, and skip an id that you already know |
| A reply seems to fail, but LINE took it, and you repeat | Do not send a push message, because the customer has the answer  |

The last one is hard to see, because LINE gives the same error for an expired token and for a used one. A reply also has no retry key, which could tell LINE that two requests are the same.

## Send a push message instead

Try the reply first, because it is free. Send a push message only when LINE refuses the token:

```ts
const send = (token: string, path: string, body: object, headers = {}) =>
  fetch(`https://api.line.me/v2/bot/message/${path}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });

async function answer(
  token: string,
  replyToken: string,
  to: string,
  text: string,
) {
  const messages = [{ type: 'text', text }];
  const reply = await send(token, 'reply', { replyToken, messages });

  if (
    reply.status === 400 &&
    (await reply.text()).includes('Invalid reply token')
  ) {
    const retryKey = crypto.randomUUID();

    await send(
      token,
      'push',
      { to, messages },
      { 'x-line-retry-key': retryKey },
    );
  }
}
```

`to` is the id of the customer, the group or the room. If you send the push message again after an error, use the same retry key. LINE then sends it only once, for [24 hours](https://developers.line.biz/en/docs/messaging-api/retrying-api-request/).

This code is not enough when the work is slow:

- LINE counts a webhook as failed when your server does not answer within [2 seconds](https://developers.line.biz/en/docs/messaging-api/check-webhook-error-statistics/), so you must answer it before the work ends
- On Cloudflare Workers, work in [`waitUntil`](https://developers.cloudflare.com/workers/runtime-apis/context/) stops 30 seconds after that answer
- If the work stops, the message is gone, unless you stored it first

## What kidoku does

kidoku stores the message, tells LINE that it arrived, and then runs your handler. Your code has no reply token in it:

```ts
bot.text('order :item', async ({ env, event, params, step }) => {
  const id = await step('order', () =>
    createOrder(env, params.item, event.webhookEventId),
  );

  return `Your order is ${id}.`;
});
```

If `createOrder` takes 90 seconds, kidoku tries the reply, sees that the token expired, and sends the answer as a push message. It saves the answer with its retry key first, so a second try does not send it twice. [How it works](/docs/reliability/) shows the other errors that it handles, and the one case where a customer can get an answer twice.

## Spend less of your quota

A push message counts toward the [message quota](https://developers.line.biz/en/docs/messaging-api/pricing/) of your account, and a reply does not.

- Give your calls to other services a time limit of less than a minute
- Send a button such as "Show my order". A tap on it is a new event with a new token, so that answer is free
- To send no late answers at all, use `new Bot<Env>({ push: false })`

While a customer waits, LINE can [show that the bot is typing](https://developers.line.biz/en/docs/messaging-api/use-loading-indicator/) for up to 60 seconds. This does not give the token more time. [`@kidoku/ai`](/docs/ai/#when-the-model-is-slow-or-fails) turns it on for you.
