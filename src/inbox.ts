import type { messagingApi } from '@line/bot-sdk';
import { DurableObject } from 'cloudflare:workers';

import type { AnyEvent } from './event';
import { LineError, reply } from './line';

type Keys = { LINE_CHANNEL_ACCESS_TOKEN: string };

type Todo = { event: AnyEvent; messages?: messagingApi.Message[]; tries: number };

export type InboxObject<B> = DurableObject<B> & { receive(event: AnyEvent): Promise<void> };

// Each wait is twice the last one, so the last try comes about 18 hours after the first.
const MAX_TRIES = 17;

export function createInbox<B extends Keys>(
  createMessages: (event: AnyEvent, env: B) => Promise<messagingApi.Message[]>,
): new (ctx: DurableObjectState, env: B) => InboxObject<B> {
  return class extends DurableObject<B> {
    async receive(event: AnyEvent) {
      const key = `todo:${event.webhookEventId}`;
      const known = await this.ctx.storage.get([key, `done:${event.webhookEventId}`]);

      if (known.size > 0) {
        return;
      }

      // One batch, so a stored message always has an alarm.
      await Promise.all([
        this.ctx.storage.put<Todo>(key, { event, tries: 0 }),
        this.ctx.storage.setAlarm(Date.now()),
      ]);
    }

    override async alarm() {
      const waits: number[] = [];

      // One at a time, so answers keep the order of the messages.
      for (const [key, todo] of await this.ctx.storage.list<Todo>({ prefix: 'todo:' })) {
        // oxlint-disable-next-line no-await-in-loop
        const wait = await this.#settle(key, todo);

        if (wait !== null) {
          waits.push(wait);
        }
      }

      // A message that came in during this run has set an earlier alarm.
      if (waits.length > 0 && (await this.ctx.storage.getAlarm()) === null) {
        await this.ctx.storage.setAlarm(Date.now() + Math.min(...waits));
      }
    }

    // Returns how long to wait before the next try, or null when there is none.
    async #settle(key: string, todo: Todo) {
      const { event } = todo;
      const tries = todo.tries + 1;
      let { messages } = todo;

      try {
        if (!messages) {
          messages = await createMessages(event, this.env);
          await this.ctx.storage.put<Todo>(key, { ...todo, messages });
        }

        if (messages.length > 0) {
          await reply(this.env.LINE_CHANNEL_ACCESS_TOKEN, {
            replyToken: event.replyToken,
            messages,
          });
        }
      } catch (error) {
        const refused = error instanceof LineError && error.status === 400;
        console.error(`kidoku: try ${tries} to answer ${event.webhookEventId} failed.`, error);

        if (!refused && tries < MAX_TRIES) {
          await this.ctx.storage.put<Todo>(key, { event, messages, tries });

          return 1000 * 2 ** todo.tries;
        }
      }

      await Promise.all([
        this.ctx.storage.delete(key),
        this.ctx.storage.put(`done:${event.webhookEventId}`, Date.now()),
      ]);

      return null;
    }
  };
}
