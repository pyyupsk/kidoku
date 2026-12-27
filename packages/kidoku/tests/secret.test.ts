import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import { Bot } from 'kidoku';
import { afterEach, expect, it, vi } from 'vitest';

const app = new Hono().post('/webhook', new Bot().webhook);

afterEach(() => vi.unstubAllGlobals());

// Sends what anyone can send who guesses the secret.
async function forge(key: string, secret: string | undefined) {
  const encoder = new TextEncoder();
  const body = JSON.stringify({ destination: 'U-bot', events: [] });
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const imported = await crypto.subtle.importKey('raw', encoder.encode(key), algorithm, false, [
    'sign',
  ]);
  const signature = await crypto.subtle.sign('HMAC', imported, encoder.encode(body));

  return app.request(
    '/webhook',
    {
      method: 'POST',
      headers: { 'x-line-signature': new Uint8Array(signature).toBase64() },
      body,
    },
    { ...env, LINE_CHANNEL_SECRET: secret },
  );
}

// HMAC fills a short key with zeros, so this key is the same as an empty one.
it.each([
  ['an empty', '\0', ''],
  ['no', '\0', undefined],
  ['the sample', 'sandbox', 'sandbox'],
])('takes no webhook with %s secret', async (_, key, secret) => {
  const log = vi.spyOn(console, 'error').mockReturnValue();

  expect((await forge(key, secret)).status).toBe(500);
  expect(log).toHaveBeenCalledWith(expect.stringContaining('LINE_CHANNEL_SECRET'));
});

it('takes the sample secret in the sandbox', async () => {
  vi.stubGlobal('kidokuSandbox', true);

  expect((await forge('sandbox', 'sandbox')).status).toBe(200);
});

it('takes a real secret', async () => {
  expect((await forge('real', 'real')).status).toBe(200);
});
