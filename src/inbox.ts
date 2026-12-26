import type { messagingApi } from '@line/bot-sdk';
import { DurableObject } from 'cloudflare:workers';

import { type AnyEvent, readChat } from './event';
import { LineError, push, reply } from './line';

type Keys = { LINE_CHANNEL_ACCESS_TOKEN: string };

type Todo = {
  event: AnyEvent;
  answer?: { messages: messagingApi.Message[]; retryKey: string };
  tries: number;
  crashed?: boolean;
};

export type InboxObject<B> = DurableObject<B> & { receive(event: AnyEvent): Promise<void> };

// Each wait is twice the last one, so the last try comes about 18 hours after the first.
const MAX_TRIES = 17;

// LINE promises that a reply token works for one minute.
const TOKEN_LIFE = 60_000;

// LINE can repeat an event, so its id stays for a day.
const DAY = 24 * 60 * 60 * 1000;

function waitAfter(tries: number) {
  return tries === 0 ? 0 : 1000 * 2 ** (tries - 1);
}

export function createInbox<B extends Keys>(
  createMessages: (event: AnyEvent, env: B) => Promise<messagingApi.Message[]>,
  options: { push: boolean },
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

      await this.#forget();
      await this.#schedule(0);
    }

    async #forget() {
      const done = await this.ctx.storage.list<number>({ prefix: 'done:' });
      const old = [...done].filter(([, time]) => time <= Date.now() - DAY);

      await Promise.all(old.map(([key]) => this.ctx.storage.delete(key)));
    }

    async #schedule(extraTries: number) {
      const todos = await this.ctx.storage.list<Todo>({ prefix: 'todo:' });
      const done = await this.ctx.storage.list<number>({ prefix: 'done:' });
      const times = [
        ...[...todos.values()].map(({ tries }) => Date.now() + waitAfter(tries + extraTries)),
        ...[...done.values()].map((time) => time + DAY),
      ];

      if (times.length > 0) {
        await this.ctx.storage.setAlarm(Math.min(...times));
      } else {
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
      }
    }

    async #send(
      event: AnyEvent,
      { messages, retryKey }: NonNullable<Todo['answer']>,
      tries: number,
    ) {
      const token = this.env.LINE_CHANNEL_ACCESS_TOKEN;

      try {
        await reply(token, { replyToken: event.replyToken, messages });
      } catch (error) {
        if (!(error instanceof LineError && /invalid reply token/i.test(error.detail))) {
          throw error;
        }

        // LINE takes a token once. A fresh token that fails on a later try was already used.
        if (tries > 1 && Date.now() - event.timestamp < TOKEN_LIFE) {
          return;
        }

        if (!options.push) {
          throw error;
        }

        await push(token, { to: readChat(event), messages }, retryKey);
      }
    }

    async #settle(key: string, { event, answer: saved, tries: failed }: Todo) {
      const tries = failed + 1;
      let answer = saved;

      try {
        if (tries > MAX_TRIES) {
          throw new Error('No tries left');
        }

        await this.ctx.storage.put<Todo>(key, { event, answer, tries, crashed: true });

        if (!answer) {
          const messages = await createMessages(event, this.env);
          answer = { messages, retryKey: crypto.randomUUID() };
          await this.ctx.storage.put<Todo>(key, { event, answer, tries, crashed: true });
        }

        if (answer.messages.length > 0) {
          await this.#send(event, answer, tries);
        }
      } catch (error) {
        const refused = error instanceof LineError && error.status === 400;
        console.error(`kidoku: try ${tries} to answer ${event.webhookEventId} failed.`, error);

        if (!refused && tries <= MAX_TRIES) {
          await this.ctx.storage.put<Todo>(key, { event, answer, tries });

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
