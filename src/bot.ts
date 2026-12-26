import type { messagingApi, webhook } from '@line/bot-sdk';
import { exports } from 'cloudflare:workers';
import type { Handler } from 'hono';

import {
  type AnyEvent,
  canAnswer,
  type Events,
  type MessageKind,
  readChat,
  readInput,
} from './event';
import { createInbox, type InboxObject } from './inbox';
import { isSigned } from './line';
import { type Matcher, matchPath, matchText, type Params } from './pattern';

export { buttons, choices, image } from './message';

type Keys = { LINE_CHANNEL_ACCESS_TOKEN: string; LINE_CHANNEL_SECRET: string };

type Message = string | messagingApi.Message;

type Answer = Message | Message[] | null;

type Respond<B, E, P> = (context: { env: B; event: E; params: P }) => Answer | Promise<Answer>;

type Args<B, E, P = string> =
  | [answer: Respond<B, E, unknown>]
  | [pattern: P, answer: Answer | Respond<B, E, Record<string, string>>];

type Context<B> = { env: B; event: AnyEvent; params: Record<string, string> };

type Middleware<B> = (context: Context<B>, next: () => Promise<Answer>) => Answer | Promise<Answer>;

type Route<B> = {
  kind: keyof Events;
  match: Matcher;
  middleware: Middleware<B>[];
  answer: Answer | ((context: Context<B>) => Answer | Promise<Answer>);
};

export class Bot<B extends Keys = Keys> {
  readonly #routes: Route<B>[] = [];
  readonly #middleware: Middleware<B>[] = [];
  readonly inbox: ReturnType<typeof createInbox<B>>;

  // A push costs message quota, so it goes out only when the free reply is too late.
  constructor({ push = true }: { push?: boolean } = {}) {
    this.inbox = createInbox<B>((event, env) => this.#createMessages(event, env), { push });
  }

  use(middleware: Middleware<B>) {
    this.#middleware.push(middleware);

    return this;
  }

  route(bot: Bot<B>) {
    for (const route of bot.#routes) {
      this.#routes.push({ ...route, middleware: [...this.#middleware, ...route.middleware] });
    }

    return this;
  }

  text(answer: Respond<B, Events['text'], unknown>): this;
  text<P extends string>(pattern: P, answer: Answer | Respond<B, Events['text'], Params<P>>): this;
  text(
    pattern: RegExp,
    answer: Answer | Respond<B, Events['text'], Partial<Record<string, string>>>,
  ): this;
  text(...args: Args<B, Events['text'], string | RegExp>) {
    return this.#add('text', matchText, args);
  }

  postback(answer: Respond<B, Events['postback'], unknown>): this;
  postback<P extends string>(
    pattern: P,
    answer: Answer | Respond<B, Events['postback'], Params<P>>,
  ): this;
  postback(...args: Args<B, Events['postback']>) {
    return this.#add('postback', matchPath, args);
  }

  follow(answer: Answer | Respond<B, Events['follow'], unknown>) {
    return this.#add('follow', matchText, ['', answer]);
  }

  on<K extends Exclude<MessageKind, 'text'>>(
    kind: K,
    answer: Answer | Respond<B, Events[K], unknown>,
  ) {
    return this.#add(kind, matchText, ['', answer]);
  }

  #add<K extends keyof Events, P>(
    kind: K,
    createMatcher: (pattern: P) => Matcher,
    args: Args<B, Events[K], P>,
  ) {
    const [match, answer] =
      args.length === 1 ? [() => ({}), args[0]] : [createMatcher(args[0]), args[1]];

    // The kind of a route decides which events reach its answer.
    this.#routes.push({
      kind,
      match,
      middleware: [...this.#middleware],
      answer: answer as Route<B>['answer'],
    });

    return this;
  }

  webhook: Handler<{ Bindings: B }> = async (c) => {
    const body = await c.req.text();
    const signature = c.req.header('x-line-signature') ?? '';

    if (!(await isSigned(body, c.env.LINE_CHANNEL_SECRET, signature))) {
      return c.text('Invalid signature', 401);
    }

    const { events }: webhook.CallbackRequest = JSON.parse(body);
    const { Inbox } = exports as unknown as { Inbox: DurableObjectNamespace<InboxObject<B>> };

    await Promise.all(
      events.filter(canAnswer).map((event) => Inbox.getByName(readChat(event)).receive(event)),
    );

    return c.body(null, 200);
  };

  async #answer(event: AnyEvent, env: B) {
    const received = readInput(event);

    for (const { kind, match, middleware, answer } of this.#routes) {
      const params = kind === received?.kind ? match(received.input) : null;

      if (params) {
        const context = { env, event, params };
        const run = middleware.reduceRight<() => Promise<Answer>>(
          (next, layer) => async () => layer(context, next),
          async () => (typeof answer === 'function' ? answer(context) : answer),
        );

        return run();
      }
    }

    return null;
  }

  async #createMessages(event: AnyEvent, env: B) {
    return [await this.#answer(event, env)]
      .flat()
      .filter((message): message is Message => Boolean(message))
      .map((message) =>
        typeof message === 'string' ? { type: 'text' as const, text: message } : message,
      );
  }
}
