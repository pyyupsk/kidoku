import { tool, ToolLoopAgent } from 'ai';
import { Bot } from 'kidoku';
import { beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ai } from '#ai';

import { createModel } from './model';
import { LOADING, mockLine, openChat, readAnswers } from './support';

const DAY = 24 * 60 * 60_000;
const group = { type: 'group', groupId: 'C-staff', userId: 'U-staff' };
const ask = { tools: { refund: { amount: 500 } } };

const refund = vi.fn<(customer: string, amount: number, event: string) => string>();
const find = vi.fn<() => string>();

type Options = Partial<Parameters<typeof ai<Env>>[0]>;

function createBot(replies: Parameters<typeof createModel>[0], options: Options = {}) {
  const model = createModel(replies);
  const assistant = ai<Env>({
    agent: (_, { chat, event }) =>
      new ToolLoopAgent({
        model,
        maxRetries: 0,
        tools: {
          refund: tool({
            inputSchema: z.object({ amount: z.number() }),
            execute: ({ amount }) => refund(chat.id, amount, event.message.text),
          }),
          find: tool({ inputSchema: z.object({}), execute: () => find() }),
        },
        toolApproval: { refund: 'user-approval' },
      }),
    ...options,
  });

  return { model, bot: new Bot<Env>({ plugins: [assistant] }).text(assistant.answer) };
}

function readSent(line: ReturnType<typeof mockLine>) {
  return line.mock.calls
    .filter(([url]) => url !== LOADING)
    .map(([, init]) => JSON.parse(init?.body as string));
}

function readButtons(line: ReturnType<typeof mockLine>) {
  const card = readSent(line)
    .flatMap(({ messages }) => messages)
    .findLast(({ type }) => type === 'template');

  return card.template.actions.map(({ data }: { data: string }) => data) as [string, string];
}

