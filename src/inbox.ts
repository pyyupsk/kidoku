import type { messagingApi } from '@line/bot-sdk';
import { DurableObject } from 'cloudflare:workers';

import type { AnyEvent } from './event';
import { LineError, reply } from './line';

type Keys = { LINE_CHANNEL_ACCESS_TOKEN: string };

type Todo = {
  event: AnyEvent;
  messages?: messagingApi.Message[];
  tries: number;
  crashed?: boolean;
};

export type InboxObject<B> = DurableObject<B> & { receive(event: AnyEvent): Promise<void> };

// Each wait is twice the last one, so the last try comes about 18 hours after the first.
const MAX_TRIES = 17;

function waitAfter(tries: number) {
  return tries === 0 ? 0 : 1000 * 2 ** (tries - 1);
}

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
      const todos = [...(await this.ctx.storage.list<Todo>({ prefix: 'todo:' }))];

      // A message that stopped the Worker goes last, so it cannot hold back the others.
      todos.sort(([, a], [, b]) => Number(a.crashed ?? false) - Number(b.crashed ?? false));

      // Set before the work starts, because a stopped Worker cannot set it.
      await this.#schedule(1);

      for (const [key, todo] of todos) {
        // oxlint-disable-next-line no-await-in-loop -- answers keep the order of the messages
        await this.#settle(key, todo);
      }

      await this.#schedule(0);
    }

    async #schedule(extraTries: number) {
      const todos = await this.ctx.storage.list<Todo>({ prefix: 'todo:' });
      const waits = [...todos.values()].map(({ tries }) => waitAfter(tries + extraTries));

      await (waits.length > 0
        ? this.ctx.storage.setAlarm(Date.now() + Math.min(...waits))
        : this.ctx.storage.deleteAlarm());
    }

    async #settle(key: string, { event, messages: saved, tries: failed }: Todo) {
      const tries = failed + 1;
      let messages = saved;

      try {
        if (tries > MAX_TRIES) {
          throw new Error('No tries left');
        }

        await this.ctx.storage.put<Todo>(key, { event, messages, tries, crashed: true });

        if (!messages) {
          messages = await createMessages(event, this.env);
          await this.ctx.storage.put<Todo>(key, { event, messages, tries, crashed: true });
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

        if (!refused && tries <= MAX_TRIES) {
          await this.ctx.storage.put<Todo>(key, { event, messages, tries });

          return;
        }
      }

      await Promise.all([
        this.ctx.storage.delete(key),
        this.ctx.storage.put(`done:${event.webhookEventId}`, Date.now()),
      ]);
    }
  };
}
