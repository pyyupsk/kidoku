import { tool, ToolLoopAgent } from 'ai';
import { Bot } from 'kidoku';
import { assert, beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ai } from '#ai';

import { createModel } from './model';
import { mockLine, openChat, readAnswers, readButtons, readSent, readTexts } from './support';

const DAY = 24 * 60 * 60_000;
const group = { type: 'group', groupId: 'C-staff', userId: 'U-staff' };
const ask = { tools: { refund: { amount: 500 } } };

const refund =
  vi.fn<(customer: string, amount: number, event: string) => string | Promise<string>>();
const find = vi.fn<() => string | Promise<string>>();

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
          coupon: tool({ inputSchema: z.object({}), execute: () => 'sent' }),
          note: tool({ inputSchema: z.object({ text: z.string() }), execute: () => 'saved' }),
        },
        toolApproval: { refund: 'user-approval', coupon: 'user-approval', note: 'user-approval' },
      }),
    ...options,
  });

  return { model, bot: new Bot<Env>({ plugins: [assistant] }).text(assistant.answer) };
}

const isCard = ({ type }: { type: string }) => type === 'flex';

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
    [undefined],
    ['You get 500 baht.'],
    ['This request has ended.'],
    ['This request has ended.'],
    ['Bye.'],
  ]);
  expect(JSON.stringify(model.doGenerateCalls[2]?.prompt)).toContain('You get 500 baht.');
});

const notDone = 'This was not allowed, so it was not done.';

it('tells the customer itself after their own no, so the model cannot say that it is done', async () => {
  const line = mockLine();
  const { model, bot } = createBot([ask, 'Bye.']);

  await openChat(bot, async ({ say, tap }) => {
    await say('refund please');
    await tap(readButtons(line)[1]);
    await say('thanks');
  });

  expect(refund).not.toHaveBeenCalled();
  expect(readAnswers(line).slice(1)).toEqual([[notDone], ['Bye.']]);
  expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain(notDone);
});

it.each([
  ['Fine, no refund.', 'Fine, no refund.'],
  ['', notDone],
])('tells the model that the staff said no, and answers %j with %j', async (reply, answer) => {
  const line = mockLine();
  const { model, bot } = createBot([ask, reply], { staff: () => 'C-staff' });

  await openChat(bot, ({ say }) => say('refund please'));
  await openChat(
    bot,
    async ({ tap, alarm }) => {
      await tap(readButtons(line)[1], group);
      await alarm();
    },
    'C-staff',
  );

  expect(refund).not.toHaveBeenCalled();
  expect(model.doGenerateCalls[1]?.prompt.at(-1)?.content).toEqual([
    expect.objectContaining({
      output: {
        type: 'execution-denied',
        reason: expect.stringContaining('The staff did not allow this.'),
      },
    }),
  ]);
  expect(readAnswers(line).at(-1)).toEqual([answer]);
});

it('remembers which work the staff did not allow, and does not show the note', async () => {
  const line = mockLine();
  const { model, bot } = createBot([ask, 'Sorry, no.', 'Not yet.'], { staff: () => 'C-staff' });

  await openChat(bot, ({ say }) => say('refund please'));
  await openChat(bot, ({ tap }) => tap(readButtons(line)[1], group), 'C-staff');
  await openChat(bot, ({ say }) => say('was it paid back?'));

  const note = 'The staff did not allow refund {"amount":500}';
  const texts = model.doGenerateCalls[2]?.prompt.flatMap(({ content }) =>
    typeof content === 'string' ? [] : content.map((part) => ('text' in part ? part.text : '')),
  );
  expect(texts).toContainEqual(expect.stringContaining(note));
  expect(JSON.stringify(readAnswers(line))).not.toContain('did not allow');
});

it('does not ask the staff again for work that they did not allow', async () => {
  const line = mockLine();
  const { bot } = createBot([ask, { tools: { refund: { amount: 400 } } }], {
    staff: () => 'C-staff',
  });

  await openChat(bot, ({ say }) => say('refund please'));
  await openChat(
    bot,
    async ({ tap, alarm }) => {
      await tap(readButtons(line)[1], group);
      await alarm();
    },
    'C-staff',
  );

  expect(readSent(line).flatMap(({ messages }) => messages.filter(isCard))).toHaveLength(1);
  expect(readAnswers(line).slice(2)).toEqual([
    ['Not allowed. The customer gets the answer.'],
    ['This was not allowed, so it was not done.'],
  ]);
});