beforeEach(() => {
  refund.mockReset().mockReturnValue('refunded');
  find.mockReset().mockReturnValue('order 7');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

it('asks the customer, then does the work once', async () => {
  const line = mockLine();
  const { model, bot } = createBot([ask, 'You get 500 baht.', 'Bye.']);

  await openChat(bot, async ({ say, tap }) => {
    await say('refund please');
    expect(refund).not.toHaveBeenCalled();

    const [allow, deny] = readButtons(line);
    await tap(allow);
    await tap(allow);
    await tap(deny);
    await say('thanks');
  });

  expect(refund.mock.calls).toEqual([['U1', 500, 'refund please']]);
  expect(readAnswers(line)).toEqual([
    ['refund\n{\n  "amount": 500\n}', undefined],
    ['You get 500 baht.'],
    ['This request has ended.'],
    ['This request has ended.'],
    ['Bye.'],
  ]);
  expect(JSON.stringify(model.doGenerateCalls[2]?.prompt)).toContain('You get 500 baht.');
});

it('does not do the work when the customer says no, and tells the model', async () => {
  const line = mockLine();
  const { model, bot } = createBot([ask, 'Fine, no refund.']);

  await openChat(bot, async ({ say, tap }) => {
    await say('refund please');
    await tap(readButtons(line)[1]);
  });

  expect(refund).not.toHaveBeenCalled();
  expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain('execution-denied');
  expect(readAnswers(line).at(-1)).toEqual(['Fine, no refund.']);
});

it('asks the staff, and only they can decide', async () => {
  const line = mockLine();
  const { bot } = createBot([ask, 'You get 500 baht.'], { staff: () => 'C-staff' });

  await openChat(bot, async ({ say, alarm }) => {
    await say('refund please');
    await alarm();
  });
  const [wait, card] = readSent(line);
  expect(wait.messages).toEqual([
    { type: 'text', text: 'I asked a person. Please wait for the answer.' },
  ]);
  expect(card.to).toBe('C-staff');
  expect(card.messages[0].text).toBe('refund\n{\n  "amount": 500\n}\n\n…U1: refund please');

  const [allow] = readButtons(line);
  await openChat(bot, ({ tap }) => tap(allow));
  expect(refund).not.toHaveBeenCalled();
  expect(readSent(line)).toHaveLength(2);

  await openChat(
    bot,
    async ({ tap, alarm }) => {
      await tap(allow, group);
      await alarm();
      await tap(allow, group);
    },
    'C-staff',
  );

  expect(refund.mock.calls).toEqual([['U1', 500, 'refund please']]);
  expect(
    readSent(line)
      .slice(2)
      .map(({ to, messages }) => [to, messages[0].text]),
  ).toEqual([
    [undefined, 'Allowed. The customer gets the answer.'],
    ['U1', 'You get 500 baht.'],
    [undefined, 'This request has ended.'],
  ]);
});

it('does not repeat the allowed work when the model fails after it', async () => {
  const line = mockLine();
  const { model, bot } = createBot([ask, 'fail', 'You get 500 baht.'], { staff: () => 'C-staff' });

  await openChat(bot, async ({ say, alarm }) => {
    await say('refund please');
    await alarm();
  });
  await openChat(
    bot,
    async ({ tap, alarm }) => {
      await tap(readButtons(line)[0], group);
      await alarm();
      await alarm();
    },
    'C-staff',
  );

  expect(refund).toHaveBeenCalledOnce();
  expect(JSON.stringify(model.doGenerateCalls[2]?.prompt)).toContain('refunded');
  expect(readSent(line).at(-1)).toMatchObject({
    to: 'U1',
    messages: [{ text: 'You get 500 baht.' }],
  });
});

it('lets only the member who asked decide in a group', async () => {
  const line = mockLine();
  const { bot } = createBot([ask, 'You get 500 baht.']);
  const asker = { type: 'group', groupId: 'C1', userId: 'U-a' };

  await openChat(
    bot,
    async ({ say, tap }) => {
      await say('refund please', asker);
      const [allow] = readButtons(line);
      await tap(allow, { ...asker, userId: 'U-b' });
      await tap(allow, { type: 'group', groupId: 'C1' });
      expect(refund).not.toHaveBeenCalled();

      await tap(allow, asker);
    },
    'C1',
  );

  expect(refund).toHaveBeenCalledOnce();
  expect(readAnswers(line)).toHaveLength(2);
});

it('runs the other tools of the same step at once, and asks again for new work', async () => {
  const line = mockLine();
  const both = { tools: { find: {}, refund: { amount: 1 } } };
  const { bot } = createBot([both, ask, 'Done.']);

  await openChat(bot, async ({ say, tap }) => {
    await say('refund please');
    expect(find).toHaveBeenCalledOnce();
    await tap(readButtons(line)[0]);
    await tap(readButtons(line)[0]);
  });

  expect(find).toHaveBeenCalledOnce();
  expect(refund.mock.calls.map(([, amount]) => amount)).toEqual([1, 500]);
  expect(readAnswers(line).at(-1)).toEqual(['Done.']);
});

it('ends a request after a day', async () => {
  const line = mockLine();
  const { bot } = createBot([ask]);

  await openChat(bot, async ({ say, tap }) => {
    await say('refund please');
    vi.setSystemTime(Date.now() + DAY);
    await tap(readButtons(line)[0]);
  });

  expect(refund).not.toHaveBeenCalled();
  expect(readAnswers(line).at(-1)).toEqual(['This request has ended.']);
});

it('says how to fix a bot that has no plugin, or no staff chat', async () => {
  const logs = vi.spyOn(console, 'error').mockImplementation(() => {});
  const line = mockLine();
  const { model } = createBot([ask, ask]);
  const agent = () =>
    new ToolLoopAgent({
      model,
      tools: { refund: tool({ inputSchema: z.object({ amount: z.number() }), execute: () => 1 }) },
      toolApproval: { refund: 'user-approval' },
    });

  await openChat(new Bot<Env>().text(ai<Env>({ agent }).answer), ({ say }) => say('a'));
  const assistant = ai<Env>({ agent, staff: () => '' });
  const bot = new Bot<Env>({ plugins: [assistant] }).text(assistant.answer);
  await openChat(bot, ({ say }) => say('b'), 'U2');

  expect(readSent(line)).toEqual([]);
  expect(logs.mock.calls.map(([, error]) => String(error))).toEqual([
    expect.stringContaining('`plugins`'),
    expect.stringContaining('`staff`'),
  ]);
});
