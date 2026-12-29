import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { buffer } from 'node:stream/consumers';

import type { Plugin, ViteDevServer } from 'vite';

import { createCard } from '#server/cards/create';
import { isCode, loadCards } from '#server/cards/load';
import { saveCard, type SaveRequest } from '#server/cards/save';
import { createChats } from '#server/chats';
import { readJson, sendFile, sendJson } from '#server/http';
import { createHook, startLine } from '#server/line';
import { createEvent, readCrash, readSecret, sendWebhook } from '#server/webhook';
import {
  type Action,
  type Content,
  IMAGE_TYPES,
  type Place,
  readMessage,
  readTap,
  type Sticker,
} from '#shared/message';
import { isProblem } from '#shared/problem';

type Body = {
  chat: string;
  text?: string;
  action?: Action;
  message?: Sticker | Place;
  problem: string;
} & SaveRequest;

const KINDS = {
  message: 'text',
  sticker: 'text',
  location: 'text',
  image: 'text',
  postback: 'tap',
  follow: 'follow',
} as const;

// An editor can still write the file, or save more files, after the first change.
const SAVE_TIME = 100;

const POSTS = new Set(['/messages', '/follow', '/problem', '/cards', '/cards/new']);

const HOOK = 'virtual:kidoku-sandbox';

// The same after each start, so it can stay in .dev.vars as the group of the staff.
const GROUP = `C${'0'.repeat(31)}1`;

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

