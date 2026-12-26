import { ToolLoopAgent } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { Bot } from 'kidoku';
import { expect, it, vi } from 'vitest';

import { ai } from '#ai';

import { mockLine, openChat } from './support';

const LOADING = 'https://api.line.me/v2/bot/chat/loading/start';
const MINUTE = 60_000;

function createModel(reply: (call: number) => string) {
  let calls = 0;

  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text: reply(++calls) }],
      finishReason: { unified: 'stop', raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    }),
  });
}

type Options = Partial<Parameters<typeof ai<Env>>[0]>;

function createBot(model: MockLanguageModelV4, options: Options = {}) {
  const agent = () => new ToolLoopAgent({ model, instructions: 'You sell shirts.', maxRetries: 0 });

  return new Bot<Env>().text(ai<Env>({ agent, ...options }).answer);
}

function readAnswers(line: ReturnType<typeof mockLine>) {
  return line.mock.calls
    .filter(([url]) => url !== LOADING)
    .map(([, init]) =>
      JSON.parse(init?.body as string).messages.map(({ text }: { text: string }) => text),
    );
}

function readPrompts(model: MockLanguageModelV4) {
  return model.doGenerateCalls.map(({ prompt }) =>
    prompt
      .filter(({ role }) => role !== 'system')
      .map(
        ({ role, content }) => `${role}: ${/"text":"(.*?)"/.exec(JSON.stringify(content))?.[1]}`,
      ),
  );
}

it('answers with the agent, and shows that it is typing before the answer', async () => {
  const line = mockLine();
  const model = createModel(() => ' We have M and L. \n');

  await openChat(createBot(model), ({ say }) => say('Which sizes?'));

  expect(readAnswers(line)).toEqual([['We have M and L.']]);
  expect(model.doGenerateCalls[0]?.prompt[0]).toMatchObject({
    role: 'system',
    content: 'You sell shirts.',
  });
  const [url, init] = line.mock.calls[0] ?? [];
  expect(url).toBe(LOADING);
  expect(JSON.parse(init?.body as string)).toEqual({ chatId: 'U1', loadingSeconds: 60 });
});

it('answers in a group, where LINE cannot show the animation', async () => {
  const line = mockLine();
  const source = { type: 'group', groupId: 'C1', userId: 'U1' };

  await openChat(createBot(createModel(() => 'hi')), ({ say }) => say('hello', source));

  expect(line).toHaveBeenCalledOnce();
  expect(readAnswers(line)).toEqual([['hi']]);
});

it('answers when LINE cannot show the animation', async () => {
  const line = mockLine(async (url) => {
    if (url === LOADING) {
      throw new Error('down');
    }

    return Response.json({});
  });

  await openChat(createBot(createModel(() => 'hi')), ({ say }) => say('hello'));

  expect(readAnswers(line)).toEqual([['hi']]);
});

it('remembers the last messages, and starts with the customer', async () => {
  mockLine();
  const model = createModel((call) => `answer ${call}`);
  const bot = createBot(model, { memory: { messages: 3, minutes: 10 } });

  await openChat(bot, async ({ say }) => {
    await say('a');
    await say('b');
    await say('c');
    vi.setSystemTime(Date.now() + 10 * MINUTE);
    await say('d');
  });

  expect(readPrompts(model)).toEqual([
    ['user: a'],
    ['user: a', 'assistant: answer 1', 'user: b'],
    ['user: b', 'assistant: answer 2', 'user: c'],
    ['user: d'],
  ]);
});

it('remembers nothing when the memory is zero', async () => {
  mockLine();
  const model = createModel(() => 'ok');
  const bot = createBot(model, { memory: { messages: 0, minutes: 10 } });

  await openChat(bot, async ({ say }) => {
    await say('a');
    await say('b');
  });

  expect(readPrompts(model)).toEqual([['user: a'], ['user: b']]);
});

it('stops asking the model after the limit, until the time ends', async () => {
  const line = mockLine();
  const model = createModel(() => 'ok');
  const bot = createBot(model, {
    limit: { messages: 2, minutes: 10 },
    texts: { limit: 'Come back later.' },
  });

  await openChat(bot, async ({ say }) => {
    await say('a');
    const start = Date.now();
    vi.setSystemTime(start + 9 * MINUTE);
    await say('b');
    await say('c');
    vi.setSystemTime(start + 10 * MINUTE);
    await say('d');
  });

  expect(readAnswers(line)).toEqual([['ok'], ['ok'], ['Come back later.'], ['ok']]);
  expect(model.doGenerateCalls).toHaveLength(3);
});

it('answers and does not remember when the model returns no text', async () => {
  const line = mockLine();
  const model = createModel((call) => (call === 1 ? ' ' : 'ok'));

  await openChat(createBot(model), async ({ say }) => {
    await say('a');
    await say('b');
  });

  expect(readAnswers(line)).toEqual([
    ['Sorry, I have no answer. Please ask in another way.'],
    ['ok'],
  ]);
  expect(readPrompts(model)[1]).toEqual(['user: b']);
});

it('asks the model again when it fails, and counts one message', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const line = mockLine();
  const model = createModel((call) => {
    if (call === 1) {
      throw new Error('overloaded');
    }

    return 'ok';
  });

  await openChat(
    createBot(model, { limit: { messages: 1, minutes: 10 } }),
    async ({ say, alarm }) => {
      await say('a');
      await alarm();
    },
  );

  expect(readAnswers(line)).toEqual([['ok']]);
  expect(readPrompts(model)).toEqual([['user: a'], ['user: a']]);
});

it('does not pay twice when the handler fails after the answer', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const line = mockLine();
  const model = createModel((call) => `answer ${call}`);
  const assistant = ai<Env>({ agent: () => new ToolLoopAgent({ model }) });
  let runs = 0;
  const bot = new Bot<Env>().text(async (context) => {
    const answer = await assistant.answer(context);

    if (++runs === 1) {
      throw new Error('no database');
    }

    return answer;
  });

  await openChat(bot, async ({ say, alarm }) => {
    await say('a');
    await alarm();
  });

  expect(runs).toBe(2);
  expect(readAnswers(line)).toEqual([['answer 1']]);
});