it.each([
  { next: 'No, it was not paid back.', cards: 1, answer: 'No, it was not paid back.' },
  { next: '', cards: 1, answer: notDone },
  { next: ask, cards: 2, answer: 'I asked a person. Please wait for the answer.' },
])('lets the model think again after a no of the staff: $next', async ({ next, cards, answer }) => {
  const line = mockLine();
  const { model, bot } = createBot([ask, 'Sorry, no.', ask, next], { staff: () => 'C-staff' });

  await openChat(bot, ({ say }) => say('refund please'));
  await openChat(bot, ({ tap }) => tap(readButtons(line)[1], group), 'C-staff');
  await openChat(bot, async ({ say }) => {
    vi.setSystemTime(Date.now() + 60_000);
    await say('was it paid back?');
  });

  const checked = JSON.stringify(model.doGenerateCalls[3]?.prompt);
  expect(checked).toContain('The staff did not allow');
  expect(checked).toContain('was it paid back?');
  expect(checked).not.toContain('refund please');
  expect(readSent(line).flatMap(({ messages }) => messages.filter(isCard))).toHaveLength(cards);
  expect(readAnswers(line).at(-1)).toEqual([answer]);
});

it.each([
  { next: 'Yes, you have it.', cards: 1, answer: 'Yes, you have it.' },
  { next: '', cards: 1, answer: 'You get 500 baht.' },
  { next: ask, cards: 2, answer: 'I asked a person. Please wait for the answer.' },
])('lets the model think again after allowed work: $next', async ({ next, cards, answer }) => {
  const line = mockLine();
  const { model, bot } = createBot([ask, 'You get 500 baht.', ask, next], {
    staff: () => 'C-staff',
  });

  await openChat(bot, ({ say }) => say('refund please'));
  await openChat(bot, ({ tap }) => tap(readButtons(line)[0], group), 'C-staff');
  await openChat(bot, async ({ say }) => {
    vi.setSystemTime(Date.now() + 60_000);
    await say('was it paid back?');
  });

  const checked = JSON.stringify(model.doGenerateCalls[3]?.prompt);
  expect(checked).toContain('A person allowed refund');
  expect(checked).toContain('You get 500 baht.');
  expect(checked).not.toContain('refund please');
  expect(refund).toHaveBeenCalledOnce();
  expect(readSent(line).flatMap(({ messages }) => messages.filter(isCard))).toHaveLength(cards);
  expect(readAnswers(line).at(-1)).toEqual([answer]);
});

it('does not run another tool twice to let the model think again', async () => {
  const line = mockLine();
  const { bot } = createBot([ask, 'Sorry, no.', { tools: { find: {}, refund: { amount: 500 } } }], {
    staff: () => 'C-staff',
  });

  await openChat(bot, ({ say }) => say('refund please'));
  await openChat(bot, ({ tap }) => tap(readButtons(line)[1], group), 'C-staff');
  await openChat(bot, async ({ say }) => {
    vi.setSystemTime(Date.now() + 60_000);
    await say('the size is wrong');
  });

  expect(find).toHaveBeenCalledOnce();
  expect(readSent(line).flatMap(({ messages }) => messages.filter(isCard))).toHaveLength(2);
});

it('asks for other work after a no, but never goes back to the first', async () => {
  const line = mockLine();
  const { bot } = createBot([ask, { tools: { coupon: {} } }, ask], { staff: () => 'C-staff' });

  await openChat(bot, ({ say }) => say('refund please'));
  await openChat(
    bot,
    async ({ tap, alarm }) => {
      await tap(readButtons(line)[1], group);
      await tap(readButtons(line)[1], group);
      await alarm();
    },
    'C-staff',
  );

  expect(readSent(line).flatMap(({ messages }) => messages.filter(isCard))).toHaveLength(2);
  expect(readAnswers(line).at(-1)).toEqual([notDone]);
});

