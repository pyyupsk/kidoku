import type { messagingApi, webhook } from '@line/bot-sdk';
import { exports } from 'cloudflare:workers';
import type { Handler } from 'hono';

import { createChat, readValue } from '#lib/chat';
import { createInbox, type CreateWork, findInbox, type Step, type Work } from '#lib/inbox';
import { type Keys, tryPush } from '#lib/line';
import {
  type AnyEvent,
  canAnswer,
  type Events,
  type MessageKind,
  readChat,
  readInput,
} from '#utils/event';
import { matchAll, type Matcher, matchPath, matchText, type Params } from '#utils/pattern';
import { isSigned } from '#utils/signature';

import type { Action } from './action';

export { action } from './action';
export { buttons, choices, image } from './message';

type Bubbles = { 0?: messagingApi.FlexBubble; 12?: 'LINE takes 12 bubbles at most' };

/** A Flex Message, for a card that you write in its own function or file. */
export type FlexMessage = messagingApi.FlexMessage & { contents: { contents?: Bubbles } };

type Message = string | Exclude<messagingApi.Message, { type: 'flex' }> | FlexMessage;

// The keys make TypeScript count the items of a written list, and key 5 is the error it shows.
type Messages = Message[] & { 0?: Message; 5?: 'LINE takes five messages at most' };

type Answer = Message | Messages | null;

type Chat = {
  /** The id of the user, the group or the room. */
  readonly id: string;
  /** Reads a value, or `undefined` when there is none or its time ended. */
  get<T>(name: string): Promise<T | undefined>;
  /** Remembers a value for some minutes. */
  set(name: string, value: unknown, options: { minutes: number }): Promise<void>;
  /** Forgets a value. */
  delete(name: string): Promise<void>;
};

type Tools = {
  /**
   * The memory of this chat. A group has one memory for all its members.
   * kidoku saves the changes together with the answer, so a handler that fails changes nothing.
   */
  chat: Chat;
  /** Opens the memory of another chat. Its changes are saved at once. */
  openChat: (id: string) => Chat;
  /**
   * Sends a message to another chat after the answer, for example to a group of your staff.
   * `to` is the id of a user, a group or a room. A push counts toward your message quota.
   */
  push: (to: string, message: Exclude<Answer, null>) => void;
  /**
   * Sends a message to another chat at once, before the answer. It returns `false` when LINE refuses
   * it, for example for a wrong id or an empty quota, so that you can answer something else. It goes
   * out once, even when the handler runs again. Do not call it in a `step`.
   */
  pushNow: (to: string, message: Exclude<Answer, null>) => Promise<boolean>;
  /**
   * Runs `run` and saves its result at once. If the handler fails later and runs again, it gets the
   * saved result and `run` does not run again. Use a different name for each step of a handler.
   * A step that takes more than 2 minutes can run again.
   * Do not call `push` or `chat.set` in `run`, because the next run would skip them.
   */
  step: Step;
};

/** What a handler gets. */
export type Context<B, E = AnyEvent, P = Record<string, string>> = {
  env: B;
  event: E;
  params: P;
} & Tools;

/** Runs around the routes of a bot, for every event, even when no route matches. */
export type Plugin<B = Keys> = {
  /** Returns the answer. `next` runs the next plugin, and then the routes. */
  onEvent: (
    context: Omit<Context<B>, 'params'>,
    next: () => Promise<Answer>,
  ) => Answer | Promise<Answer>;
};

type Respond<B, E, P> = (context: Context<B, E, P>) => Answer | Promise<Answer>;

type Args<B, E, P> =
  | [answer: Respond<B, E, unknown>]
  | [pattern: P, answer: Answer | Respond<B, E, Record<string, string>>];

type Middleware<B> = (context: Context<B>, next: () => Promise<Answer>) => Answer | Promise<Answer>;

type Route<B> = {
  kind: keyof Events;
  match: Matcher;
  middleware: Middleware<B>[];
  answer: Answer | ((context: Context<B>) => Answer | Promise<Answer>);
};

function toMessages(answer: Answer) {
  return [answer]
    .flat()
    .filter((message): message is Message => Boolean(message))
    .map((message) =>
      typeof message === 'string' ? { type: 'text' as const, text: message } : message,
    );
}

/**
 * A LINE bot. The first route that matches a message gives the answer.
 *
 * @example
 * ```ts
 * const bot = new Bot<Env>()
 *   .text('ping', 'pong')
 *   .text(({ event }) => `You said: ${event.message.text}`);
 *
 * app.post('/webhook', bot.webhook);
 *
 * export const Inbox = bot.inbox;
 * ```
 */
export class Bot<B extends Keys = Keys> {
  readonly #routes: Route<B>[] = [];
  readonly #middleware: Middleware<B>[] = [];
  readonly #plugins: Plugin<B>[];

  /** The Durable Object class that stores messages. Export it from the Worker as `Inbox`. */
  readonly inbox: ReturnType<typeof createInbox<B>>;

