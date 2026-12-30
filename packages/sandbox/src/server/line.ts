import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout } from 'node:timers/promises';

import type { Chats, StoredFile } from '#shared/chats';
import { SLOW_SECONDS } from '#shared/problem';
import { type Answer, describeLate, DOWN, type SendRequest, takeMessages } from '#shared/take';

import { checkMessages } from './check/messages';
import { readJson, sendFile, sendJson } from './http';

type FileAnswer = Answer & { file?: StoredFile };

function send(chats: Chats, kind: 'reply' | 'push', body: unknown, retryKey?: string) {
  const request = body as SendRequest;

  return takeMessages(chats, kind, request, { retryKey, refusal: checkMessages(request.messages) });
}

function answer(chats: Chats, path: string, request: unknown, retryKey?: string): FileAnswer {
  const id = path.split('/').at(-1);

  switch (true) {
    case path === 'POST /v2/bot/message/reply':
      return send(chats, 'reply', request);
    case path === 'POST /v2/bot/message/push':
      return send(chats, 'push', request, retryKey);
    case path.startsWith('POST /v2/bot/message/validate/'): {
      const refusal = checkMessages((request as SendRequest).messages);

      return { kind: 'check', status: refusal ? 400 : 200, response: refusal ?? {} };
    }
    case path === 'POST /v2/bot/chat/loading/start':
      return {
        kind: 'loading',
        chat: (request as { chatId: string }).chatId,
        status: 202,
        response: {},
      };
    case path.startsWith('GET /v2/bot/profile/'):
      return {
        kind: 'name',
        chat: id,
        status: 200,
        response: { userId: id, displayName: 'Customer' },
      };
    case /^GET \/v2\/bot\/(group|room)\/[^/]+\/member\//.test(path):
      return {
        kind: 'name',
        chat: path.split('/')[4],
        status: 200,
        response: { userId: id, displayName: 'Staff' },
      };
    case /^GET \/v2\/bot\/message\/[^/]+\/content(\/preview)?$/.test(path): {
      const file = chats.readFile(path.split('/')[4] ?? '');

      return file
        ? {
            kind: 'content',
            status: 200,
            response: `${file.type}, ${file.data.length} bytes`,
            file,
          }
        : { kind: 'content', status: 404, response: { message: 'not found' } };
    }
    default:
      console.error(`kidoku: the sandbox does not know ${path} of LINE.`);

      return { kind: 'other', status: 404, response: { message: 'Not found' } };
  }
}

async function handle(chats: Chats, request: IncomingMessage, response: ServerResponse) {
  const time = Date.now();
  const path = `${request.method} ${request.url?.split('?')[0]}`;

  const type = request.headers['content-type'];

  // LINE does the same, and without it any website in the browser can send messages here.
  if (request.method === 'POST' && !type?.startsWith('application/json')) {
    const message = `The content type, '${type ?? null}', is not supported`;
    chats.addCall({ kind: 'other', path, time, status: 415, response: { message } });
    sendJson(response, 415, { message });

    return;
  }

  let body: unknown;
  let answered: FileAnswer;

  try {
    body = request.method === 'POST' ? await readJson(request) : undefined;
    answered = answer(chats, path, body, request.headers['x-line-retry-key']?.toString());
  } catch (error) {
    console.error('kidoku: the sandbox could not read a request to LINE.', error);
    answered = {
      kind: 'other',
      status: 400,
      response: { message: 'The request body is not valid' },
    };
  }

  if (chats.readProblem() === 'down') {
    answered = { ...answered, ...DOWN, file: undefined };
  }

  if (chats.readProblem() === 'slow') {
    await Promise.race([setTimeout(SLOW_SECONDS * 1000), once(response, 'close')]);
  }

  const { file, ...call } = answered;

  if (response.destroyed) {
    chats.addCall({
      ...call,
      path,
      time,
      request: body,
      status: undefined,
      response: describeLate(answered.status),
    });

    return;
  }

  chats.addCall({ ...call, path, time, request: body });

  if (file) {
    sendFile(response, file);
  } else {
    sendJson(response, call.status, call.response as object);
  }
}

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
globalThis.kidokuSandbox = true; // kidoku then takes the sample secret

globalThis.fetch = (input, init) => {
  const request = new Request(input, init);
  const { hostname, pathname, search } = new URL(request.url);

  return hostname === 'api.line.me' || hostname === 'api-data.line.me'
    ? send(new Request('${address}' + pathname + search, request))
    : send(input, init);
};
`;
