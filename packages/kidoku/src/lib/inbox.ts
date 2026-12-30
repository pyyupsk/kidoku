import type { messagingApi } from '@line/bot-sdk';
import { DurableObject } from 'cloudflare:workers';

import type { AnyEvent } from '#utils/event';

import { type Note, type NoteStore, readValue } from './chat';
import { isRefused, type Keys, push, type SavedAnswer, sendAnswer } from './line';

type Todo = {
  event: AnyEvent;
  to?: string;
  answer?: SavedAnswer;
  tries: number;
  nextTry: number;
  crashed?: boolean;
};

type Push = { to: string; messages: messagingApi.Message[] };

export type Work = {
  messages: messagingApi.Message[];
  pushes: Push[];
  notes: Map<string, Note | null>;
};

export type Step = <T>(name: string, run: () => T | Promise<T>) => Promise<T>;

export type CreateWork<B> = (
  event: AnyEvent,
  env: B,
  tools: { readNote: NoteStore['readNote']; step: Step },
) => Promise<Work>;

// kidoku does not try again after this one, because the work of the step is done.
class UnsavedStepError extends Error {}

class SlowError extends Error {}

type InboxObject<B> = DurableObject<B> & NoteStore & { receive(event: AnyEvent): Promise<void> };

const MAX_TRIES = 17; // about 18 hours

// LINE can repeat an event, so its id stays for a day.
const DAY = 24 * 60 * 60 * 1000;

const MAX_WAIT = 2 * 60_000; // for each step, and for the work between two steps

// Stops the wait for a handler. JavaScript cannot stop its code, so its next step fails.
function createTimer() {
  const { promise, reject } = Promise.withResolvers<never>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isStopped = false;

  return {
    late: promise,
    isStopped: () => isStopped,
    clear: () => clearTimeout(timer),
    restart() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        isStopped = true;
        reject(new SlowError('kidoku: the handler made no progress for 2 minutes.'));
      }, MAX_WAIT);
    },
  };
}

function timeAfter(tries: number) {
  return Date.now() + 1000 * 2 ** (tries - 1);
}

function toTodo(event: AnyEvent, { to, messages }: Push): Todo {
  const answer = { messages, retryKey: crypto.randomUUID() };

  return { event, to, answer, tries: 0, nextTry: Date.now() };
}

export function findInbox<B>(workerExports: object) {
  const { Inbox } = workerExports as { Inbox?: DurableObjectNamespace<InboxObject<B>> };

  // Without the entry in the config, Inbox is a plain class.
  if (typeof Inbox?.getByName !== 'function') {
    throw new TypeError(
      'kidoku: the Worker has no Inbox. Add `export const Inbox = bot.inbox;` to its main file, and add Inbox to `exports` in cloudflare.config.ts.',
    );
  }

  return Inbox;
}