const toEvent = ({ name, data }: { name: string; data: object }) =>
  `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;

async function sendCard(response: ServerResponse, card: Promise<object>) {
  try {
    sendJson(response, 200, await card);
  } catch (error) {
    sendJson(response, 400, { message: error instanceof Error ? error.message : String(error) });
  }
}

/**
 * A Vite plugin that acts as LINE while you develop. Run `cf dev` and open `/sandbox` to chat with
 * your bot in the browser. It catches each call to LINE, so nothing goes to your real account, and
 * it adds nothing to the code that you deploy.
 *
 * @example
 * ```ts
 * export default defineConfig({ plugins: [cloudflare(), sandbox()] });
 * ```
 *
 * @param options - The settings of the sandbox.
 * @param options.webhook - The path of the webhook in your app. The default is `/webhook`.
 */
export function sandbox({ webhook = '/webhook' }: { webhook?: string } = {}): Plugin {
  const chats = createChats();
  // New for each start, so the bot does not remember a chat that the page no longer shows.
  const customer = `U${randomBytes(16).toString('hex')}`;
  let address = '';

  const fail = (chat: string, reason: string) => chats.add({ chat, from: 'error', text: reason });

  async function send(server: ViteDevServer, chat: string, action: Action) {
    const tap = readTap(action);

    if (!tap) {
      fail(chat, `The sandbox cannot do the action "${action.type}" yet.`);

      return;
    }

    if (tap.shown) {
      chats.add({ chat, from: 'user', text: tap.shown });
    }

    await sendContent(server, chat, tap.content);
  }

  async function sendMessage(server: ViteDevServer, chat: string, message: Sticker | Place) {
    chats.add({ chat, from: 'user', ...readMessage(message) });
    await sendContent(server, chat, message);
  }

  async function sendImage(
    ...[server, request, response]: [ViteDevServer, IncomingMessage, ServerResponse]
  ) {
    const type = request.headers['content-type'] ?? '';

    // Another website cannot send these types either, unless Vite allows it.
    if (!IMAGE_TYPES.includes(type)) {
      sendJson(response, 415, { message: `Send one of ${IMAGE_TYPES.join(', ')}` });

      return;
    }

    const chat = new URL(request.url ?? '', 'http://localhost').searchParams.get('chat') ?? '';
    const id = chats.addFile({ type, data: await buffer(request) });
    const url = `/sandbox/images/${id}`;
    const message = { type: 'image', previewImageUrl: url, originalContentUrl: url };
    chats.add({ chat, from: 'user', ...readMessage(message) });
    await sendContent(server, chat, { type: 'image', id });
    response.writeHead(204).end();
  }

  // LINE also says when a person who blocked the bot comes back.
  function follow(server: ViteDevServer) {
    const isUnblocked = chats
      .list()
      .some(({ name, data }) => name === 'call' && data.kind === 'follow');

    return sendContent(server, customer, { type: 'follow', isUnblocked });
  }

  async function sendContent(server: ViteDevServer, chat: string, content: Content) {
    const secret = await readSecret(server.config);

    if (!secret) {
      fail(
        chat,
        'LINE_CHANNEL_SECRET is empty. Write LINE_CHANNEL_SECRET=sandbox in .dev.vars and start again.',
      );

      return;
    }

    const url = new URL(webhook, server.resolvedUrls?.local[0]);
    const event = createEvent(chat, content, chats.createToken(chat));
    const events = [event];

    if (chats.readProblem() === 'twice') {
      events.push({ ...event, deliveryContext: { isRedelivery: true } });
    }

    for (const sent of events) {
      const request = { destination: 'U-sandbox', events: [sent] };
      const call = {
        kind: KINDS[content.type],
        chat,
        path: `POST ${webhook}`,
        time: Date.now(),
        request,
      };

      try {
        // oxlint-disable-next-line no-await-in-loop -- LINE sends the second one later
        const response = await sendWebhook(url, secret, request);
        const { status } = response;
        // oxlint-disable-next-line no-await-in-loop -- it belongs to the request above
        const body = await response.text();
        const crash = readCrash(body);
        chats.addCall({ ...call, status, response: (crash ?? body).slice(0, 5000) });

        if (status !== 200) {
          fail(
            chat,
            crash
              ? `Your bot did not start, because its code has an error.\n\n${crash}`
              : `${webhook} answered ${status}. LINE needs 200. Read the log of your Worker, or set the path in sandbox().`,
          );
        }
      } catch (error) {
        chats.addCall({ ...call, response: String(error) });
        fail(chat, `${webhook} did not answer. ${String(error)}`);
      }
    }
  }

  function openEvents(server: ViteDevServer, request: IncomingMessage, response: ServerResponse) {
    response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    const people = { name: 'people', data: { customer, group: GROUP } };
    // The page moves only what comes after `ready`.
    const ready = { name: 'ready', data: {} };
    response.write([people, ...chats.list(), ready].map(toEvent).join(''));

    const stop = chats.watch((entry) => response.write(toEvent(entry)));
    let latest = 0;
    let timer: NodeJS.Timeout | undefined;

    async function sendCards() {
      latest += 1;
      const turn = latest;
      const data = await loadCards(server.config);

      // An older run can end after a newer one.
      if (turn === latest) {
        response.write(toEvent({ name: 'cards', data }));
      }
    }

    const handleFile = (_: string, file: string) => {
      if (isCode(file)) {
        clearTimeout(timer);
        timer = setTimeout(() => void sendCards(), SAVE_TIME);
      }
    };

    server.watcher.on('all', handleFile);
    void sendCards();
    request.on('close', () => {
      stop();
      clearTimeout(timer);
      server.watcher.off('all', handleFile);
    });
  }

  async function take(
    ...[server, path, body, response]: [ViteDevServer, string, Body, ServerResponse]
  ) {
    if (path === '/cards') {
      await sendCard(response, saveCard(server.config, body));

      return;
    }

    if (path === '/cards/new') {
      await sendCard(response, createCard(server.config, body.name));

      return;
    }

    if (path === '/messages' && body.message) {
      if (!['sticker', 'location'].includes(body.message.type)) {
        sendJson(response, 400, { message: 'A customer cannot send this message' });

        return;
      }

      await sendMessage(server, body.chat, body.message);
    } else if (path === '/messages') {
      await send(server, body.chat, body.action ?? { type: 'message', text: body.text });
    } else if (path === '/follow') {
      await follow(server);
    } else if (isProblem(body.problem)) {
      chats.setProblem(body.problem);
    } else {
      sendJson(response, 400, { message: 'This problem does not exist' });

      return;
    }

    response.writeHead(204).end();
  }

  async function answer(server: ViteDevServer, request: IncomingMessage, response: ServerResponse) {
    const path = request.url?.split('?')[0] ?? '/';
    const file = FILES[path];
    const image = path.startsWith('/images/') && chats.readFile(path.slice('/images/'.length));

    if (request.method === 'GET' && file) {
      const [source, type] = file;
      const content = await readFile(source);
      response.writeHead(200, { 'content-type': `${type}; charset=utf-8` }).end(content);
    } else if (request.method === 'GET' && image) {
      sendFile(response, image);
    } else if (request.method === 'POST' && path === '/images') {
      await sendImage(server, request, response);
    } else if (request.method === 'GET' && path === '/events') {
      openEvents(server, request, response);
    } else if (request.method === 'POST' && POSTS.has(path)) {
      // Another website can only send JSON when Vite allows it.
      if (request.headers['content-type'] !== 'application/json') {
        sendJson(response, 415, { message: 'Send JSON' });

        return;
      }

      await take(server, path, await readJson<Body>(request), response);
    } else {
      sendJson(response, 404, { message: 'Not found' });
    }
  }

  async function handle(
    ...[server, request, response, next]: [...Parameters<typeof answer>, (error: unknown) => void]
  ) {
    try {
      await answer(server, request, response);
    } catch (error) {
      next(error);
    }
  }

  return {
    name: 'kidoku-sandbox',
    apply: 'serve',
    async config() {
      address = await startLine(chats);
    },
    resolveId: (id) => (id === HOOK ? `\0${HOOK}` : undefined),
    load: (id) => (id === `\0${HOOK}` ? createHook(address) : undefined),
    transform(code, id) {
      const isWorker = this.environment.name !== 'client';

      return isWorker && isCode(id) && !id.includes('/node_modules/')
        ? { code: `import '${HOOK}';${code}`, map: null }
        : undefined;
    },
    configureServer(server) {
      const printUrls = server.printUrls.bind(server);
      server.printUrls = () => {
        printUrls();
        server.config.logger.info(
          `  ➜  Sandbox: ${new URL('/sandbox', server.resolvedUrls?.local[0]).href}`,
        );
      };
      server.middlewares.use('/sandbox', (request, response, next) => {
        void handle(server, request, response, next);
      });
    },
  };
}
