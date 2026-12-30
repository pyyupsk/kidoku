import { expect, it, vi } from 'vitest';

import { Bot } from '#bot';
import { handoff } from '#handoff';

import { countWaiting, mockLine, mockLogs, openInbox, readSent, send, textEvent } from './support';

const customer = { type: 'user', userId: 'U-customer' };
const group = { type: 'group', groupId: 'C-staff', userId: 'U-staff' };

function tap(data: string, source: object, id = data) {
  const { message: _, ...event } = textEvent(id, source);

  return { ...event, type: 'postback', postback: { data } };
}

async function sendAndRead(line: ReturnType<typeof mockLine>, event: object) {
  const before = line.mock.calls.length;
  await send([event]);
  await vi.waitFor(() => expect(line.mock.calls.length).toBeGreaterThan(before), {
    timeout: 3000,
  });

  return readSent(line).at(-1).messages[0].text;
}

async function sendAndExpectNothing(line: ReturnType<typeof mockLine>, event: object) {
  const before = line.mock.calls.length;
  await send([event]);
  await vi.waitFor(async () => expect(await countWaiting('U-customer')).toBe(0), 3000);
  expect(line).toHaveBeenCalledTimes(before);
}

type Part = { type: string; text?: string; contents?: Part[] };

type Card = { contents: { body: Part; footer: { contents: { action: { data: string } }[] } } };

function readTexts({ contents: { body } }: Card) {
  const read = (part: Part): string[] => [
    ...(part.type === 'text' ? [part.text ?? ''] : []),
    ...(part.contents ?? []).flatMap(read),
  ];

  return read(body);
}

function readButtons({ contents: { footer } }: Card) {
  return footer.contents.map(({ action }) => action) as [{ data: string }, { data: string }];
}

function mockProfile(profile: () => Response | Promise<Response>) {
  return mockLine(async (_, init) => (init?.body ? Response.json({}) : profile()));
}

it('pauses the bot for one customer until the staff start it again', async () => {
  const line = mockProfile(() => Response.json({ displayName: 'สมชาย' }));

  await send([textEvent('ขอคุยกับคน', customer)]);
  await vi.waitFor(() => expect(readSent(line)).toHaveLength(2), { timeout: 3000 });
  const [alert, reply] = readSent(line);
  expect(reply.messages[0].text).toBe('รอสักครู่นะครับ พนักงานกำลังมา');
  expect(alert.to).toBe('C-staff');
  expect(readTexts(alert.messages[0])).toEqual([
    'ขอคุยกับพนักงาน',
    'สมชาย',
    'ลูกค้าพิมพ์ว่า',
    'ขอคุยกับคน',
    'บอทหยุดตอบแชทนี้ 30 นาที คุยเสร็จแล้วกดเปิดบอท',
  ]);

  await sendAndExpectNothing(line, textEvent('a', customer));
  expect(await sendAndRead(line, textEvent('b', { type: 'user', userId: 'U-b' }))).toBe(
    'You said: b',
  );

  const [pause, resume] = readButtons(alert.messages[0]);
  await sendAndExpectNothing(line, tap(resume.data, customer, 'not staff'));

  expect(await sendAndRead(line, tap(resume.data, group))).toBe('เปิดบอทแล้วครับ');
  expect(await sendAndRead(line, textEvent('c', customer))).toBe('You said: c');

  expect(await sendAndRead(line, tap(pause.data, group))).toBe('หยุดบอทต่ออีก 30 นาทีครับ');
  await sendAndExpectNothing(line, textEvent('d', customer));
});

it('starts the bot again by itself, and has English texts', async () => {
  const line = mockLine();
  const person = handoff<Env>({ staff: (env) => env.STAFF_GROUP, minutes: 5 });
  const bot = new Bot<Env>({ plugins: [person] }).text('help', person.start).text(() => 'bot');

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('help'));
    await inbox.alarm();
    await inbox.receive(textEvent('a'));
    await inbox.alarm();

    vi.setSystemTime(Date.now() + 5 * 60_000);
    await inbox.receive(textEvent('b'));
    await inbox.alarm();
  });

  const [alert, wait, answer, ...rest] = readSent(line);
  expect(wait.messages[0].text).toBe('One moment, please. A person will answer you here.');
  expect(alert.messages[0]).toMatchObject({
    type: 'flex',
    altText: '…U1: Wants to talk to a person',
    contents: {
      footer: {
        contents: [
          { style: 'secondary', action: { label: 'Keep it off' } },
          { style: 'primary', action: { label: 'Start the bot' } },
        ],
      },
    },
  });
  expect(readTexts(alert.messages[0])).toEqual([
    'Wants to talk to a person',
    '…U1',
    'Message',
    'help',
    'The bot is off here for 5 minutes. Start it when you finish.',
  ]);
  expect(answer.messages[0].text).toBe('bot');
  expect(rest).toEqual([]);
});

