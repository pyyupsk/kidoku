import type { messagingApi } from '@line/bot-sdk';
import { DurableObject } from 'cloudflare:workers';

import type { AnyEvent } from '#utils/event';

import { isRefused, type Keys, type SavedAnswer, sendAnswer } from './line';

type Todo = {
  event: AnyEvent;
  answer?: SavedAnswer;
  tries: number;
  nextTry: number;
  crashed?: boolean;
};

type InboxObject<B> = DurableObject<B> & { receive(event: AnyEvent): Promise<void> };

const MAX_TRIES = 17; // about 18 hours

// LINE can repeat an event, so its id stays for a day.
const DAY = 24 * 60 * 60 * 1000;

function timeAfter(tries: number) {
  return Date.now() + 1000 * 2 ** (tries - 1);
}

export function findInbox<B>(workerExports: object) {
  const { Inbox } = workerExports as { Inbox?: DurableObjectNamespace<InboxObject<B>> };

  // Without the entry in the config, Inbox is a plain class.
  if (typeof Inbox?.getByName !== 'function') {
    throw new Error(
      'kidoku: the Worker has no Inbox. Add `export const Inbox = bot.inbox;` to its main file, and add Inbox to `exports` in cloudflare.config.ts.',
    );
  }

  return Inbox;
}

export function createInbox<B extends Keys>(
  createMessages: (event: AnyEvent, env: B) => Promise<messagingApi.Message[]>,
  options: { push: boolean },
): new (ctx: DurableObjectState, env: B) => InboxObject<B> {
  return class extends DurableObject<B> {
    async receive(event: AnyEvent) {
      // LINE makes the id a ULID, so storage lists the messages in time order.
      const key = `todo:${event.webhookEventId}`;
      const known = await this.ctx.storage.get([key, `done:${event.webhookEventId}`]);

      if (known.size > 0) {
        return;
      }

      const now = Date.now();

      // Durable Objects save writes that start together as one, so a message always has an alarm.
      await Promise.all([
        this.ctx.storage.put<Todo>(key, { event, tries: 0, nextTry: now }),
        this.ctx.storage.setAlarm(now),
      ]);
    }

    override async alarm() {
      const stored = await this.ctx.storage.list<Todo>({ prefix: 'todo:' });
      const todos = [...stored].filter(([, { nextTry }]) => nextTry <= Date.now());

      todos.sort(([, a], [, b]) => Number(a.crashed ?? false) - Number(b.crashed ?? false));

      // Set first, because a stopped Worker cannot set it.
      await this.ctx.storage.setAlarm(timeAfter(1));

      for (const [key, todo] of todos) {
        // oxlint-disable-next-line no-await-in-loop -- answers keep the order of the messages
        await this.#settle(key, todo);
      }

      await this.#forget();
      await this.#schedule();
    }

    async #forget() {
      const done = await this.ctx.storage.list<number>({ prefix: 'done:' });
      const old = [...done].filter(([, time]) => time <= Date.now() - DAY);

      await Promise.all(old.map(([key]) => this.ctx.storage.delete(key)));
    }

    async #schedule() {
      const todos = await this.ctx.storage.list<Todo>({ prefix: 'todo:' });
      const done = await this.ctx.storage.list<number>({ prefix: 'done:' });
      const times = [
        ...[...todos.values()].map(({ nextTry }) => nextTry),
        ...[...done.values()].map((time) => time + DAY),
      ];

      if (times.length > 0) {
        await this.ctx.storage.setAlarm(Math.min(...times));
      } else {
        // Before compatibility date 2026-02-24, deleteAll() keeps the alarm.
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
      }
    }

    async #settle(key: string, { event, answer: saved, tries: failed }: Todo) {
      const tries = failed + 1;
      let answer = saved;

      try {
        if (tries > MAX_TRIES) {
          throw new Error('No tries left');
        }

        const nextTry = timeAfter(tries);
        await this.ctx.storage.put<Todo>(key, { event, answer, tries, nextTry, crashed: true });

        if (!answer) {
          const messages = await createMessages(event, this.env);
          answer = { messages, retryKey: crypto.randomUUID() };
          await this.ctx.storage.put<Todo>(key, { event, answer, tries, nextTry, crashed: true });
        }

        if (answer.messages.length > 0) {
          await sendAnswer(this.env.LINE_CHANNEL_ACCESS_TOKEN, event, answer, {
            isRetry: tries > 1,
            push: options.push,
          });
        }
      } catch (error) {
        console.error(`kidoku: try ${tries} to answer ${event.webhookEventId} failed.`, error);

        if (!isRefused(error) && tries <= MAX_TRIES) {
          await this.ctx.storage.put<Todo>(key, {
            event,
            answer,
            tries,
            nextTry: timeAfter(tries),
          });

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