it('asks the staff, and only they can decide', async () => {
  const line = mockLine();
  const { bot } = createBot([ask, 'You get 500 baht.'], { staff: () => 'C-staff' });

  await openChat(bot, ({ say }) => say('refund please'));
  const [card, wait] = readSent(line);
  expect(wait.messages).toEqual([
    { type: 'text', text: 'I asked a person. Please wait for the answer.' },
  ]);
  expect(card.to).toBe('C-staff');
  expect(card.messages).toHaveLength(1);
  expect(card.messages[0].altText).toBe('…U1: Needs approval');
  expect(readTexts(card.messages[0].contents.body)).toEqual([
    'Needs approval',
    'refund',
    'Customer',
    '…U1',
    'amount',
    '500',
    'Message',
    'refund please',
  ]);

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

it('remembers what the customer writes while the allowed work runs', async () => {
  const line = mockLine();
  const { model, bot } = createBot([ask, 'Saved.', 'You get 500 baht.', 'Bye.'], {
    staff: () => 'C-staff',
  });
  refund.mockImplementationOnce(async () => {
    await openChat(bot, ({ say }) => say('I live in Chiang Mai'));

    return 'refunded';
  });

  await openChat(bot, ({ say }) => say('refund please'));
  await openChat(bot, ({ tap }) => tap(readButtons(line)[0], group), 'C-staff');
  await openChat(bot, ({ say }) => say('thanks'));

  const prompt = JSON.stringify(model.doGenerateCalls[3]?.prompt);
  const texts = ['refund please', 'I live in Chiang Mai', 'Saved.', 'You get 500 baht.', 'thanks'];
  const places = texts.map((text) => prompt.indexOf(text));
  expect(places).not.toContain(-1);
  expect(places).toEqual(places.toSorted((a, b) => a - b));
});

it('remembers what the staff side saves while the customer waits for an answer', async () => {
  mockLine();
  const { model, bot } = createBot([{ tools: { find: {} } }, 'Order 7.', 'Bye.']);

  await openChat(bot, async ({ say, storage }) => {
    find.mockImplementationOnce(async () => {
      const value = [
        { role: 'user', content: 'refund please' },
        { role: 'assistant', content: 'You get 500 baht.' },
      ];
      await storage.put('note:ai:turns', { value, until: Date.now() + DAY });

      return 'order 7';
    });
    await say('where is my order?');
    await say('thanks');
  });

  const prompt = JSON.stringify(model.doGenerateCalls[2]?.prompt);
  expect(prompt).toContain('You get 500 baht.');
  expect(prompt).toContain('where is my order?');
});

const again = { tools: { refund: { amount: 450 } } };

function readCards(line: ReturnType<typeof mockLine>) {
  return readSent(line).flatMap(({ messages }) => messages.filter(isCard));
}

it('asks the staff once while the work waits, and again after the decision', async () => {
  const line = mockLine();
  const { model, bot } = createBot(
    [ask, again, 'Hello Somchai. The refund waits.', 'Paid.', ask, ask],
    {
      staff: () => 'C-staff',
    },
  );

  await openChat(bot, async ({ say }) => {
    await say('refund please');
    await say('my name is Somchai');
  });

  expect(readCards(line)).toHaveLength(1);
  expect(readAnswers(line).at(-1)).toEqual(['Hello Somchai. The refund waits.']);
  expect(JSON.stringify(model.doGenerateCalls[2]?.prompt)).toContain('Do not promise the work');

  await openChat(bot, ({ tap }) => tap(readButtons(line)[0], group), 'C-staff');
  await openChat(bot, async ({ say }) => {
    vi.setSystemTime(Date.now() + 60_000);
    await say('refund please');
  });

  expect(refund).toHaveBeenCalledOnce();
  expect(readCards(line)).toHaveLength(2);
});

it('does not ask again while the allowed work runs, or for a message from that time', async () => {
  const line = mockLine();
  const { bot } = createBot([ask, again, again, 'Paid.'], { staff: () => 'C-staff' });
  refund.mockImplementationOnce(async () => {
    await openChat(bot, ({ say }) => say('my name is Somchai'));

    return 'refunded';
  });

  await openChat(bot, ({ say }) => say('refund please'));
  await openChat(bot, ({ tap }) => tap(readButtons(line)[0], group), 'C-staff');

  expect(readCards(line)).toHaveLength(1);
  expect(readAnswers(line)).toContainEqual(['I asked a person. Please wait for the answer.']);
});

it('does not ask again when the decision comes while the model thinks', async () => {
  const line = mockLine();
  const { model, bot } = createBot([ask, { tools: { find: {} } }, again, 'It is paid.'], {
    staff: () => 'C-staff',
  });

  await openChat(bot, async ({ say, storage }) => {
    await say('refund please');
    find.mockImplementationOnce(async () => {
      const name = 'note:ai:open:U1:refund';
      const note = await storage.get<{ value: object; until: number }>(name);
      assert(note);
      await storage.put(name, { ...note, value: { ...note.value, end: Date.now() + 1 } });

      return 'order 7';
    });
    await say('my name is Somchai');
  });

  expect(readCards(line)).toHaveLength(1);
  expect(readAnswers(line).at(-1)).toEqual(['It is paid.']);
  expect(JSON.stringify(model.doGenerateCalls.at(-1)?.prompt)).toContain('a person just decided');
});

it('still asks for other work while the first waits', async () => {
  const line = mockLine();
  const both = { tools: { refund: { amount: 450 }, coupon: {} } };
  const { model, bot } = createBot([ask, both, { tools: { coupon: {} } }, 'You get a coupon.']);

  await openChat(bot, async ({ say, tap }) => {
    await say('refund please');
    await say('and a coupon');
    await tap(readButtons(line)[0]);
  });

  expect(readCards(line)).toHaveLength(2);
  expect(refund).not.toHaveBeenCalled();
  expect(readAnswers(line).at(-1)).toEqual(['You get a coupon.']);
  expect(JSON.stringify(model.doGenerateCalls[2]?.prompt)).not.toContain('staff');
});

it('keeps the members of a group apart', async () => {
  const line = mockLine();
  const { bot } = createBot([ask, ask]);

  await openChat(
    bot,
    async ({ say }) => {
      await say('refund please', { type: 'group', groupId: 'C1', userId: 'U-a' });
      await say('refund please', { type: 'group', groupId: 'C1', userId: 'U-b' });
    },
    'C1',
  );

  expect(readCards(line)).toHaveLength(2);
});

it('does not repeat the allowed work when the model fails after it', async () => {
  const line = mockLine();
  const { model, bot } = createBot([ask, 'fail', 'You get 500 baht.'], { staff: () => 'C-staff' });

  await openChat(bot, ({ say }) => say('refund please'));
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

function mockRefusal(path: string) {
  return mockLine(async (url) =>
    new Request(url).url.endsWith(path)
      ? Response.json({ message: 'refused' }, { status: 400 })
      : Response.json({}),
  );
}

it('tells the customer when LINE does not take the request, and keeps nothing open', async () => {
  const line = mockRefusal('/message/push');
  const { model, bot } = createBot([ask, 'Hello.', ask], { staff: () => 'C-staff' });

  await openChat(bot, async ({ say }) => {
    await say('refund please');
    await say('hi');
    await say('refund please');
  });
  const [allow] = readButtons(line);
  await openChat(bot, ({ tap }) => tap(allow, group), 'C-staff');

  const text = 'Sorry, I cannot reach our staff right now. Please try again later.';
  expect(readAnswers(line)).toEqual([
    [undefined],
    [text],
    ['Hello.'],
    [undefined],
    [text],
    ['This request has ended.'],
  ]);
  expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain(text);
  expect(refund).not.toHaveBeenCalled();
});

it.each([
  ['the staff', { staff: () => 'C-staff' }],
  ['the customer', {}],
])('shows the default card to %s when LINE refuses your own', async (_, options) => {
  const line = mockRefusal('/validate/push');
  const { bot } = createBot([ask], {
    ...options,
    texts: { request: () => ({ type: 'box', layout: 'vertical', contents: [] }) },
  });

  await openChat(bot, ({ say }) => say('refund please'));

  const cards = readSent(line).flatMap(({ messages }) => messages.filter(isCard));
  expect(cards).toHaveLength(2);
  expect(readTexts(cards[0].contents.body)).toEqual([]);
  expect(readTexts(cards[1].contents.body)).toContain('500');
});

const long = { tools: { note: { text: 'ก'.repeat(20_000) } } };
const tooLong = 'Sorry, this request is too long to check. Please ask for less at once.';

it.each([
  ['the staff', { staff: () => 'C-staff' }],
  ['the customer', {}],
])('does not ask %s about work that they cannot read in full', async (_, options) => {
  const logs = vi.spyOn(console, 'error').mockImplementation(() => {});
  const line = mockLine();
  const { model, bot } = createBot([long, ask], options);

  await openChat(bot, async ({ say }) => {
    await say('write this down');
    expect(readSent(line)).toHaveLength(1);
    await say('refund please');
  });

  expect(readAnswers(line)[0]).toEqual([tooLong]);
  expect(readCards(line)).toHaveLength(1);
  expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain(tooLong);
  expect(String(logs.mock.calls[0]?.[0])).toContain('note');
});

it('tells the customer when the next work after a yes is too long', async () => {
  const line = mockLine();
  const { bot } = createBot([ask, long], { staff: () => 'C-staff' });

  await openChat(bot, ({ say }) => say('refund please'));
  await openChat(
    bot,
    async ({ tap, alarm }) => {
      await tap(readButtons(line)[0], group);
      await alarm();
    },
    'C-staff',
  );

  expect(refund).toHaveBeenCalledOnce();
  expect(readCards(line)).toHaveLength(1);
  expect(readSent(line).at(-1)).toMatchObject({ to: 'U1', messages: [{ text: tooLong }] });
});

const createWith = (approveButton: string) => createBot([], { texts: { approveButton } });

it('refuses a long button of the card when the Worker starts', () => {
  expect(() => createWith('ที่'.repeat(40))).not.toThrow();
  expect(() => createWith('ที่'.repeat(41))).toThrow('40 characters');
});
