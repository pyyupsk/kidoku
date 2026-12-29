import {
  applyEdits,
  type Card,
  type CardMessage,
  type Edit,
  listNames,
} from '@repo/packages/sandbox/src/shared/card.ts';
import {
  type Action,
  type Content,
  type Place,
  readMessage,
  readTap,
  type Sticker,
} from '@repo/packages/sandbox/src/shared/message.ts';
import type { Problem } from '@repo/packages/sandbox/src/shared/problem.ts';

import { createLine, type Entry } from '#lib/line.ts';
import orderCard from '#lib/order-card.json';

type Body = {
  chat: string;
  text?: string;
  action?: Action;
  message?: Sticker | Place;
  problem: Problem;
  edits: Edit[];
};

const CUSTOMER = `U${'0'.repeat(32)}`;
const GROUP = `C${'0'.repeat(31)}1`;

// The page of the real sandbox runs here without `cf dev`, so this answers in place of its server.
export function startSandbox() {
  const page = new EventTarget();
  let card = orderCard as Card & { message: CardMessage };
  let isUsed = false;

  const emit = ({ name, data }: Entry | { name: string; data: unknown }) =>
    page.dispatchEvent(new MessageEvent(name, { data: JSON.stringify(data) }));

  const line = createLine(() => card.message, emit);

  async function start() {
    page.dispatchEvent(new Event('open'));
    emit({ name: 'people', data: { customer: CUSTOMER, group: GROUP } });
    emit({ name: 'cards', data: [card] });
    await line.receive(CUSTOMER, { type: 'follow', isUnblocked: false });

    for (const text of ['ping', 'order tea']) {
      // oxlint-disable-next-line no-await-in-loop -- a chat has an order
      await send(CUSTOMER, { type: 'message', text });
    }

    emit({ name: 'ready', data: {} });
  }

  async function send(chat: string, action: Action) {
    const tap = readTap(action);

    if (tap) {
      if (tap.shown) {
        line.add({ chat, from: 'user', text: tap.shown });
      }

      await line.receive(chat, tap.content);
    }
  }

  async function show(chat: string, message: Parameters<typeof readMessage>[0], content: Content) {
    line.add({ chat, from: 'user', ...readMessage(message) });
    await line.receive(chat, content);
  }

  function save(edits: Edit[]) {
    const message = applyEdits(card.message, edits);
    const values = [...new Set([...(card.values ?? []), ...listNames(message)])];
    card = { ...card, message, values, version: crypto.randomUUID() };

    return card;
  }

  function take(path: string, body: Body) {
    const { chat, text = '', action, message, problem, edits } = body;

    switch (path) {
      case '/sandbox/messages':
        if (message) {
          void show(chat, message, message);
        } else {
          void send(chat, action ?? { type: 'message', text });
        }

        break;
      case '/sandbox/follow':
        void line.receive(CUSTOMER, { type: 'follow', isUnblocked: true });
        break;
      case '/sandbox/problem':
        line.setProblem(problem);
        break;
      case '/sandbox/cards':
        return Response.json(save(edits));
      default:
        return Response.json(
          { message: 'This sample has one card. Make more in your own project.' },
          { status: 400 },
        );
    }

    return new Response(null, { status: 204 });
  }

  window.EventSource = class {
    addEventListener = page.addEventListener.bind(page);
    close = () => undefined;

    constructor() {
      queueMicrotask(() => void start());
    }
  } as unknown as typeof EventSource;

  window.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);

    if (url.pathname !== '/sandbox/images') {
      return take(url.pathname, (await request.json()) as Body);
    }

    const link = URL.createObjectURL(await request.blob());
    const message = { type: 'image', previewImageUrl: link, originalContentUrl: link };
    void show(url.searchParams.get('chat') ?? CUSTOMER, message, { type: 'image', id: link });

    return new Response(null, { status: 204 });
  };

  // The card editor does both when it opens, and that would scroll the website to it.
  for (const name of ['focus', 'scrollIntoView'] as const) {
    const run = HTMLElement.prototype[name];

    Reflect.set(HTMLElement.prototype, name, function (this: HTMLElement, options?: object) {
      if (isUsed) {
        run.call(this, options);
      }
    });
  }

  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, () => (isUsed = true), { capture: true, once: true });
  }

  // An edit that is not saved here is no reason to stop a person who leaves the website.
  window.addEventListener('beforeunload', (event) => event.stopImmediatePropagation());
}
