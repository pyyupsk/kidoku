import type { IncomingMessage, ServerResponse } from 'node:http';
import { text } from 'node:stream/consumers';

import type { StoredFile } from '#shared/chats';

export async function readJson<T>(request: IncomingMessage): Promise<T> {
  return JSON.parse(await text(request)) as T;
}

export function sendJson(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}

export function sendFile(response: ServerResponse, { type, data }: StoredFile) {
  response.writeHead(200, { 'content-type': type, 'x-content-type-options': 'nosniff' }).end(data);
}
