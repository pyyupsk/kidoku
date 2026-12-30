---
title: How it works
search: How a LINE bot keeps messages when something fails
description: What happens to a LINE message from the moment it arrives, and what kidoku does when something fails.
---

LINE sends each message to your bot and waits for "got it". Many bots say it first and do the work after that. If the work then fails, the message is gone, and the customer sees that you read it and gets no answer.

kidoku stores the message before it says "got it", so it can start again from there.

## The way of a message

1. LINE sends the message to your webhook. kidoku checks the signature.
2. kidoku stores the message in a Durable Object, which is a small storage of Cloudflare. Each chat has its own.
3. LINE hears that the message arrived.
4. Your handler runs and gives an answer.
5. kidoku saves the answer, together with the changes of the [memory](/docs/memory/) and the messages to [other chats](/docs/staff/).
6. kidoku sends the answer to LINE. When LINE takes it, kidoku deletes the message.

```text timeline
The message stays in the storage until LINE takes the answer, also when something fails.
```

If step 4 fails, your handler runs again. If step 6 fails, kidoku sends the saved answer again, and your handler does not run a second time.

## When something fails

| What happens                                  | What kidoku does                                                     |
| --------------------------------------------- | -------------------------------------------------------------------- |
| LINE is down, or your handler throws an error | Tries again after 1 second, then 2, then 4, for about 18 hours       |
| Your handler makes no progress for 2 minutes  | Stops the wait, answers newer messages, and tries again              |
| The Worker stops in the middle of an answer   | Starts again from the stored message                                 |
| The reply token expired                       | Sends the answer as a push message                                   |
| LINE refuses the message with status 400      | Logs the reason and stops, because the same message would fail again |
| LINE delivers the same message twice          | Answers once. kidoku keeps the id of an answered message for a day   |

You can see most of these in the [sandbox](/docs/sandbox/#simulate-a-problem), which can act as if LINE is down or slow.

## Late answers and your quota

LINE gives a [reply token](/docs/reply-token/) with each message. A reply is free, but the token works for only about one minute. After that, kidoku sends the answer as a push message, which counts toward the message quota of your account.

To spend no quota on late answers, turn this off:

```ts
const bot = new Bot<Env>({ push: false });
```

The customer then gets no late answer. `push` in a handler still works.

## What can still go wrong

- Your handler can run more than once. Put work such as an order or a payment in a [step](/docs/steps/)
- A new message does not wait for an older one that failed, so answers can arrive out of order after LINE was down
- A customer can get the same answer twice, if the Worker stops just after LINE took the reply and the next try comes more than a minute later
- After about 18 hours, kidoku gives up and logs the reason

## What kidoku keeps

kidoku deletes a message when its answer is out, or when it gives up. It keeps the id of the message for a day, and the memory of the chat for the minutes that you set. All of it is in your own Cloudflare account.
