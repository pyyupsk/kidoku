import {
  applyEdits,
  type Card,
  type CardMessage,
  listNames,
} from '@repo/packages/sandbox/src/shared/card.ts';
import { createChats } from '@repo/packages/sandbox/src/shared/chats.ts';
import { createPeople } from '@repo/packages/sandbox/src/shared/people.ts';
import type {
  Requests,
  SaveRequest,
  ServerEvent,
} from '@repo/packages/sandbox/src/shared/protocol.ts';

import { createBot } from '#lib/line.ts';
import orderCard from '#lib/order-card.json';

type Posts = { [K in keyof Requests]: (body: Requests[K]) => object | undefined };

const CUSTOMER = `U${'0'.repeat(32)}`;
const GROUP = `C${'0'.repeat(31)}1`;

// The page of the real sandbox runs here without `cf dev`, so this answers in place of its server.
export function startSandbox() {
  const page = new EventTarget();
  let card = orderCard as Card & { message: CardMessage };
  let isUsed = false;

  const emit = ({ name, data }: ServerEvent) =>
    page.dispatchEvent(new MessageEvent(name, { data: JSON.stringify(data) }));

  const chats = createChats();
  const bot = createBot(chats, () => card.message);
  const people = createPeople(chats, bot.receive);

  chats.watch(emit);

  async function start() {
    page.dispatchEvent(new Event('open'));
    emit({ name: 'people', data: { customer: CUSTOMER, group: GROUP } });
    emit({ name: 'cards', data: [card] });
    await people.follow(CUSTOMER);
    await bot.finish();

    for (const text of ['ping', 'order tea']) {
      // oxlint-disable-next-line no-await-in-loop -- a chat has an order
      await people.send(CUSTOMER, { text });
      // oxlint-disable-next-line no-await-in-loop -- a chat has an order
      await bot.finish();
    }

    emit({ name: 'ready', data: {} });
  }

  function save({ edits }: SaveRequest) {
    const message = applyEdits(card.message, edits);
    const values = [...new Set([...(card.values ?? []), ...listNames(message)])];
    card = { ...card, message, values, version: crypto.randomUUID() };

    return card;
  }

  const posts: Posts = {
    messages: ({ chat, ...sent }) => void people.send(chat, sent),
    follow: () => void people.follow(CUSTOMER),
    problem({ problem }) {
      chats.setProblem(problem);

      return undefined;
    },
    cards: save,
    'cards/new': () => {
      throw new Error('This sample has one card. Make more in your own project.');
    },
  };

  function take(name: string, body: unknown) {
    try {
      const saved = (posts[name as keyof Requests] as (body: unknown) => object | undefined)(body);

      return saved ? Response.json(saved) : new Response(null, { status: 204 });
    } catch (error) {
      return Response.json({ message: (error as Error).message }, { status: 400 });
    }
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
    const name = url.pathname.replace('/sandbox/', '');

    if (name !== 'images') {
      return take(name, await request.json());
    }

    const link = URL.createObjectURL(await request.blob());
    void people.sendImage(url.searchParams.get('chat') ?? CUSTOMER, link, link);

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
