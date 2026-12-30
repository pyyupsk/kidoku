---
title: Staff and other chats
search: Hand a LINE bot chat over to your staff
description: Tell your staff in a LINE group about a customer, and let a person take over the chat.
---

Your staff can sit in a LINE group with the bot. The bot sends them messages there, and stops in a chat when a person wants to answer.

## Get the id of the group

The bot needs the id of the group to write there.

1. In the "Messaging API" tab of the [LINE Developers Console](https://developers.line.biz/console/), turn on "Allow bot to join group chats".
2. Add this route to your bot, and [deploy](/docs/online/#deploy) it:

   ```ts
   bot.text('chat id', ({ chat }) => chat.id);
   ```

3. Add the bot to the group, and write `chat id` there. The bot answers with the id, which starts with `C`. A group can have only one LINE Official Account.
4. Write the id in `.dev.vars` as `STAFF_GROUP`, and add `STAFF_GROUP: bindings.secret()` to `env` in `cloudflare.config.ts`. Then deploy again.

In the sandbox, any id works, for example `STAFF_GROUP=C-staff`. Select "Staff" there to see the group.

## Send a message to the group

`push` sends a message to another chat:

```ts
bot.text('refund', ({ env, push }) => {
  push(env.STAFF_GROUP, 'A customer asks for a refund.');

  return 'We got it. We answer today.';
});
```

kidoku saves the push together with the answer. So it goes out once, even if your handler fails and runs again. If LINE is down, kidoku tries again later. A push counts toward your message quota.

To know if LINE takes the message before you answer, use `pushNow`. It gives `false` when LINE refuses it, for example because the id is wrong or your quota is empty:

```ts
bot.text('call me', async ({ env, pushNow }) => {
  const isSent = await pushNow(env.STAFF_GROUP, 'Please call a customer.');

  return isSent ? 'We call you soon.' : 'Sorry, nobody is here now.';
});
```

`pushNow` also goes out once. When the handler runs again, kidoku counts the messages to each chat and does not compare their text. So if the choice of the message can change, make it in a [`step`](/docs/steps/). LINE does not say if someone read the message, or if a person blocked you.

## Hand a chat over to a person

The plugin `handoff` stops the bot in one chat, so that your staff can answer there:

```ts
import { Bot } from 'kidoku';
import { handoff } from 'kidoku/handoff';

const person = handoff<Env>({ staff: (env) => env.STAFF_GROUP });

const bot = new Bot<Env>({ plugins: [person] })
  .text('talk to a person', person.start)
  .text(({ event }) => `You said: ${event.message.text}`);
```

The customer gets an answer, and your staff get a card:

```text chat
note: The chat with the customer
customer: talk to a person
bot: One moment, please. A person will answer you here.
note: The group of your staff
handoff: Mali
```

The bot now ignores this customer for 30 minutes. Your staff answer in the [LINE Official Account Manager](https://manager.line.biz/), and select "Start the bot" when they finish. "Keep it off" gives them 30 more minutes. The buttons work only in the group of your staff.

kidoku does not answer the messages from the pause later. If LINE refuses the card, the customer learns that nobody is there, and the bot stays on.

## Use your own words

Set another time with `minutes`, and other words with `texts`:

```ts
import { handoff } from 'kidoku/handoff';

const person = handoff<Env>({
  staff: (env) => env.STAFF_GROUP,
  minutes: 60,
  texts: {
    wait: 'A person from our shop answers you soon.',
    note: 'The bot is off here for one hour.',
    resumeButton: 'I am done',
  },
});
```

| Text           | Where it shows                                        |
| -------------- | ----------------------------------------------------- |
| `wait`         | The answer to the customer                            |
| `unreachable`  | The answer to the customer when LINE refuses the card |
| `label`        | The small line at the top of the card                 |
| `message`      | The line above the message of the customer            |
| `note`         | The line under it, which tells your staff what to do  |
| `resumeButton` | The button that starts the bot, up to 40 characters   |
| `pauseButton`  | The button that keeps it off, up to 40 characters     |
| `resumed`      | The answer to your staff after they start the bot     |
| `paused`       | The answer to your staff after they keep it off       |

## Design the card yourself

Return a box of a Flex Message from `request`. kidoku puts the two buttons under it:

```ts
import { handoff } from 'kidoku/handoff';

const person = handoff<Env>({
  staff: (env) => env.STAFF_GROUP,
  texts: {
    request: ({ name, text }) => ({
      type: 'box',
      layout: 'vertical',
      contents: [
        { type: 'text', text: name, size: 'xl', weight: 'bold' },
        { type: 'text', text: text || 'No text', wrap: true },
      ],
    }),
  },
});
```

`text` is empty when the customer sent a sticker or a photo, and LINE refuses a card with an empty text. If LINE refuses your card, kidoku logs the reason and sends the default one.

`name` is the name that the customer has in LINE. If LINE does not give it, `name` is the end of the chat id, such as `…2345`.
