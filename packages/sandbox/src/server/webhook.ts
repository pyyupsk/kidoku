import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

import { loadEnv, type ResolvedConfig } from 'vite';

import type { Content } from '#shared/message';

const STAFF = `U${'0'.repeat(31)}1`;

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

export const createMessageId = () => String(randomInt(2 ** 47));

// The first letter of an id says what it is: U, C or R.
function createSource(chat: string) {
  if (chat.startsWith('U')) {
    return { type: 'user', userId: chat };
  }

  return chat.startsWith('R')
    ? { type: 'room', roomId: chat, userId: STAFF }
    : { type: 'group', groupId: chat, userId: STAFF };
}

function createBody(content: Content) {
  switch (content.type) {
    case 'follow':
      return { type: 'follow', follow: { isUnblocked: content.isUnblocked } };
    case 'postback':
      return { type: 'postback', postback: { data: content.data } };
    case 'message':
      return {
        type: 'message',
        message: {
          type: 'text',
          id: createMessageId(),
          quoteToken: createId(),
          text: content.text,
        },
      };
    case 'sticker':
      return {
        type: 'message',
        message: {
          id: createMessageId(),
          quoteToken: createId(),
          stickerResourceType: 'STATIC',
          ...content,
        },
      };
    case 'location':
      return { type: 'message', message: { id: createMessageId(), ...content } };
    case 'image':
      return {
        type: 'message',
        message: { quoteToken: createId(), contentProvider: { type: 'line' }, ...content },
      };
  }
}

export function createEvent(chat: string, content: Content, replyToken: string) {
  return {
    mode: 'active',
    timestamp: Date.now(),
    webhookEventId: createId(),
    deliveryContext: { isRedelivery: false },
    source: createSource(chat),
    replyToken,
    ...createBody(content),
  };
}

export async function sendWebhook(url: URL, secret: string, webhook: object) {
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