  /**
   * Creates a bot without routes.
   *
   * @param options - The settings of the bot.
   * @param options.push - Set it to `false` to drop an answer that is too late for the free reply.
   * Otherwise kidoku sends it as a push message, which counts toward your message quota.
   * @param options.plugins - Run around the routes. The first plugin is the outermost.
   */
  constructor({ push = true, plugins = [] }: { push?: boolean; plugins?: Plugin<B>[] } = {}) {
    this.#plugins = plugins;
    this.inbox = createInbox<B>((...args) => this.#createWork(...args), { push });
  }

  /** Runs `middleware` before each route that you add after it, when that route matches. */
  use(middleware: Middleware<B>): this {
    this.#middleware.push(middleware);

    return this;
  }

  /** Adds the routes that `bot` has now, together with their middleware, but not its plugins. */
  route(bot: Bot<B>): this {
    for (const route of bot.#routes) {
      this.#routes.push({ ...route, middleware: [...this.#middleware, ...route.middleware] });
    }

    return this;
  }

  /** Answers every text message. */
  text(answer: Respond<B, Events['text'], unknown>): this;
  /** Answers a text that matches a regex. Its named groups are in `params`. */
  text(
    pattern: RegExp,
    answer: Answer | Respond<B, Events['text'], Partial<Record<string, string>>>,
  ): this;
  /** Answers a text that matches all of `pattern`, in upper or lower case. `:name` can have spaces. */
  text<P extends string>(pattern: P, answer: Answer | Respond<B, Events['text'], Params<P>>): this;
  text(...args: Args<B, Events['text'], string | RegExp>): this {
    return args.length === 1
      ? this.#add('text', matchAll, args[0])
      : this.#add('text', matchText(args[0]), args[1]);
  }

  /** Answers every tap on a button that sends data. */
  postback(answer: Respond<B, Events['postback'], unknown>): this;
  /** Answers a tap whose data matches an `action()` or a pattern such as `'size/:size'`. */
  postback<P extends string>(
    pattern: P | Action<P>,
    answer: Answer | Respond<B, Events['postback'], Params<P>>,
  ): this;
  postback(...args: Args<B, Events['postback'], string | { pattern: string }>): this {
    if (args.length === 1) {
      return this.#add('postback', matchAll, args[0]);
    }

    const [target, answer] = args;
    const pattern = typeof target === 'string' ? target : target.pattern;

    return this.#add('postback', matchPath(pattern), answer);
  }

  /** Answers a new friend, or one who unblocked the account. */
  follow(answer: Answer | Respond<B, Events['follow'], unknown>): this {
    return this.#add('follow', matchAll, answer);
  }

  /** Answers a message that is not text, such as a `sticker` or an `image`. */
  on<K extends Exclude<MessageKind, 'text'>>(
    kind: K,
    answer: Answer | Respond<B, Events[K], unknown>,
  ): this {
    return this.#add(kind, matchAll, answer);
  }

  #add<K extends keyof Events>(
    kind: K,
    match: Matcher,
    answer: Answer | Respond<B, Events[K], Record<string, string>>,
  ) {
    this.#routes.push({
      kind,
      match,
      middleware: [...this.#middleware],
      answer: answer as Route<B>['answer'], // #answer() compares the kind first
    });

    return this;
  }

  /** The Hono handler for the webhook. It stores the messages before it answers LINE. */
  webhook: Handler<{ Bindings: B }> = async (c) => {
    const secret = c.env.LINE_CHANNEL_SECRET;

    // Everyone knows the sample value. Only @kidoku/sandbox sets `kidokuSandbox`, and never online.
    if (!secret || (secret === 'sandbox' && !('kidokuSandbox' in globalThis))) {
      console.error(
        'kidoku: LINE_CHANNEL_SECRET is empty or still "sandbox". Copy the channel secret from the LINE Developers Console.',
      );

      return c.text('The bot has no channel secret', 500);
    }

    const body = await c.req.text();
    const signature = c.req.header('x-line-signature') ?? '';

    if (!(await isSigned(body, secret, signature))) {
      return c.text('Invalid signature', 401);
    }

    const { events }: webhook.CallbackRequest = JSON.parse(body);
    const inboxes = findInbox<B>(exports);

    await Promise.all(
      events.filter(canAnswer).map((event) => inboxes.getByName(readChat(event)).receive(event)),
    );

    return c.body(null, 200);
  };

  async #answer(event: AnyEvent, env: B, tools: Tools) {
    const received = readInput(event);

    for (const { kind, match, middleware, answer } of this.#routes) {
      const params = kind === received?.kind ? match(received.input) : null;

      if (params) {
        const context = { ...tools, env, event, params };
        const run = middleware.reduceRight<() => Promise<Answer>>(
          (next, layer) => async () => layer(context, next),
          async () => (typeof answer === 'function' ? answer(context) : answer),
        );

        return run();
      }
    }

    return null;
  }

  async #createWork(...[event, env, { readNote, step }]: Parameters<CreateWork<B>>): Promise<Work> {
    const pushes: Work['pushes'] = [];
    const notes: Work['notes'] = new Map();
    const chat = createChat(readChat(event), {
      readNote: (name) =>
        notes.has(name) ? Promise.resolve(readValue(notes.get(name))) : readNote(name),
      writeNote: (name, note) => {
        notes.set(name, note);

        return Promise.resolve();
      },
    });
    const sent = new Map<string, number>();
    const tools: Tools = {
      chat,
      step,
      openChat: (id) =>
        id === chat.id ? chat : createChat(id, findInbox<B>(exports).getByName(id)),
      push: (to, message) => {
        pushes.push({ to, messages: toMessages(message) });
      },
      pushNow: async (to, message) => {
        // Counted for each chat, because a later run can send to other chats.
        const count = sent.get(to) ?? 0;
        sent.set(to, count + 1);
        const name = `kidoku:push:${to}:${count}`;
        // Saved first, so LINE knows the push again when the Worker stops after it.
        const retryKey = await step(`${name}:key`, () => crypto.randomUUID());

        return step(name, () =>
          tryPush(env.LINE_CHANNEL_ACCESS_TOKEN, { to, messages: toMessages(message) }, retryKey),
        );
      },
    };
    const run = this.#plugins.reduceRight<() => Promise<Answer>>(
      (next, plugin) => async () => plugin.onEvent({ ...tools, env, event }, next),
      () => this.#answer(event, env, tools),
    );

    return { messages: toMessages(await run()), pushes, notes };
  }
}
