import type { messagingApi } from '@line/bot-sdk';

const encoder = new TextEncoder();

export async function isSigned(body: string, secret: string, signature: string) {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const secretBytes = encoder.encode(secret);
  const key = await crypto.subtle.importKey('raw', secretBytes, algorithm, false, ['verify']);

  try {
    const bytes = Uint8Array.fromBase64(signature);

    return await crypto.subtle.verify('HMAC', key, bytes, encoder.encode(body));
  } catch {
    return false; // the header is not base64
  }
}

export class LineError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(`LINE answered ${status}: ${detail}`);
  }
}

async function post(token: string, path: string, body: object, headers = {}) {
  const response = await fetch(`https://api.line.me/v2/bot/message/${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new LineError(response.status, await response.text());
  }
}

export async function reply(token: string, request: messagingApi.ReplyMessageRequest) {
  await post(token, 'reply', request);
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
