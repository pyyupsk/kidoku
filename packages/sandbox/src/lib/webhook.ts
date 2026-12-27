import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

import { loadEnv, type ResolvedConfig } from 'vite';

// Reads the same files as `cf dev`, which skips .env when .dev.vars exists.
export async function readSecret({ root, mode }: ResolvedConfig) {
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

// A ULID like the one of LINE, so the ids sort by time.
function createId() {
  const time = Date.now().toString(32).padStart(10, '0');

  return `${time}${randomBytes(8).toString('hex')}`.toUpperCase();
}

export function createTextEvent(userId: string, text: string, replyToken: string) {
  return {
    type: 'message',
    mode: 'active',
    timestamp: Date.now(),
    webhookEventId: createId(),
    deliveryContext: { isRedelivery: false },
    source: { type: 'user', userId },
    replyToken,
    message: { type: 'text', id: String(randomInt(2 ** 47)), quoteToken: createId(), text },
  };
}

export async function sendEvent(url: URL, secret: string, event: object) {
  const body = JSON.stringify({ destination: 'U-sandbox', events: [event] });
  const signature = createHmac('sha256', secret).update(body).digest('base64');

  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-line-signature': signature },
    body,
  });
}
