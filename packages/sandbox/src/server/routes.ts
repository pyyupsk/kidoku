import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { buffer } from 'node:stream/consumers';

import type { Connect, ViteDevServer } from 'vite';

import type { Chats } from '#shared/chats';
import { IMAGE_HINT, IMAGE_TYPES } from '#shared/message';
import { createPeople } from '#shared/people';
import { isProblem } from '#shared/problem';
import type { People, Requests } from '#shared/protocol';

import { createCard } from './cards/create';
import { saveCard } from './cards/save';
import { readJson, sendFile, sendJson } from './http';
import { openStream } from './stream';
import { createSender } from './webhook';

type Reply = { status: number; body?: object };

type Post = (body: unknown) => Reply | Promise<Reply>;

type Posts = { [K in keyof Requests]: (body: Requests[K]) => Reply | Promise<Reply> };

const DONE: Reply = { status: 204 };

const refuse = (message: string, status = 400): Reply => ({ status, body: { message } });

const findPage = (name: string) => new URL(`page/${name}`, import.meta.url);

const FILES: Record<string, [file: string | URL, type: string]> = {
  '/': [findPage('index.html'), 'text/html'],
  '/page.js': [findPage('page.js'), 'text/javascript'],
  '/page.css': [findPage('page.css'), 'text/css'],
  '/flex.js': [
    createRequire(import.meta.url).resolve('line-flex-message-preview/bundle'),
    'text/javascript',
  ],
};

async function replyCard(card: Promise<object>): Promise<Reply> {
  try {
    return { status: 200, body: await card };
  } catch (error) {
    return refuse(error instanceof Error ? error.message : String(error));
  }
}

function reply(response: ServerResponse, { status, body }: Reply) {
  if (body) {
    sendJson(response, status, body);
  } else {
    response.writeHead(status).end();
  }
}

// Answers the page. Another website cannot send JSON or an image here, unless Vite allows it.
export function createRoutes(
  server: ViteDevServer,
  { chats, ids, webhook }: { chats: Chats; ids: People; webhook: string },
) {
  const people = createPeople(chats, createSender(server, chats, webhook));

  const posts: Posts = {
    async messages({ chat, ...sent }) {
      if ('message' in sent && !['sticker', 'location'].includes(sent.message.type)) {
        return refuse('A customer cannot send this message');
      }

      await people.send(chat, sent);

      return DONE;
    },
    async follow() {
      await people.follow(ids.customer);

      return DONE;
    },
    problem({ problem }) {
      if (!isProblem(problem)) {
        return refuse('This problem does not exist');
      }

      chats.setProblem(problem);

      return DONE;
    },
    cards: (body) => replyCard(saveCard(server.config, body)),
    'cards/new': ({ name }) => replyCard(createCard(server.config, name)),
  };

  async function takeImage(url: URL, request: IncomingMessage) {
    const type = request.headers['content-type'] ?? '';

    if (!IMAGE_TYPES.includes(type)) {
      return refuse(IMAGE_HINT, 415);
    }

    const id = chats.addFile({ type, data: await buffer(request) });
    await people.sendImage(url.searchParams.get('chat') ?? '', id, `/sandbox/images/${id}`);

    return DONE;
  }

  async function takePost(url: URL, request: IncomingMessage): Promise<Reply> {
    const name = url.pathname.slice(1);

    if (name === 'images') {
      return takeImage(url, request);
    }

    if (!Object.hasOwn(posts, name)) {
      return refuse('Not found', 404);
    }

    if (request.headers['content-type'] !== 'application/json') {
      return refuse('Send JSON', 415);
    }

    const post = posts[name as keyof Requests] as Post;

    return post(await readJson(request));
  }

  async function answer(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const { pathname } = url;

    if (request.method === 'POST') {
      reply(response, await takePost(url, request));

      return;
    }

    const file = FILES[pathname];
    const image = pathname.startsWith('/images/') && chats.readFile(pathname.split('/')[2] ?? '');

    if (request.method === 'GET' && file) {
      const [source, type] = file;
      const content = await readFile(source);
      response.writeHead(200, { 'content-type': `${type}; charset=utf-8` }).end(content);
    } else if (request.method === 'GET' && image) {
      sendFile(response, image);
    } else if (request.method === 'GET' && pathname === '/events') {
      openStream(server, { chats, ids }, request, response);
    } else {
      reply(response, refuse('Not found', 404));
    }
  }

  return async (...[request, response, next]: Parameters<Connect.NextHandleFunction>) => {
    try {
      await answer(request, response);
    } catch (error) {
      next(error);
    }
  };
}
