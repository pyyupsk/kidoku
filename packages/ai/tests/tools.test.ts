import { isStepCount, tool, ToolLoopAgent } from 'ai';
import { Bot } from 'kidoku';
import { beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ai } from '#ai';

import { createModel } from './model';
import { mockLine, openChat, readAnswers } from './support';

const order = vi.fn<(customer: string, item: string) => string>();

const shirt = { tools: { order: { item: 'shirt' } } };

function createBot(replies: Parameters<typeof createModel>[0], maxSteps = 20) {
  const model = createModel(replies);
  const assistant = ai<Env>({
    agent: (_, { chat }) =>
      new ToolLoopAgent({
        model,
        maxRetries: 0,
        stopWhen: isStepCount(maxSteps),
        tools: {
          order: tool({
            inputSchema: z.object({ item: z.string() }),
            execute: ({ item }) => order(chat.id, item),
          }),
        },
      }),
  });

  return { model, bot: new Bot<Env>().text(assistant.answer) };
}

beforeEach(() => {
  order.mockReset().mockImplementation((_, item) => `made ${item}`);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

it('uses a tool for this customer, and answers with its result', async () => {
  const line = mockLine();
  const { model, bot } = createBot([shirt, 'Your shirt is on its way.']);

  await openChat(bot, ({ say }) => say('one shirt'));

  expect(order.mock.calls).toEqual([['U1', 'shirt']]);
  expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain('made shirt');
  expect(readAnswers(line)).toEqual([['Your shirt is on its way.']]);
});

it('does not repeat the tools when the model fails after them', async () => {
  const line = mockLine();
  const { model, bot } = createBot([shirt, shirt, 'fail', 'Two shirts.']);

  await openChat(bot, async ({ say, alarm }) => {
    await say('two shirts');
    await alarm();
  });

  expect(order).toHaveBeenCalledTimes(2);
  expect(model.doGenerateCalls[3]?.prompt).toEqual(model.doGenerateCalls[2]?.prompt);
  expect(readAnswers(line)).toEqual([['Two shirts.']]);
});

it('does not repeat the tools when the Worker stops after them', async () => {
  const line = mockLine();
  const { model, bot } = createBot([shirt, 'stop', 'One shirt.']);

  await openChat(bot, async ({ say, alarm }) => {
    void say('one shirt');
    await vi.waitFor(() => expect(model.doGenerateCalls).toHaveLength(2));
    await alarm();
  });

  expect(order).toHaveBeenCalledOnce();
  expect(readAnswers(line)).toEqual([['One shirt.']]);
});

it('stops when kidoku cannot save the result of a tool', async () => {
  mockLine();
  order.mockImplementation(() => 'x'.repeat(9_000_000));
  const { model, bot } = createBot([shirt, shirt, 'done']);

  await openChat(bot, async ({ say, alarm }) => {
    await say('one shirt');
    await alarm();
  });

  expect(order).toHaveBeenCalledOnce();
  expect(model.doGenerateCalls).toHaveLength(1);
});

it('does not send an answer that the token limit cut, and says how to fix it', async () => {
  const line = mockLine();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { model, bot } = createBot([shirt, { cut: '<|start|>assistant<|channel|>' }, 'Hello.']);

  await openChat(bot, async ({ say }) => {
    await say('one shirt');
    await say('hi');
  });

  expect(readAnswers(line)).toEqual([
    ['Sorry, I have no answer. Please ask in another way.'],
    ['Hello.'],
  ]);
  expect(JSON.stringify(model.doGenerateCalls[2]?.prompt)).not.toContain('<|');
  expect(log).toHaveBeenCalledWith(expect.stringContaining('maxOutputTokens'));
});

it('tells the model when a tool fails', async () => {
  const line = mockLine();
  order.mockImplementation(() => {
    throw new Error('sold out');
  });
  const { model, bot } = createBot([shirt, 'Sorry, it is sold out.']);

  await openChat(bot, ({ say }) => say('one shirt'));

  expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain('sold out');
  expect(readAnswers(line)).toEqual([['Sorry, it is sold out.']]);
});

it('answers when the agent stops after a tool', async () => {
  const line = mockLine();
  const { bot } = createBot([shirt], 1);

  await openChat(bot, ({ say }) => say('one shirt'));

  expect(readAnswers(line)).toEqual([['Sorry, I have no answer. Please ask in another way.']]);
});
