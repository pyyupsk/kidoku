import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

import { loadEnv, type ResolvedConfig, type ViteDevServer } from 'vite';

import { nameWebhook } from '#shared/call';
import type { Chats } from '#shared/chats';
import type { Content } from '#shared/message';

// Reads the same files as `cf dev`, which skips .env when .dev.vars exists.
async function readSecret({ root, mode }: ResolvedConfig) {
  for (const name of [`.dev.vars.${mode}`, '.dev.vars']) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- the first file that exists wins
      return parseEnv(await readFile(join(root, name), 'utf8')).LINE_CHANNEL_SECRET;
    } catch {
      // The next file can exist.
    }
  }

  return loadEnv(mode, root, 'LINE_').LINE_CHANNEL_SECRET;
}

async function sendWebhook(url: URL, secret: string, webhook: object) {
  const body = JSON.stringify(webhook);
  const signature = createHmac('sha256', secret).update(body).digest('base64');

  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-line-signature': signature },
    body,
  });
}

const CRASH = 'const error = ';

// Vite answers with a page when the code of the bot does not run. The page has the error as JSON.
export function readCrash(body: string) {
  const line = body
    .split('\n')
    .map((text) => text.trim())
    .find((text) => text.startsWith(`${CRASH}{`));

  return line && (JSON.parse(line.slice(CRASH.length)) as { message: string }).message;
}

export function createSender(server: ViteDevServer, chats: Chats, webhook: string) {
  return async (chat: string, content: Content, event: object) => {
    const fail = (reason: string) => chats.add({ chat, from: 'error', text: reason });
    const secret = await readSecret(server.config);

    if (!secret) {
      fail(
        'LINE_CHANNEL_SECRET is empty. Write LINE_CHANNEL_SECRET=sandbox in .dev.vars and start again.',
      );

      return;
    }

    const url = new URL(webhook, server.resolvedUrls?.local[0]);
    const request = { destination: 'U-sandbox', events: [event] };
    const path = `POST ${webhook}`;
    const call = { kind: nameWebhook(content), chat, path, time: Date.now(), request };

    try {
      const response = await sendWebhook(url, secret, request);
      const { status } = response;
      const body = await response.text();
      const crash = readCrash(body);
      chats.addCall({ ...call, status, response: (crash ?? body).slice(0, 5000) });

      if (status !== 200) {
        fail(
          crash
            ? `Your bot did not start, because its code has an error.\n\n${crash}`
            : `${webhook} answered ${status}. LINE needs 200. Read the log of your Worker, or set the path in sandbox().`,
        );
      }
    } catch (error) {
      chats.addCall({ ...call, response: String(error) });
      fail(`${webhook} did not answer. ${String(error)}`);
    }
  };
}
