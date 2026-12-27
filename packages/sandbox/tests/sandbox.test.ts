import { rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { cloudflare } from '@cloudflare/vite-plugin';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { sandbox } from '#sandbox';

const root = fileURLToPath(new URL('bot', import.meta.url));
const secrets = `${root}/.dev.vars`;
let server: ViteDevServer;

beforeAll(async () => {
  await writeFile(secrets, 'LINE_CHANNEL_ACCESS_TOKEN=token\nLINE_CHANNEL_SECRET=secret\n');
  server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    server: { port: 0 },
    plugins: [cloudflare({ persistState: false }), sandbox()],
  });
  await server.listen();
});

afterAll(async () => {
  await server.close();
  await rm(secrets);
});

const findUrl = (path: string) => new URL(path, server.resolvedUrls?.local[0]);

function say(text: string) {
  return fetch(findUrl('/sandbox/messages'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
  });
}

// Opens the chat like the page does, which first gets all the earlier messages.
async function readChat() {
  const stop = new AbortController();
  const response = await fetch(findUrl('/sandbox/events'), { signal: stop.signal });
  const chunk = await response.body?.getReader().read();
  stop.abort();

  return new TextDecoder()
    .decode(chunk?.value)
    .split('\n')
    .filter((line) => line.startsWith('data: '))
    .map((line): { from: string; text: string } => JSON.parse(line.slice(6)))
    .map(({ from, text }) => `${from}: ${text}`);
}

const waitForChat = (lines: string[]) =>
  vi.waitFor(async () => expect((await readChat()).slice(-lines.length)).toEqual(lines), 5000);

it('shows the page', async () => {
  const response = await fetch(findUrl('/sandbox'));

  expect(response.headers.get('content-type')).toContain('text/html');
  expect(await response.text()).toContain('/sandbox/page.js');
});

it('sends a message to the bot and shows the answer', async () => {
  expect((await say('ping')).status).toBe(204);
  await waitForChat(['customer: ping', 'bot: pong']);
});

it('shows each message of an answer', async () => {
  await say('menu');
  await waitForChat(['customer: menu', 'bot: Today:', 'bot: [image]']);
});

it('shows a push to the customer, and not a push to another chat', async () => {
  await say('push');
  await waitForChat(['customer: push', 'bot: pushed']);
});

it('answers a call that the bot makes itself', async () => {
  await say('name');
  await waitForChat(['customer: name', 'bot: Customer']);
});

it('refuses a message from another website', async () => {
  const response = await fetch(findUrl('/sandbox/messages'), {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: JSON.stringify({ text: 'ping' }),
  });

  expect(response.status).toBe(415);
});
