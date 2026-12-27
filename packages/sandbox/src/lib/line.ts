import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { type LineMessage, readMessage } from '#utils/message';

import type { Chats } from './chats';
import { readJson, sendJson } from './http';

type SendRequest = { replyToken?: string; to?: string; messages: LineMessage[] };

async function answer(chats: Chats, request: IncomingMessage, response: ServerResponse) {
  const path = `${request.method} ${request.url?.split('?')[0]}`;

  if (path === 'POST /v2/bot/message/reply' || path === 'POST /v2/bot/message/push') {
    const { replyToken = '', to, messages } = await readJson<SendRequest>(request);
    const chat = path.endsWith('push') ? to : chats.takeToken(replyToken);

    if (!chat) {
      sendJson(response, 400, { message: 'Invalid reply token' });

      return;
    }

    for (const message of messages) {
      chats.add({ chat, from: 'bot', ...readMessage(message) });
    }

    sendJson(response, 200, {});
  } else if (path.startsWith('GET /v2/bot/profile/')) {
    sendJson(response, 200, { userId: path.split('/').at(-1), displayName: 'Customer' });
  } else if (/^GET \/v2\/bot\/(group|room)\/[^/]+\/member\//.test(path)) {
    sendJson(response, 200, { userId: path.split('/').at(-1), displayName: 'Staff' });
  } else if (path === 'POST /v2/bot/message/validate/push') {
    sendJson(response, 200, {});
  } else if (path === 'POST /v2/bot/chat/loading/start') {
    sendJson(response, 202, {});
  } else {
    console.error(`kidoku: the sandbox does not know ${path} of LINE.`);
    sendJson(response, 404, { message: 'Not found' });
  }
}

async function handle(chats: Chats, request: IncomingMessage, response: ServerResponse) {
  try {
    await answer(chats, request, response);
  } catch (error) {
    console.error('kidoku: the sandbox could not read a request to LINE.', error);
    sendJson(response, 400, { message: 'The request body is not valid' });
  }
}

// Starts a server that acts as LINE, and returns its address.
export async function startLine(chats: Chats) {
  const server = createServer((request, response) => {
    void handle(chats, request, response);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  server.unref();

  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

// This runs in the Worker. It sends each call to LINE to the server above.
export const createHook = (address: string) => `
const send = globalThis.fetch;

globalThis.fetch = (input, init) => {
  const request = new Request(input, init);
  const { hostname, pathname, search } = new URL(request.url);

  return hostname === 'api.line.me' || hostname === 'api-data.line.me'
    ? send(new Request('${address}' + pathname + search, request))
    : send(input, init);
};
`;
