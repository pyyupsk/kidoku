---
title: LINE limits
search: 'LINE Messaging API limits: texts, buttons, Flex'
description: How long a LINE text can be, how many buttons fit, and who tells you when it is too much.
---

LINE refuses the whole answer when one part breaks a limit. The customer then gets nothing, and kidoku logs the reason. The [sandbox](/docs/sandbox/) refuses the same messages, so try a long one there.

## Messages and texts

| Part                                             | Limit                               |
| ------------------------------------------------ | ----------------------------------- |
| Messages in one answer                           | 5                                   |
| A text                                           | 5,000 characters                    |
| `altText` of a card or of a message with buttons | 1,500 characters                    |
| Title and address of a location                  | 100 characters each                 |
| Name of a sender                                 | 20 characters, without "line" in it |

A text cannot be empty or have only spaces.

## Buttons

| Part                               | Limit          |
| ---------------------------------- | -------------- |
| Quick replies, as in `choices`     | 13             |
| Buttons in `buttons`               | 4              |
| Text of `buttons`                  | 160 characters |
| Label of a button                  | 20 characters  |
| Data of a button                   | 300 characters |
| Text that a tap writes in the chat | 300 characters |

A button in a Flex Message can have a longer label, up to 40 characters. The buttons of `handoff` and of `@kidoku/ai` are of this kind.

These limits are for templates that you write yourself:

| Template         | Limit                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------- |
| `buttons`        | 60 characters of text when it has a title or a picture                                 |
| `confirm`        | 240 characters of text, and exactly 2 buttons                                          |
| `carousel`       | 10 columns, 3 buttons in each, 120 characters of text, or 60 with a title or a picture |
| `image_carousel` | 10 pictures, and 12 characters in a label                                              |

A title has up to 40 characters. All columns of a `carousel` need the same number of buttons, and a title and a picture in all of them or in none.

## Flex Messages

| Part                  | Limit |
| --------------------- | ----- |
| Bubbles in a carousel | 12    |
| Size of one bubble    | 30 KB |
| Size of a carousel    | 50 KB |

The size is the size of the JSON. A text in a card cannot be empty.

## Links and pictures

| Part                 | Limit                                 |
| -------------------- | ------------------------------------- |
| Link of a button     | 10,000 characters, without spaces     |
| Link of a picture    | 2,000 characters, and `https://` only |
| Picture              | 10 MB, as JPEG or PNG                 |
| Preview of a picture | 1 MB, as JPEG or PNG                  |

`image()` uses one file for the picture and its preview, so keep the file under 1 MB. For a larger picture, write the message with two files:

```ts
bot.text('poster', {
  type: 'image',
  originalContentUrl: 'https://example.com/poster.jpg',
  previewImageUrl: 'https://example.com/poster-small.jpg',
});
```

In a picture and in `buttons`, LINE refuses a link with letters such as `é` or `ก`. Use `encodeURI()` on it.

## How LINE counts characters

In a label and in the text of `buttons`, LINE counts what a reader sees. A Thai letter with its marks is one character, and so is an emoji.

In a text, in the data of a button and in a link, LINE counts as `length` in JavaScript does. An emoji is 2 or more there, and each Thai mark is 1.

## Who tells you

| What is wrong                                                               | Who tells you                                                   |
| --------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Labels, buttons and texts in your code, in `choices`, `buttons` and `image` | TypeScript, in your editor                                      |
| The same, with a value that only the running code knows                     | kidoku throws an error, and runs the handler again later        |
| Everything else on this page                                                | The sandbox while you develop, and the log of the Worker online |

An error in a handler does not go away when the value stays the same. So cut a long value before you use it as a label:

```ts
const find = action('find/:name');

bot.text('find :name', ({ params }) => {
  const name = params.name.slice(0, 20);

  return choices('Do you mean this?', { [name]: find({ name }) });
});
```

## Time and quota

| Part                                | Limit                                                                                              |
| ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| Free reply                          | About one minute after the message arrives                                                         |
| Push messages                       | The [quota of your plan](https://developers.line.biz/en/docs/messaging-api/pricing/) for the month |
| LINE Official Accounts in one group | 1                                                                                                  |

## Limits of kidoku

| Part                                                        | Limit                 |
| ----------------------------------------------------------- | --------------------- |
| One step, or the work between two steps                     | 2 minutes             |
| Tries for one message                                       | 17, in about 18 hours |
| Wait for one call to LINE                                   | 10 seconds            |
| One value in the memory, or one saved result                | 8 MB                  |
| Time in which a message with the same id counts as the same | 1 day                 |

The numbers of LINE can change. The [reference of LINE](https://developers.line.biz/en/reference/messaging-api/) has the current ones.
