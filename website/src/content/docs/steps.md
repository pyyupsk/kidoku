---
title: Do work once
search: Do not repeat an order or payment in a LINE bot
description: Save the result of an order or a payment, so that your LINE bot does not repeat it after an error.
---

If a handler fails, kidoku runs it again from the start. Put work that must not happen twice in a `step`:

```ts
bot.text('order :item', async ({ env, event, params, step }) => {
  const id = await step('order', () =>
    createOrder(env, params.item, event.webhookEventId),
  );
  await step('email', () => sendReceipt(env, id));

  return `Your order is ${id}.`;
});
```

kidoku saves the result of each step at once. Here, if `sendReceipt` fails, the next run gets the saved `id` and does not create a second order. The customer gets one answer:

```text chat
customer: order tea
note: The order is saved. The email fails.
note: The handler runs again, and the email goes out.
bot: Your order is 42.
```

## Name each step

Each step of a handler needs its own name. In a loop, put the item in the name:

```ts
bot.text('save', async ({ step }) => {
  for (const item of ['tea', 'coffee']) {
    await step(`save ${item}`, () => saveItem(item));
  }

  return 'Saved.';
});
```

## Return plain data

A result can be anything that [`structuredClone`](https://developer.mozilla.org/en-US/docs/Web/API/Window/structuredClone) copies, up to 8 MB. Return the data of a response, and not the `Response`:

```ts
bot.text('stock', async ({ step }) => {
  const stock = await step('stock', async () => {
    const response = await fetch('https://example.com/stock', {
      signal: AbortSignal.timeout(10_000),
    });

    const data: { count: number } = await response.json();

    return data;
  });

  return `We have ${stock.count} left.`;
});
```

If kidoku cannot save a result, it logs the reason and does not run the handler again, because the work is already done. The customer then gets no answer.

## Keep it short

Each step has 2 minutes, and so has the work between two steps. After that, kidoku runs the handler again, but it cannot stop the old code. Give your own `fetch` calls a shorter limit, as in the sample above.

## Send an id with a payment

A step can still run twice in two cases. It takes more than 2 minutes, or the Worker stops after the work is done and before the result is saved.

So for orders and payments, also send an id such as `event.webhookEventId` to the other service. It stays the same in each run, and the service can refuse the second request.

## What does not belong in a step

Do not call `push`, `pushNow` or `chat.set` in a step. The next run skips the step and everything in it. Call them after the step.
