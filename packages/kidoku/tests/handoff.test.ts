import { expect, it, vi } from 'vitest';

import { Bot } from '#bot';
import { handoff } from '#handoff';

import { mockLine, mockLogs, openInbox, readSent, send, textEvent } from './support';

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
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(line).toHaveBeenCalledTimes(before);
}

function mockProfile(profile: () => Response | Promise<Response>) {
  return mockLine(async (_, init) => (init?.body ? Response.json({}) : profile()));
}

it('pauses the bot for one customer until the staff start it again', async () => {
  const line = mockProfile(() => Response.json({ displayName: 'สมชาย' }));

  await send([textEvent('ขอคุยกับคน', customer)]);
  await vi.waitFor(() => expect(readSent(line)).toHaveLength(2), { timeout: 3000 });
  const [reply, alert] = readSent(line);
  expect(reply.messages[0].text).toBe('รอสักครู่นะครับ พนักงานกำลังมา');
  expect(alert.to).toBe('C-staff');
  expect(alert.messages[0].template.text).toBe('คุณสมชาย ขอคุยกับพนักงาน\nขอคุยกับคน');

  await sendAndExpectNothing(line, textEvent('a', customer));
  expect(await sendAndRead(line, textEvent('b', { type: 'user', userId: 'U-b' }))).toBe(
    'You said: b',
  );

  const [resume, pause] = alert.messages[0].template.actions;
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
    await inbox.alarm();
    await inbox.receive(textEvent('a'));
    await inbox.alarm();

    vi.setSystemTime(Date.now() + 5 * 60_000);
    await inbox.receive(textEvent('b'));
    await inbox.alarm();
  });

  const [wait, alert, answer, ...rest] = readSent(line);
  expect(wait.messages[0].text).toBe('One moment, please. A person will answer you here.');
  expect(alert.messages[0]).toMatchObject({
    altText: '…U1 wants to talk to a person.\nhelp',
    template: {
      type: 'confirm',
      actions: [{ label: 'Start the bot' }, { label: 'Keep it off' }],
    },
  });
  expect(answer.messages[0].text).toBe('bot');
  expect(rest).toEqual([]);
});

async function readCard(line: ReturnType<typeof mockLine>, source: object) {
  const person = handoff<Env>({ staff: (env) => env.STAFF_GROUP });
  const bot = new Bot<Env>({ plugins: [person] }).text(person.start);

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent('help', source));
    await inbox.alarm();
    await inbox.alarm();
  });

  expect(readSent(line).map(({ to }) => to ?? 'reply')).toEqual(['reply', 'C-staff']);

  return readSent(line)[1].messages[0].template.text;
}

it.each([
  ['a user', { type: 'user', userId: 'U1' }, 'profile/U1'],
  ['a group', { type: 'group', groupId: 'C1', userId: 'U1' }, 'group/C1/member/U1'],
  ['a room', { type: 'room', roomId: 'R1', userId: 'U1' }, 'room/R1/member/U1'],
])('shows the name of a customer in %s', async (_, source, path) => {
  const line = mockProfile(() => Response.json({ displayName: 'Somchai' }));

  expect(await readCard(line, source)).toBe('Somchai wants to talk to a person.\nhelp');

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

  expect(await readCard(line, { type: 'user', userId: 'U-12345' })).toBe(
    '…2345 wants to talk to a person.\nhelp',
  );
});

it('does not ask LINE for a name when the group member is unknown', async () => {
  const line = mockLine();

  expect(await readCard(line, { type: 'group', groupId: 'C-12345' })).toContain('…2345');
  expect(line).toHaveBeenCalledTimes(2);
});

it('cuts a long message to the size that LINE takes, without half an emoji', async () => {
  const line = mockLine();
  const person = handoff<Env>({
    staff: () => 'C-staff',
    texts: { request: ({ text }) => text },
  });
  const bot = new Bot<Env>({ plugins: [person] }).text(person.start);

  await openInbox(bot, async (inbox) => {
    await inbox.receive(textEvent(`x${'😀'.repeat(1000)}`));
    await inbox.alarm();
    await inbox.alarm();
  });

  const { text } = readSent(line)[1].messages[0].template;
  expect(text.isWellFormed()).toBe(true); // first, because Vitest cannot print half an emoji
  expect(text).toBe(`x${'😀'.repeat(119)}`);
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
