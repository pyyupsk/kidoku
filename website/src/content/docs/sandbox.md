---
title: Chat and problems
search: Test a LINE bot without a LINE account
description: Try your LINE bot in the browser, and see what it does when LINE fails.
---

The sandbox acts as LINE on your computer. Your bot runs as it is, with a real signature and a real Durable Object, but its calls to LINE stay on your computer. A call to another service, such as an AI model, is real.

A project from `bun create kidoku` has the sandbox already. For another app, [add it to your Vite configuration](/docs/existing/#add-the-sandbox). It works only in development and adds nothing to the code that you deploy.

## Write as a customer or as your staff

Run `bun run dev`, and open the URL after "Sandbox". Select a person in the sidebar to write as that person:

- "Customer" is the person who talks to your bot. Each start of the sandbox makes a new one
- "Staff" is a group with the bot and your staff. Each chat that your bot pushes to shows here

Select "Add as friend" to try the answer of `.follow()`. If you select it again, LINE says that the person unblocked your bot.

Text, images, stickers, buttons, carousels, quick replies and Flex Messages show as in LINE. A tap on a button sends its message or its data to your bot, and a link opens in a new tab. If an image does not load, the chat says so and shows its address. The picture of a sticker comes from the server of LINE.

## Send an image, a sticker or a location

Select "+" next to the text field. A quick reply that asks for a photo or a location opens the same form.

- Your bot can read the file of an image as with LINE. The sandbox gives the file as you picked it, but LINE can make it smaller
- For a location, the browser asks you first and fills in where you are. You can also write a place yourself. It goes to your bot only

## See what your bot sent

"What happened" shows each message that your bot got, with the newest first, and the calls that your bot made to LINE for it. Select a call to read the data that it sent and the answer of LINE.

A failed call shows its reason in red and marks the wrong line of the data. "Failed" shows only the messages that have such a call and still have no answer.

The sandbox refuses what LINE refuses, for example a text that is too long, a link that is not encoded or a wrong Flex Message. So you find these mistakes before your customers do.

A push does not say which message it is for, so the list puts it with the last message before it. On a phone, "What happened" shows in place of the chat.

## Simulate a problem

Select a problem in the sidebar, and write to your bot:

| Problem        | What the sandbox does                                             | What you see with kidoku                                      |
| -------------- | ----------------------------------------------------------------- | ------------------------------------------------------------- |
| LINE is down   | Each call fails with 500                                          | No answer yet. After "No problem", it comes with the next try |
| LINE is slow   | LINE takes the message at once, but says so only after 12 seconds | One answer, and not two                                       |
| No push left   | Each push fails with 429, as when the quota of the month is empty | Replies still work. kidoku tries a push again later           |
| Webhooks twice | Your bot gets each webhook two times                              | One answer                                                    |

The problem stays until you select "No problem" or start the sandbox again. [How it works](/docs/reliability/) explains why the answers still arrive.

To design a card in the sandbox, see [Cards](/docs/cards/).

## What only LINE can show

- A video, an audio, an imagemap or a coupon shows as its alternative text or its type
- A button that opens a date picker does not work, and you cannot send a video, an audio or a file
- Only LINE knows if your bot can send a sticker, if a coupon exists, if a link to a picture works, and which names it forbids for a sender
- The colors and sizes are close to LINE on a phone, but not equal

Before you give the bot to customers, [put it online](/docs/online/) and try it on a real phone.
