import { expect, it } from 'vitest';

import { createChats } from '#server/chats';
import { startLine } from '#server/line';

const chats = createChats();
const address = await startLine(chats);

function push(type: string) {
  return fetch(`${address}/v2/bot/message/push`, {
    method: 'POST',
    headers: { 'content-type': type },
    body: JSON.stringify({ to: 'U1', messages: [{ type: 'text', text: 'hi' }] }),
  });
}

const countMessages = () => chats.list().filter(({ name }) => name === 'message').length;

it('takes a message as JSON', async () => {
  const before = countMessages();

  expect((await push('application/json')).status).toBe(200);
  expect((await push('application/json; charset=utf-8')).status).toBe(200);
  expect(countMessages()).toBe(before + 2);
});

// A browser sends these types for any website, without a question first.
it.each(['text/plain', 'application/x-www-form-urlencoded', 'text/plain; application/json'])(
  'refuses a message as %s',
  async (type) => {
    const before = countMessages();

    const response = await push(type);

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({
      message: `The content type, '${type}', is not supported`,
    });
    expect(countMessages()).toBe(before);
    expect(chats.list().at(-1)).toMatchObject({ name: 'call', data: { status: 415 } });
  },
);

it('says that it has no content for an unknown message', async () => {
  const response = await fetch(`${address}/v2/bot/message/1/content`);

  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ message: 'not found' });
});

it('gives no content while LINE is down', async () => {
  const id = chats.addFile({ type: 'image/png', data: Buffer.from('pixels') });
  const read = () => fetch(`${address}/v2/bot/message/${id}/content/preview`);
  expect(await (await read()).text()).toBe('pixels');

  chats.setProblem('down');
  expect((await read()).status).toBe(500);
  chats.setProblem('none');
});
