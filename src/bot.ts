import type { webhook } from '@line/bot-sdk';
import { DurableObject, exports } from 'cloudflare:workers';
import type { Handler } from 'hono';

import { isSigned, reply } from './line';

type Keys = { LINE_CHANNEL_ACCESS_TOKEN: string; LINE_CHANNEL_SECRET: string };

type TextEvent = webhook.MessageEvent & {
  message: webhook.TextMessageContent;
  replyToken: string;
};

type TextHandler<B> = (context: { env: B; event: TextEvent }) => string | Promise<string>;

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
  #text?: TextHandler<B>;

  text(handler: TextHandler<B>) {
    this.#text ??= handler;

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

  #createInbox(): new (ctx: DurableObjectState, env: B) => InboxObject<B> {
    const answer = async (event: TextEvent, env: B) => {
      const text = await this.#text?.({ env, event });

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
        /* oxlint-disable no-await-in-loop */
        for (const [id, event] of await this.ctx.storage.list<TextEvent>()) {
          try {
            await answer(event, this.env);
            await this.ctx.storage.delete(id);
          } catch (error) {
            errors.push(error);
          }
        }
        /* oxlint-enable no-await-in-loop */

        if (errors.length > 0) {
          throw new AggregateError(errors, 'Some LINE messages have no answer yet');
        }
      }
    };
  }
}
