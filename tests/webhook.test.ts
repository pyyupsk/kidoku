import { expect, it, vi } from 'vitest';

import { countWaiting, mockLine, mockLogs, readSent, send, textEvent } from './support';

it('answers a text message', async () => {
  const line = mockLine();

  const response = await send([textEvent('hello')]);

  expect(response.status).toBe(200);
  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  expect(line).toHaveBeenCalledWith(
    'https://api.line.me/v2/bot/message/reply',
    expect.objectContaining({
      method: 'POST',
      headers: { authorization: 'Bearer token', 'content-type': 'application/json' },
    }),
  );
  expect(readSent(line)).toEqual([
    { replyToken: 'reply-hello', messages: [{ type: 'text', text: 'You said: hello' }] },
  ]);
});

it.each(['', 'AAAA', 'not base64!'])('rejects the signature "%s"', async (signature) => {
  const line = mockLine();

  const response = await send([textEvent('forged')], signature);

  expect(response.status).toBe(401);
  expect(await countWaiting('U1')).toBe(0);
  expect(line).not.toHaveBeenCalled();
});

it('stores the message until LINE takes the answer', async () => {
  const { promise, resolve } = Promise.withResolvers<Response>();
  const line = mockLine(() => promise);

  const response = await send([textEvent('slow')]);

  expect(response.status).toBe(200);
  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  expect(await countWaiting('U1')).toBe(1);

  resolve(Response.json({}));

  await vi.waitFor(async () => expect(await countWaiting('U1')).toBe(0));
});

it('answers the next message when one answer fails', async () => {
  mockLogs();
  const line = mockLine();
  line.mockImplementationOnce(async () => new Response('expired', { status: 400 }));

  await send([textEvent('1-fails'), textEvent('2-works')]);

  await vi.waitFor(() =>
    expect(readSent(line)).toContainEqual(expect.objectContaining({ replyToken: 'reply-2-works' })),
  );
});

it.each([
  { chat: 'G1', source: { type: 'group', groupId: 'G1', userId: 'U1' } },
  { chat: 'R1', source: { type: 'room', roomId: 'R1', userId: 'U1' } },
])('keeps the $source.type apart from the private chat', async ({ chat, source }) => {
  const { promise, resolve } = Promise.withResolvers<Response>();
  const line = mockLine(() => promise);

  await send([textEvent('hi', source)]);

  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  expect(await countWaiting(chat)).toBe(1);

  resolve(Response.json({}));

  await vi.waitFor(async () => expect(await countWaiting(chat)).toBe(0));
});

it('ignores events it has no answer for', async () => {
  const line = mockLine();
  const { replyToken: _, ...standby } = textEvent('standby', { type: 'user', userId: 'U2' });

  const response = await send([standby, { type: 'unfollow' }]);

  expect(response.status).toBe(200);
  expect(await countWaiting('U2')).toBe(0);
  expect(line).not.toHaveBeenCalled();
});

it('answers once when LINE repeats an event', async () => {
  const line = mockLine();
  const event = textEvent('again', { type: 'user', userId: 'repeat' });

  await send([event, event]);
  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  await vi.waitFor(async () => expect(await countWaiting('repeat')).toBe(0));

  const response = await send([{ ...event, deliveryContext: { isRedelivery: true } }]);
  await send([textEvent('later', { type: 'user', userId: 'repeat' })]);
  await vi.waitFor(() => expect(readSent(line).at(-1).replyToken).toBe('reply-later'));

  expect(response.status).toBe(200);
  expect(line).toHaveBeenCalledTimes(2);
});
