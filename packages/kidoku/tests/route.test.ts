import { expect, it } from 'vitest';

import { Bot } from '#bot';

import { mockLine, openInbox, readSent, textEvent } from './support';

async function ask(bot: Bot<Env>, text: string) {
  const line = mockLine();
  line.mockClear();

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent(text));
    await inbox.alarm();
  });

  return readSent(line).flatMap(({ messages }) =>
    messages.map((sent: { text: string }) => sent.text),
  );
}

function wrap(name: string) {
  return new Bot<Env>().use(async (_, next) => {
    const answer = await next();

    return typeof answer === 'string' ? `${name}(${answer})` : answer;
  });
}

it('answers from a smaller bot in the order of the routes', async () => {
  const orders = new Bot<Env>().text('order', 'orders').text('ping', 'orders');
  const bot = new Bot<Env>()
    .text('ping', 'main')
    .route(orders)
    .text(() => 'other');

  expect(await ask(bot, 'ping')).toEqual(['main']);
  expect(await ask(bot, 'order')).toEqual(['orders']);
  expect(await ask(bot, 'hello')).toEqual(['other']);
});

it('keeps the middleware of a smaller bot on its own routes', async () => {
  const inner = wrap('inner').text('order', 'yes');
  const bot = wrap('outer').route(inner).text('ping', 'pong');

  expect(await ask(bot, 'order')).toEqual(['outer(inner(yes))']);
  expect(await ask(bot, 'ping')).toEqual(['outer(pong)']);
});

it('runs middleware only for the routes after it', async () => {
  const bot = new Bot<Env>()
    .text('before', 'open')
    .use(() => 'closed')
    .text('after', 'open');

  expect(await ask(bot, 'before')).toEqual(['open']);
  expect(await ask(bot, 'after')).toEqual(['closed']);
  expect(await ask(bot, 'no route')).toEqual([]);
});

it('matches a regex and names its groups', async () => {
  const bot = new Bot<Env>()
    .text(/^#(?<id>\d+)$/g, ({ params }) => `order ${params.id}`)
    .text(/refund/i, 'staff will help');

  expect(await ask(bot, '#42')).toEqual(['order 42']);
  expect(await ask(bot, ' #43 ')).toEqual(['order 43']);
  expect(await ask(bot, 'A REFUND please')).toEqual(['staff will help']);
  expect(await ask(bot, '#none')).toEqual([]);
});
