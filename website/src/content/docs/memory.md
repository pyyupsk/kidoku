---
title: Memory
search: 'LINE bot memory: save data about a chat'
description: Let your LINE bot remember something about a chat, such as a question that waits for its answer.
---

`chat` remembers values for one chat. This bot asks for a size, and knows that the next message is the answer:

```ts
const bot = new Bot<Env>()
  .text('order', async ({ chat }) => {
    await chat.set('asked', 'size', { minutes: 10 });

    return 'Which size?';
  })
  .text(async ({ chat, event }) => {
    if ((await chat.get<string>('asked')) !== 'size') {
      return null;
    }

    await chat.delete('asked');

    return `One shirt, size ${event.message.text}.`;
  });
```

```text chat
customer: order
bot: Which size?
customer: M
bot: One shirt, size M.
```

## Take any text as the answer

In the bot above, a route before the last one still answers first. To take every text as the answer, also one such as `ping`, ask the memory in `.use()` before the routes:

```ts
const bot = new Bot<Env>()
  .use(async ({ chat, event }, next) => {
    const isText =
      event.type === 'message' && event.message.type === 'text';

    if (!isText || !(await chat.get('asked'))) {
      return next();
    }

    await chat.delete('asked');

    return 'We got your note.';
  })
  .text('note', async ({ chat }) => {
    await chat.set('asked', true, { minutes: 10 });

    return 'What is your note?';
  })
  .text('ping', 'pong')
  .text(() => 'Write "note" to leave a note.');
```

```text chat
customer: note
bot: What is your note?
customer: ping
bot: We got your note.
```

`.use()` runs only when a route after it matches, so end with a route that takes every text.

## Save, read and forget

| Call                                 | What it does                                           |
| ------------------------------------ | ------------------------------------------------------ |
| `chat.set(name, value, { minutes })` | Remembers the value for that time, and then deletes it |
| `chat.get<Type>(name)`               | Gives the value, or `undefined` when there is none     |
| `chat.delete(name)`                  | Forgets the value                                      |
| `chat.id`                            | The id of the chat, which is a user, a group or a room |

A value can be an object, a list, a date or anything else that [`structuredClone`](https://developer.mozilla.org/en-US/docs/Web/API/Window/structuredClone) copies, up to 8 MB. TypeScript trusts the type that you give to `get`, so use the same type in `set`.

Every value has an end, so the memory is not a database. Keep orders and customers in your own storage.

## If the handler fails

kidoku saves the changes together with the answer. If the handler throws an error, nothing changes, and the next run starts from the same values. So a customer cannot end up between two questions.

## In a group

A group has one memory for all its members. To remember something about one person there, put the id of the person in the name:

```ts
bot.text('join', async ({ chat, event }) => {
  await chat.set(`joined:${event.source?.userId}`, true, { minutes: 60 });

  return 'You are in.';
});
```

## The memory of another chat

`openChat(id)` opens the memory of another chat, with the same `get`, `set` and `delete`. It saves each change at once, so a change stays even if your handler fails later:

```ts
bot.text('open :id', async ({ openChat, params }) => {
  await openChat(params.id).delete('paused');

  return 'Done.';
});
```

Let only your staff use such a route. [Split a bot in parts](/docs/routes/#split-a-bot-in-parts) shows how to check who writes.