export function createInbox<B extends Keys>(
  createWork: CreateWork<B>,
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

    async readNote(name: string) {
      return readValue(await this.ctx.storage.get<Note>(`note:${name}`));
    }

    async writeNote(name: string, note: Note | null) {
      await this.#saveNote(this.ctx.storage, name, note);
      await this.#schedule();
    }

    async #saveNote(
      storage: Pick<DurableObjectStorage, 'put' | 'delete'>,
      name: string,
      note: Note | null,
    ) {
      await (note ? storage.put(`note:${name}`, note) : storage.delete(`note:${name}`));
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
      const notes = await this.ctx.storage.list<Note>({ prefix: 'note:' });
      const old = [
        ...[...done].filter(([, time]) => time <= Date.now() - DAY),
        ...[...notes].filter(([, { until }]) => until <= Date.now()),
      ];

      await Promise.all(old.map(([key]) => this.ctx.storage.delete(key)));
    }

    async #schedule() {
      const todos = await this.ctx.storage.list<Todo>({ prefix: 'todo:' });
      const done = await this.ctx.storage.list<number>({ prefix: 'done:' });
      const notes = await this.ctx.storage.list<Note>({ prefix: 'note:' });
      const times = [
        ...[...todos.values()].map(({ nextTry }) => nextTry),
        ...[...done.values()].map((time) => time + DAY),
        ...[...notes.values()].map(({ until }) => until),
      ];

      if (times.length > 0) {
        await this.ctx.storage.setAlarm(Math.min(...times));
      } else {
        // Before compatibility date 2026-02-24, deleteAll() keeps the alarm.
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
      }
    }

    #createStep({ webhookEventId }: AnyEvent, timer: ReturnType<typeof createTimer>): Step {
      const names = new Set<string>();

      return async (name, run) => {
        if (timer.isStopped()) {
          throw new SlowError(`kidoku: step "${name}" came too late.`);
        }

        if (names.has(name)) {
          throw new Error(`kidoku: two steps of one handler have the name "${name}".`);
        }

        names.add(name);
        const key = `step:${webhookEventId}:${name}`;
        const saved = await this.ctx.storage.get<{ value: Awaited<ReturnType<typeof run>> }>(key);

        if (saved) {
          return saved.value;
        }

        timer.restart();
        const result = await run();

        // A late result still helps the next run, but only if that run did not get its own.
        if (timer.isStopped()) {
          const todo = `todo:${webhookEventId}`;
          const found = await this.ctx.storage.get([todo, key]);

          if (!found.has(todo) || found.has(key)) {
            throw new SlowError(`kidoku: step "${name}" ended too late.`);
          }
        } else {
          timer.restart();
        }

        try {
          const value = structuredClone(result); // the same copy that a later run gets
          await this.ctx.storage.put(key, { value });

          return value;
        } catch (error) {
          throw new UnsavedStepError(`kidoku: cannot save the result of step "${name}".`, {
            cause: error,
          });
        }
      };
    }

    async #runHandler(event: AnyEvent) {
      const timer = createTimer();
      timer.restart();

      try {
        return await Promise.race([
          timer.late,
          createWork(event, this.env, {
            readNote: (name) => this.readNote(name),
            step: this.#createStep(event, timer),
          }),
        ]);
      } finally {
        timer.clear();
      }
    }

    async #settle(key: string, todo: Todo) {
      const { event, to } = todo;
      const token = this.env.LINE_CHANNEL_ACCESS_TOKEN;
      const tries = todo.tries + 1;
      let { answer } = todo;

      try {
        if (tries > MAX_TRIES) {
          throw new Error('No tries left');
        }

        const started = { ...todo, tries, nextTry: timeAfter(tries), crashed: true };
        await this.ctx.storage.put<Todo>(key, started);

        if (!answer) {
          const work = await this.#runHandler(event);
          const created = { messages: work.messages, retryKey: crypto.randomUUID() };

          // All or nothing, so a handler that runs again cannot push or count twice.
          await this.ctx.storage.transaction(async (storage) => {
            await Promise.all([
              storage.put<Todo>(key, { ...started, answer: created }),
              ...work.pushes.map((item, index) =>
                storage.put<Todo>(`${key}:${String(index).padStart(4, '0')}`, toTodo(event, item)),
              ),
              ...[...work.notes].map(([name, note]) => this.#saveNote(storage, name, note)),
            ]);
          });
          answer = created;
        }

        if (to) {
          await push(token, { to, messages: answer.messages }, answer.retryKey);
        } else if (answer.messages.length > 0) {
          await sendAnswer(token, event, answer, { isRetry: tries > 1, push: options.push });
        }
      } catch (error) {
        const work = to ? 'push for' : 'answer';
        // Cloudflare shows only the stack of an error, so the text has the reason.
        console.error(
          `kidoku: try ${tries} to ${work} ${event.webhookEventId} failed. ${String(error)}`,
          error,
        );

        const isFinal = isRefused(error) || error instanceof UnsavedStepError;

        if (!isFinal && tries <= MAX_TRIES) {
          await this.ctx.storage.put<Todo>(key, {
            event,
            to,
            answer,
            tries,
            nextTry: timeAfter(tries),
            crashed: error instanceof SlowError,
          });

          return;
        }
      }

      const steps = await this.ctx.storage.list({ prefix: `step:${event.webhookEventId}:` });

      await Promise.all([
        this.ctx.storage.delete(key),
        ...[...steps.keys()].map((step) => this.ctx.storage.delete(step)),
        this.ctx.storage.put(`done:${event.webhookEventId}`, Date.now()),
      ]);
    }
  };
}
