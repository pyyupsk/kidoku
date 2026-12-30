import type { messagingApi } from '@line/bot-sdk';

import { type AnyEvent, readChat } from '#utils/event';
import { ANSWER_TIME, TOKEN_LIFE } from '#utils/retry';

export type Keys = { LINE_CHANNEL_ACCESS_TOKEN: string; LINE_CHANNEL_SECRET: string };

export type SavedAnswer = { messages: messagingApi.Message[]; retryKey: string };

class LineError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(`LINE answered ${status}: ${detail}`);
  }
}

export function isRefused(error: unknown) {
  return error instanceof LineError && error.status === 400;
}

function isTokenInvalid(error: unknown) {
  return error instanceof LineError && /invalid reply token/i.test(error.detail);
}

async function post(token: string, path: string, body: object, headers = {}) {
  const response = await fetch(`https://api.line.me/v2/bot/message/${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ANSWER_TIME),
  });

  if (!response.ok) {
    throw new LineError(response.status, await response.text());
  }
}

// The quota of the month is empty, so the same push fails again for days.
function isOverQuota(error: unknown) {
  return error instanceof LineError && error.status === 429 && /monthly limit/i.test(error.detail);
}

export async function push(
  token: string,
  request: messagingApi.PushMessageRequest,
  retryKey: string,
) {
  try {
    await post(token, 'push', request, { 'x-line-retry-key': retryKey });
  } catch (error) {
    // 409 means that LINE already took a push with this key.
    if (!(error instanceof LineError && error.status === 409)) {
      throw error;
    }
  }
}

// Says if LINE took the message. It throws when a later try can work.
export async function tryPush(...args: Parameters<typeof push>) {
  try {
    await push(...args);

    return true;
  } catch (error) {
    if (!isRefused(error) && !isOverQuota(error)) {
      throw error;
    }

    console.error(`kidoku: LINE refused a push. ${String(error)}`, error);

    return false;
  }
}

export async function isCardValid(token: string, card: messagingApi.Message) {
  try {
    await post(token, 'validate/push', { messages: [card] });

    return true;
  } catch (error) {
    if (!isRefused(error)) {
      throw error;
    }

    console.error(`kidoku: LINE refuses your own card. ${String(error)}`, error);

    return false;
  }
}

function findProfile({ source }: AnyEvent) {
  switch (source?.type) {
    case 'group':
      return source.userId && `group/${source.groupId}/member/${source.userId}`;
    case 'room':
      return source.userId && `room/${source.roomId}/member/${source.userId}`;
    default:
      return source?.userId && `profile/${source.userId}`;
  }
}

export async function readName(token: string, event: AnyEvent) {
  const path = findProfile(event);

  if (!path) {
    return null;
  }

  try {
    const response = await fetch(`https://api.line.me/v2/bot/${path}`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000), // the customer waits for an answer
    });
    const { displayName }: Partial<messagingApi.UserProfileResponse> = await response.json();

    return displayName ?? null;
  } catch {
    return null;
  }
}

// The live sandbox of the website does the same, in `website/src/lib/line.ts`.
export async function sendAnswer(
  token: string,
  event: AnyEvent,
  { messages, retryKey }: SavedAnswer,
  options: { isRetry: boolean; push: boolean },
) {
  try {
    await post(token, 'reply', { replyToken: event.replyToken, messages });
  } catch (error) {
    if (!isTokenInvalid(error)) {
      throw error;
    }

    // LINE takes a token once. A fresh token that fails on a later try was already used.
    if (options.isRetry && Date.now() - event.timestamp < TOKEN_LIFE) {
      return;
    }

    if (!options.push) {
      throw error;
    }

    await push(token, { to: readChat(event), messages }, retryKey);
  }
}
