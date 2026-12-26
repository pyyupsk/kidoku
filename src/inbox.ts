import type { messagingApi } from '@line/bot-sdk';
import { DurableObject } from 'cloudflare:workers';

import type { AnyEvent } from './event';
import { reply } from './line';

type Keys = { LINE_CHANNEL_ACCESS_TOKEN: string };

export type InboxObject<B> = DurableObject<B> & { receive(event: AnyEvent): Promise<void> };

export function createInbox<B extends Keys>(
  createMessages: (event: AnyEvent, env: B) => Promise<messagingApi.Message[]>,
): new (ctx: DurableObjectState, env: B) => InboxObject<B> {
  return class extends DurableObject<B> {
    async #respond(event: AnyEvent) {
      const messages = await createMessages(event, this.env);

      if (messages.length > 0) {
        await reply(this.env.LINE_CHANNEL_ACCESS_TOKEN, { replyToken: event.replyToken, messages });
      }
    }

    async receive(event: AnyEvent) {
      const todo = `todo:${event.webhookEventId}`;
      const known = await this.ctx.storage.get([todo, `done:${event.webhookEventId}`]);

      if (known.size > 0) {
        return;
      }

      // One batch, so a stored message always has an alarm.
      await Promise.all([this.ctx.storage.put(todo, event), this.ctx.storage.setAlarm(Date.now())]);
    }

    override async alarm() {
      const errors: unknown[] = [];

      // One at a time, so answers keep the order of the messages.
      for (const [todo, event] of await this.ctx.storage.list<AnyEvent>({ prefix: 'todo:' })) {
        try {
          // oxlint-disable-next-line no-await-in-loop
          await this.#respond(event);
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
