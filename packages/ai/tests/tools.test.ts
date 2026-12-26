import { isStepCount, tool, ToolLoopAgent } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { Bot } from 'kidoku';
import { beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ai } from '#ai';

import { mockLine, openChat, readAnswers } from './support';

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

const order = vi.fn<(customer: string, item: string) => string>();

type Reply = 'order' | 'fail' | 'stop' | (string & {});

// Each call of the model takes the next reply.
function createBot(replies: Reply[], maxSteps = 20) {
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      const call = model.doGenerateCalls.length;
      const reply = replies[call - 1] ?? 'no reply left';

      if (reply === 'fail') {
        throw new Error('overloaded');
      }

      if (reply === 'stop') {
        return new Promise(() => {});
      }

      return reply === 'order'
        ? {
            content: [
              {
                type: 'tool-call',
                toolCallId: `call-${call}`,
                toolName: 'order',
                input: '{"item":"shirt"}',
              },
            ],
            finishReason: { unified: 'tool-calls', raw: undefined },
            usage,
            warnings: [],
          }
        : {
            content: [{ type: 'text', text: reply }],
            finishReason: { unified: 'stop', raw: undefined },
            usage,
            warnings: [],
          };
    },
  });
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
  const { model, bot } = createBot(['order', 'Your shirt is on its way.']);

  await openChat(bot, ({ say }) => say('one shirt'));

  expect(order.mock.calls).toEqual([['U1', 'shirt']]);
  expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain('made shirt');
  expect(readAnswers(line)).toEqual([['Your shirt is on its way.']]);
});

it('does not repeat the tools when the model fails after them', async () => {
  const line = mockLine();
  const { model, bot } = createBot(['order', 'order', 'fail', 'Two shirts.']);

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
  const { model, bot } = createBot(['order', 'stop', 'One shirt.']);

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
  const { model, bot } = createBot(['order', 'order', 'done']);

  await openChat(bot, async ({ say, alarm }) => {
    await say('one shirt');
    await alarm();
  });

  expect(order).toHaveBeenCalledOnce();
  expect(model.doGenerateCalls).toHaveLength(1);
});

it('tells the model when a tool fails', async () => {
  const line = mockLine();
  order.mockImplementation(() => {
    throw new Error('sold out');
  });
  const { model, bot } = createBot(['order', 'Sorry, it is sold out.']);

  await openChat(bot, ({ say }) => say('one shirt'));

  expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain('sold out');
  expect(readAnswers(line)).toEqual([['Sorry, it is sold out.']]);
});

it('answers when the agent stops after a tool', async () => {
  const line = mockLine();
  const { bot } = createBot(['order'], 1);

  await openChat(bot, ({ say }) => say('one shirt'));

  expect(readAnswers(line)).toEqual([['Sorry, I have no answer. Please ask in another way.']]);
});
