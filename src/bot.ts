import type { messagingApi, webhook } from '@line/bot-sdk';
import { DurableObject, exports } from 'cloudflare:workers';
import type { Handler } from 'hono';

import { isSigned, reply } from './line';
import { type Matcher, matchPath, matchText, type Params } from './pattern';

export { buttons, choices, image } from './message';

type Keys = { LINE_CHANNEL_ACCESS_TOKEN: string; LINE_CHANNEL_SECRET: string };

type MessageKind = webhook.MessageContent['type'];

type Events = {
  [K in MessageKind]: webhook.MessageEvent & {
    message: Extract<webhook.MessageContent, { type: K }>;
    replyToken: string;
  };
} & {
  postback: webhook.PostbackEvent & { replyToken: string };
  follow: webhook.FollowEvent;
};

type AnyEvent = Events[keyof Events];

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

type InboxObject<B> = DurableObject<B> & { receive(event: AnyEvent): Promise<void> };

function readInput(event: webhook.Event): { kind: keyof Events; input: string } | null {
  switch (event.type) {
    case 'message':
      return {
        kind: event.message.type,
        input: event.message.type === 'text' ? event.message.text : '',
      };
    case 'postback':
      return { kind: 'postback', input: event.postback.data };
    case 'follow':
      return { kind: 'follow', input: '' };
    default:
      return null;
  }
}

// LINE sends no reply token when another module of the account answers the chat.
function canAnswer(event: webhook.Event): event is AnyEvent {
  return readInput(event) !== null && 'replyToken' in event && Boolean(event.replyToken);
}

function readChat({ source, webhookEventId }: AnyEvent) {
  switch (source?.type) {
    case 'group':
      return source.groupId;
    case 'room':
      return source.roomId;
    default:
      return source?.userId ?? webhookEventId;
  }
}

export class Bot<B extends Keys = Keys> {
  readonly #routes: Route<B>[] = [];
  readonly #middleware: Middleware<B>[] = [];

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

  inbox = this.#createInbox();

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

  #createInbox(): new (ctx: DurableObjectState, env: B) => InboxObject<B> {
    const respond = async (event: AnyEvent, env: B) => {
      const messages = [await this.#answer(event, env)]
        .flat()
        .filter((message): message is Message => Boolean(message))
        .map((message) =>
          typeof message === 'string' ? { type: 'text' as const, text: message } : message,
        );

      if (messages.length > 0) {
        await reply(env.LINE_CHANNEL_ACCESS_TOKEN, { replyToken: event.replyToken, messages });
      }
    };

    return class extends DurableObject<B> {
      async receive(event: AnyEvent) {
        const todo = `todo:${event.webhookEventId}`;
        const known = await this.ctx.storage.get([todo, `done:${event.webhookEventId}`]);

        if (known.size > 0) {
          return;
        }

        // One batch, so a stored message always has an alarm.
        await Promise.all([
          this.ctx.storage.put(todo, event),
          this.ctx.storage.setAlarm(Date.now()),
        ]);
      }

      override async alarm() {
        const errors: unknown[] = [];

        // One at a time, so answers keep the order of the messages.
        for (const [todo, event] of await this.ctx.storage.list<AnyEvent>({ prefix: 'todo:' })) {
          try {
            // oxlint-disable-next-line no-await-in-loop
            await respond(event, this.env);
            // oxlint-disable-next-line no-await-in-loop
            await Promise.all([
              this.ctx.storage.delete(todo),
              this.ctx.storage.put(`done:${event.webhookEventId}`, Date.now()),
            ]);
          } catch (error) {
            errors.push(error);
          }
        }

        if (errors.length > 0) {
          throw new AggregateError(errors, 'Some LINE messages have no answer yet');
        }
      }
    };
  }
}
