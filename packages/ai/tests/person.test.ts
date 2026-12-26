import { tool, ToolLoopAgent } from 'ai';
import { Bot } from 'kidoku';
import { handoff } from 'kidoku/handoff';
import { beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ai, callPerson } from '#ai';

import { createModel } from './model';
import { mockLine, openChat, readButtons, readSent } from './support';

const group = { type: 'group', groupId: 'C-staff', userId: 'U-staff' };
const call = { tools: { callPerson: {} } };
const wait = 'One moment, please. A person will answer you here.';

const find = vi.fn<() => string>();

function createBot(replies: Parameters<typeof createModel>[0], staff = 'C-staff') {
  const model = createModel(replies);
  const person = handoff<Env>({ staff: () => staff });
  const assistant = ai<Env>({
    agent: () =>
      new ToolLoopAgent({
        model,
        maxRetries: 0,
        tools: {
          callPerson,
          find: tool({ inputSchema: z.object({}), execute: () => find() }),
          refund: tool({ inputSchema: z.object({}), execute: () => 'refunded' }),
        },
        toolApproval: { refund: 'user-approval' },
      }),
    staff: () => 'C-staff',
    handoff: person,
  });
  const bot = new Bot<Env>({ plugins: [person, assistant] }).text(assistant.answer);

  return { model, bot };
}

function readTexts(line: ReturnType<typeof mockLine>) {
  return readSent(line).map(({ to, messages: [message] }) => [
    to,
    message.text ?? message.template.text,
  ]);
}

beforeEach(() => {
  find.mockReset().mockReturnValue('order 7');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

it('hands the chat over, stays silent, and remembers it later', async () => {
  const line = mockLine();
  const { model, bot } = createBot([call, 'Hello again.']);

  await openChat(bot, async ({ say, alarm }) => {
    await say('I want a person');
    await alarm();
    await say('hello?');
    expect(model.doGenerateCalls).toHaveLength(1);

    vi.setSystemTime(Date.now() + 30 * 60_000);
    await say('thanks');
  });

  expect(readTexts(line)).toEqual([
    [undefined, wait],
    ['C-staff', '…U1 wants to talk to a person.\nI want a person'],
    [undefined, 'Hello again.'],
  ]);
  expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain(wait);
});

it.each([
  ['a finished tool', { find: {}, callPerson: {} }],
  ['a tool that needs approval', { find: {}, callPerson: {}, refund: {} }],
])('hands over at once when the same step has %s', async (_, tools) => {
  const line = mockLine();
  const { model, bot } = createBot([{ tools }]);

  await openChat(bot, async ({ say, alarm }) => {
    await say('help');
    await alarm();
  });

  expect(find).toHaveBeenCalledOnce();
  expect(model.doGenerateCalls).toHaveLength(1);
  expect(readTexts(line)).toEqual([
    [undefined, wait],
    ['C-staff', '…U1 wants to talk to a person.\nhelp'],
  ]);
});

it('does not ask the model again when the handoff fails', async () => {
  const line = mockLine();
  const { model, bot } = createBot([call], '');

  await openChat(bot, async ({ say, alarm }) => {
    await say('help');
    await alarm();
  });

  expect(model.doGenerateCalls).toHaveLength(1);
  expect(readSent(line)).toEqual([]);
});

it('hands over the chat of the customer after the staff decide', async () => {
  const line = mockLine();
  const { model, bot } = createBot([
    { tools: { refund: {} } },
    { tools: { callPerson: {}, refund: {} } },
  ]);

  await openChat(bot, async ({ say, alarm }) => {
    await say('refund please');
    await alarm();
  });
  await openChat(
    bot,
    async ({ tap, alarm }) => {
      await tap(readButtons(line)[1], group);
      await alarm();
    },
    'C-staff',
  );
  await openChat(bot, ({ say }) => say('hello?'));

  expect(model.doGenerateCalls).toHaveLength(2);
  const texts = readTexts(line).slice(2);
  expect(texts).toHaveLength(3);
  expect(texts).toEqual(
    expect.arrayContaining([
      [undefined, 'Not allowed. The customer gets the answer.'],
      ['C-staff', '…U1 wants to talk to a person.\nrefund please'],
      ['U1', wait],
    ]),
  );
});

it('says how to fix an assistant without a handoff, before it asks the model', async () => {
  const logs = vi.spyOn(console, 'error').mockImplementation(() => {});
  mockLine();
  const model = createModel(['Hello.']);
  const { answer } = ai<Env>({ agent: () => new ToolLoopAgent({ model, tools: { callPerson } }) });

  await openChat(new Bot<Env>().text(answer), ({ say }) => say('hi'));

  expect(model.doGenerateCalls).toEqual([]);
  expect(String(logs.mock.calls[0]?.[1])).toContain('`handoff`');
});
