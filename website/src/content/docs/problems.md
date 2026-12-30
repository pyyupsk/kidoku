---
title: Fix a problem
search: Fix a LINE bot that does not answer
description: Find out why your LINE bot does not answer, answers twice or answers late.
---

Start with the log. kidoku writes there what failed and why, and each line of it starts with `kidoku:`.

## Read the log

While you develop, the log is in the terminal of `bun run dev`. In the sandbox, "What happened" also shows each call to LINE with its error.

Online, the log is in the [Cloudflare dashboard](https://dash.cloudflare.com/):

1. Open "Workers & Pages", and select your Worker.
2. Select "Logs", and then "Live".
3. Send a message to the bot.

This view shows only what happens while it is open. To keep the log, turn on [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/).

## "Verify" shows an error

"Verify" in the LINE Developers Console sends a test to your webhook. The status tells you the reason:

| Status | Reason                                                                                                                                                |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401    | The channel secret is from another channel                                                                                                            |
| 404    | The URL does not end with the path of your webhook, which is `/webhook`. In the first two minutes after the first deploy, the URL can also be too new |
| 500    | The channel secret is empty or still `sandbox`, or the bot has no `Inbox`                                                                             |

After you change a secret in `.dev.vars`, deploy again.

## The bot does not answer

Look at the log while you send a message.

If the log shows no request to `/webhook`, LINE does not send the message to your bot. In the "Messaging API" tab of the console, make sure that the webhook URL is right and that "Use webhook" is on.

If the log shows the request but no error, no route takes the message, and the bot stays silent. Add a last route to see what arrives:

```ts
bot.text(({ event }) => `No route takes "${event.message.text}".`);
```

If this works, look for these reasons:

- The pattern does not match the whole text. `'order'` does not match `order tea`
- A route before it returns `null`
- `handoff` stopped the bot in this chat, or a plugin does not call `next()`
- The person sent a sticker or a photo, which needs [`.on()`](/docs/routes/#answer-a-sticker-or-a-photo)

If the log shows an error, find it in [the table below](#what-the-log-says).

## The bot does not answer in a group

Turn on "Allow bot to join group chats" in the "Messaging API" tab, and add the bot to the group again. A group can have only one LINE Official Account.

## The customer gets two answers

If the second answer is not from your code, it is from LINE. Turn off "Auto-reply messages" and "Greeting messages" in the "Messaging API" tab.

If the same answer comes twice, the Worker stopped just after LINE took the first one. This is rare, and [How it works](/docs/reliability/#what-can-still-go-wrong) explains it.

If an order or an email goes out twice, put that work in a [step](/docs/steps/).

## The answer is late

After an error, kidoku waits 1 second, then 2, then 4, and so on. So an answer that failed many times can come hours later. The log has a line for each try, with the reason.

If the handler itself is slow, use a shorter limit for your own `fetch` calls. An answer after more than about one minute goes out as a [push message](/docs/reply-token/), which counts toward your quota.

## Your staff get no message

- The id is wrong. The id of a group starts with `C`. [Get the id of the group](/docs/staff/#get-the-id-of-the-group) shows how to find it
- The bot is not in the group
- The quota of the month is empty. Replies still work then, but a push does not

## The change is not online

After a deploy, an active chat can run the old code for up to 5 minutes. [Deploy a change](/docs/deploy/#use-the-new-code-at-once) shows how to use the new code at once.

## What the log says

A line such as `try 1 to answer … failed` has the reason at its end. If the reason is not in this table, it is an error from your own handler.

| Text in the log                                   | What to do                                                                                         |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `LINE_CHANNEL_SECRET is empty or still "sandbox"` | Copy the channel secret from the LINE Developers Console, and deploy                               |
| `the Worker has no Inbox`                         | [Export `Inbox`](/docs/existing/#add-the-webhook), and add it to `cloudflare.config.ts`            |
| `LINE answered 400`                               | LINE refuses the message. The text after it names the wrong part. See [LINE limits](/docs/limits/) |
| `LINE answered 401`                               | The channel access token is wrong or no longer works. Copy a new one, and deploy                   |
| `LINE answered 429`                               | The quota of the month is empty, or the bot sends too many messages at once                        |
| `LINE answered 500`                               | LINE has a problem. kidoku tries again                                                             |
| `LINE refused a push`                             | The id of the chat is wrong, or the quota is empty                                                 |
| `LINE refuses your own card`                      | Your card in `request` is wrong. Your staff got the default one                                    |
| `the handler made no progress for 2 minutes`      | Give each `fetch` a limit, and split long work in [steps](/docs/steps/)                            |
| `two steps of one handler have the name`          | Give each step its own name                                                                        |
| `cannot save the result of step`                  | Return plain data from the step, and not a `Response`                                              |
| `LINE refuses this link`                          | Use `encodeURI()` on the link                                                                      |
| `characters at most in`                           | Cut the value before you use it as a label or as the text of `buttons`                             |
| `returned no chat id`                             | `STAFF_GROUP` is empty. Write it in `.dev.vars`, and deploy                                        |
| `No tries left`                                   | kidoku gave up after about 18 hours. The lines before it have the reason                           |

These come from `@kidoku/ai`:

| Text in the log                            | What to do                                                  |
| ------------------------------------------ | ----------------------------------------------------------- |
| `the answer was too long and is not sent`  | Raise `maxOutputTokens`                                     |
| `add the assistant to`                     | Put the assistant in `plugins` of the bot                   |
| `but ai() has no`                          | Set `handoff` in `ai()`, because the agent has `callPerson` |
| `is too long to show, so nobody was asked` | Make the input of the tool shorter                          |

## Ask for help

If the log does not explain the problem, [open an issue](https://github.com/pyyupsk/kidoku/issues). Add the lines from the log and the route. Remove tokens, ids and messages of your customers first.