async function readCard(
  line: ReturnType<typeof mockLine>,
  event: object,
  texts: Parameters<typeof handoff<Env>>[0]['texts'] = {},
) {
  const person = handoff<Env>({ staff: (env) => env.STAFF_GROUP, texts });
  const bot = new Bot<Env>({ plugins: [person] }).text(person.start).on('sticker', person.start);

  await openInbox(bot, async (inbox) => {
    await inbox.receive(event);
    await inbox.alarm();
  });

  const [card, reply] = readSent(line).filter((_, index, all) => index >= all.length - 2);
  expect([card.to, reply.to]).toEqual(['C-staff', undefined]);

  return card.messages[0];
}

it.each([
  ['a user', { type: 'user', userId: 'U1' }, 'profile/U1'],
  ['a group', { type: 'group', groupId: 'C1', userId: 'U1' }, 'group/C1/member/U1'],
  ['a room', { type: 'room', roomId: 'R1', userId: 'U1' }, 'room/R1/member/U1'],
])('shows the name of a customer in %s', async (_, source, path) => {
  const line = mockProfile(() => Response.json({ displayName: 'Somchai' }));

  expect(readTexts(await readCard(line, textEvent('help', source)))[1]).toBe('Somchai');

  const [url, init] = line.mock.calls.find(([, request]) => !request?.body) ?? [];
  expect(url).toBe(`https://api.line.me/v2/bot/${path}`);
  expect(new Headers(init?.headers).get('authorization')).toBe('Bearer token');
});

it.each([
  ['LINE knows no such friend', () => new Response('Not found', { status: 404 })],
  ['LINE does not answer', () => Promise.reject(new Error('timeout'))],
  ['LINE answers with something else', () => new Response('<html>')],
])('still tells the staff, without a name, when %s', async (_, profile) => {
  const line = mockProfile(profile);

  const card = await readCard(line, textEvent('help', { type: 'user', userId: 'U-12345' }));
  expect(readTexts(card)[1]).toBe('…2345');
});

it('does not ask LINE for a name when the group member is unknown', async () => {
  const line = mockLine();

  const card = await readCard(line, textEvent('help', { type: 'group', groupId: 'C-12345' }));
  expect(readTexts(card)[1]).toBe('…2345');
  expect(line).toHaveBeenCalledTimes(2);
});

it('leaves out the empty texts, because LINE refuses them', async () => {
  const line = mockLine();
  const { message: _, ...event } = textEvent('sticker');
  const sticker = { ...event, message: { type: 'sticker', id: '1' } };

  expect(readTexts(await readCard(line, sticker, { note: '' }))).toEqual([
    'Wants to talk to a person',
    '…U1',
  ]);
});

it('takes your own card, and keeps its buttons', async () => {
  const line = mockLine();
  const card = await readCard(line, textEvent('help'), {
    request: ({ name, chat, text }) => ({
      type: 'box',
      layout: 'vertical',
      contents: [{ type: 'text', text: `${name} ${chat} ${text}` }],
    }),
  });

  expect(readTexts(card)).toEqual(['…U1 U1 help']);
  expect(readButtons(card).map(({ data }) => data)).toEqual([
    'handoff/pause/U1',
    'handoff/resume/U1',
  ]);
});

it('does not tell the customer to wait when the staff chat is not set', async () => {
  const logs = mockLogs();
  const line = mockLine();
  const person = handoff<Env>({ staff: () => '' });
  const bot = new Bot<Env>({ plugins: [person] }).text(person.start);

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('help'));
    await inbox.alarm();
    expect([...(await inbox.storage.list({ prefix: 'note:' }))]).toEqual([]);
  });

  expect(line).not.toHaveBeenCalled();
  expect(String(logs.mock.calls[0]?.[1])).toContain('staff');
});

const refused = () => Response.json({ message: 'refused' }, { status: 400 });

const own = {
  type: 'box' as const,
  layout: 'vertical' as const,
  contents: [{ type: 'text' as const, text: '' }],
};

it('sends the default card when LINE refuses your own', async () => {
  const logs = mockLogs();
  const line = mockLine(async (url) =>
    new Request(url).url.endsWith('/validate/push') ? refused() : Response.json({}),
  );

  const card = await readCard(line, textEvent('help'), { request: () => own });

  expect(readTexts(card)).toContain('help');
  expect(logs).toHaveBeenCalledOnce();
  expect(logs.mock.calls[0]?.[0]).toContain('LINE answered 400');
});

it.each([
  ['the id is wrong', refused],
  [
    'the quota is empty',
    () => Response.json({ message: 'You have reached your monthly limit.' }, { status: 429 }),
  ],
])('tells the customer, and keeps the bot on, when %s', async (_, response) => {
  const logs = mockLogs();
  const line = mockLine(async (url) =>
    new Request(url).url.endsWith('/message/push') ? response() : Response.json({}),
  );
  const person = handoff<Env>({ staff: () => 'C-wrong' });
  const bot = new Bot<Env>({ plugins: [person] }).text('help', person.start).text(() => 'bot');

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('help'));
    await inbox.alarm();
    await inbox.receive(textEvent('a'));
    await inbox.alarm();
  });

  expect(
    readSent(line)
      .filter(({ to }) => !to)
      .map(({ messages }) => messages[0].text),
  ).toEqual(['Sorry, I cannot reach our staff right now. Please try again later.', 'bot']);
  expect(logs.mock.calls[0]?.[0]).toMatch(/^kidoku: LINE refused a push\. Error: LINE answered 4/);
});
