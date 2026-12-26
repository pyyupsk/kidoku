import type { webhook } from '@line/bot-sdk';
import { DurableObject, exports } from 'cloudflare:workers';
import type { Handler } from 'hono';

import { isSigned, reply } from './line';
import { createMatcher, type Params } from './pattern';

type Keys = { LINE_CHANNEL_ACCESS_TOKEN: string; LINE_CHANNEL_SECRET: string };

type TextEvent = webhook.MessageEvent & {
  message: webhook.TextMessageContent;
  replyToken: string;
};

type TextHandler<B, P> = (context: {
  env: B;
  event: TextEvent;
  params: P;
}) => string | Promise<string>;

type Answer<B> = string | TextHandler<B, Record<string, string>>;

type Route<B> = { match: ReturnType<typeof createMatcher>; answer: Answer<B> };

type InboxObject<B> = DurableObject<B> & { receive(event: TextEvent): Promise<void> };

// LINE sends no reply token when another module of the account answers the chat.
function isText(event: webhook.Event): event is TextEvent {
  return event.type === 'message' && event.message.type === 'text' && Boolean(event.replyToken);
}

function readChat({ source, webhookEventId }: TextEvent) {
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

  text(answer: TextHandler<B, unknown>): this;
  text<P extends string>(pattern: P, answer: string | TextHandler<B, Params<P>>): this;
  text(...args: [answer: Answer<B>] | [pattern: string, answer: Answer<B>]) {
    const [pattern, answer] = args.length === 1 ? [null, args[0]] : args;

    this.#routes.push({ match: pattern === null ? () => ({}) : createMatcher(pattern), answer });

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
      events.filter(isText).map((event) => Inbox.getByName(readChat(event)).receive(event)),
    );

    return c.body(null, 200);
  };

  inbox = this.#createInbox();

  async #answer(event: TextEvent, env: B) {
    for (const { match, answer } of this.#routes) {
      const params = match(event.message.text);

      if (params) {
        return typeof answer === 'string' ? answer : answer({ env, event, params });
      }
    }

    return null;
  }

  #createInbox(): new (ctx: DurableObjectState, env: B) => InboxObject<B> {
    const answer = async (event: TextEvent, env: B) => {
      const text = await this.#answer(event, env);

      if (text) {
        await reply(env.LINE_CHANNEL_ACCESS_TOKEN, {
          replyToken: event.replyToken,
          messages: [{ type: 'text', text }],
        });
      }
    };

    return class extends DurableObject<B> {
      async receive(event: TextEvent) {
        // One batch, so a stored message always has an alarm.
        await Promise.all([
          this.ctx.storage.put(event.webhookEventId, event),
          this.ctx.storage.setAlarm(Date.now()),
        ]);
      }

      override async alarm() {
        const errors: unknown[] = [];

        // One at a time, so answers keep the order of the messages.
        for (const [id, event] of await this.ctx.storage.list<TextEvent>()) {
          try {
            // oxlint-disable-next-line no-await-in-loop
            await answer(event, this.env);
            // oxlint-disable-next-line no-await-in-loop
            await this.ctx.storage.delete(id);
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
