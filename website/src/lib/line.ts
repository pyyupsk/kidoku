import {
  ANSWER_TIME,
  MAX_TRIES,
  TOKEN_LIFE,
  waitAfter,
} from '@repo/packages/kidoku/src/utils/retry.ts';
import { nameWebhook } from '@repo/packages/sandbox/src/shared/call.ts';
import type { CardMessage } from '@repo/packages/sandbox/src/shared/card.ts';
import type { Chats } from '@repo/packages/sandbox/src/shared/chats.ts';
import type { Content, LineMessage } from '@repo/packages/sandbox/src/shared/message.ts';
import type { WebhookEvent } from '@repo/packages/sandbox/src/shared/people.ts';
import { describeLate, takeMessages } from '@repo/packages/sandbox/src/shared/take.ts';

import { answer } from '#lib/bot.ts';

type Todo = { chat: string; messages: LineMessage[]; token: string; key: string; born: number };

const WORK_TIME = 40; // the storage and the handler of a real bot also take a moment

const wait = (time: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, time);
  });

/** Acts as LINE and as the bot, with the same calls and waits as the real ones. */
export function createBot(chats: Chats, readCard: () => CardMessage) {
  let work = Promise.resolve();

  // Returns the status, or `undefined` when the bot stopped waiting.
  async function post(kind: 'reply' | 'push', { chat, messages, token, key }: Todo) {
    const target = kind === 'reply' ? { replyToken: token } : { to: chat };
    const request = { ...target, messages };
    const time = Date.now();
    const taken = takeMessages(chats, kind, request, { retryKey: kind === 'push' ? key : '' });
    const call = { ...taken, chat, path: `POST /v2/bot/message/${kind}`, time, request };

    if (chats.readProblem() === 'slow') {
      await wait(ANSWER_TIME);
      chats.addCall({ ...call, status: undefined, response: describeLate(taken.status) });

      return undefined;
    }

    chats.addCall(call);

    return taken.status;
  }

  async function deliver(todo: Todo, tries = 1): Promise<void> {
    let status = await post('reply', todo);

    if (status === 400) {
      // A fresh token that fails on a later try was already used.
      status = Date.now() - todo.born < TOKEN_LIFE ? 200 : await post('push', todo);
    }

    if (status !== 200 && status !== 409 && tries < MAX_TRIES) {
      await wait(waitAfter(tries));
      await deliver(todo, tries + 1);
    }
  }

  async function handle(chat: string, content: Content, event: WebhookEvent) {
    await wait(WORK_TIME);
    await deliver({
      chat,
      messages: [answer(content, readCard())],
      token: event.replyToken,
      key: crypto.randomUUID(),
      born: event.timestamp,
    });
  }

  function receive(chat: string, content: Content, event: WebhookEvent) {
    chats.addCall({
      kind: nameWebhook(content),
      chat,
      path: 'POST /webhook',
      time: Date.now(),
      status: 200,
      request: { destination: 'U-sandbox', events: [event] },
      response: '',
    });

    // kidoku knows the id of an event that it already has.
    if (!event.deliveryContext.isRedelivery) {
      work = handle(chat, content, event);
    }

    return Promise.resolve(); // LINE does not wait for the answer
  }

  return {
    /** Ends when the bot answered all that it got. */
    finish: () => work,
    receive,
  };
}
