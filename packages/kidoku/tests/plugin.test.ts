import { expect, it } from 'vitest';

import { Bot, type Plugin } from '#bot';

import { mockLine, mockLogs, openInbox, readSent, textEvent } from './support';

async function answer(bot: Bot<Env>, text = 'hi') {
  const line = mockLine();

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent(text));
    await inbox.alarm();
    await inbox.alarm();
  });

  return readSent(line).map(({ to, messages }) => [to ?? 'reply', messages[0].text]);
}

it('runs plugins in order around the middleware and the route', async () => {
  const steps: string[] = [];
  const log = (name: string): Plugin<Env> => ({
    async onEvent(_, next) {
      steps.push(name);
      const result = await next();
      steps.push(`${name} end`);

      return result;
    },
  });
  const bot = new Bot<Env>({ plugins: [log('a'), log('b')] })
    .use((_, next) => {
      steps.push('middleware');

      return next();
    })
    .text(() => {
      steps.push('route');

      return 'ok';
    });

  expect(await answer(bot)).toEqual([['reply', 'ok']]);
  expect(steps).toEqual(['a', 'b', 'middleware', 'route', 'b end', 'a end']);
});

it('lets a plugin answer in place of the routes', async () => {
  const bot = new Bot<Env>({ plugins: [{ onEvent: () => 'closed' }] }).text(() => 'open');

  expect(await answer(bot)).toEqual([['reply', 'closed']]);
});

it('runs a plugin when no route matches, with the tools of a handler', async () => {
  const bot = new Bot<Env>({
    plugins: [
      {
        async onEvent({ env, event, chat, push }, next) {
          push(env.STAFF_GROUP, `${chat.id} ${event.type}`);

          return (await next()) ?? 'no route';
        },
      },
    ],
  }).text('ping', 'pong');

  expect(await answer(bot)).toEqual([
    ['reply', 'no route'],
    ['C-staff', 'U1 message'],
  ]);
});

it('tries again when a plugin fails', async () => {
  mockLogs();
  let runs = 0;
  const flaky: Plugin<Env> = {
    onEvent(_, next) {
      if (++runs === 1) {
        throw new Error('no database');
      }

      return next();
    },
  };

  expect(await answer(new Bot<Env>({ plugins: [flaky] }).text(() => 'ok'))).toEqual([
    ['reply', 'ok'],
  ]);
  expect(runs).toBe(2);
});
