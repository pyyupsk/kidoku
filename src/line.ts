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
    detail: string,
  ) {
    super(`LINE answered ${status}: ${detail}`);
  }
}

export async function reply(token: string, request: messagingApi.ReplyMessageRequest) {
  const response = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new LineError(response.status, await response.text());
  }
}
