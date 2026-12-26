import type { messagingApi } from '@line/bot-sdk';

import { type Keys, readName } from '#lib/line';
import { matchPath } from '#utils/pattern';

import { action } from './action';
import type { Context, Plugin } from './bot';

type Texts = {
  /** The answer to the customer. */
  wait: string;
  /**
   * The message to the staff, cut after 240 characters. `name` is the name of the customer in LINE,
   * or the end of the chat id when LINE does not give it. `text` is empty when the customer sent
   * no text.
   */
  request: (customer: { name: string; chat: string; text: string }) => string;
  /** The button that starts the bot again, up to 20 characters. */
  resumeButton: string;
  /** The button that pauses the bot again, up to 20 characters. */
  pauseButton: string;
  /** The answer to the staff after they start the bot. */
  resumed: string;
  /** The answer to the staff after they pause the bot. */
  paused: string;
};

type Handoff<B> = Plugin<B> & {
  /** A handler that pauses the bot in this chat and tells the staff. */
  start: (context: Pick<Context<B>, 'env' | 'event' | 'chat' | 'push'>) => Promise<string>;
};

const NOTE = 'handoff:paused';
const MAX_TEXT = 240; // of a LINE confirm card

const resume = action('handoff/resume/:chat');
const pause = action('handoff/pause/:chat');

function cut(text: string) {
  return text
    .trim()
    .slice(0, MAX_TEXT)
    .replace(/[\uD800-\uDBFF]$/, ''); // half of an emoji
}

/**
 * Hands a chat over to a person. The bot stays silent there until its time ends or the staff
 * start it again.
 *
 * @example
 * ```ts
 * const person = handoff<Env>({ staff: (env) => env.STAFF_GROUP });
 *
 * new Bot<Env>({ plugins: [person] }).text('talk to a person', person.start);
 * ```
 *
 * @param options - The settings of the handoff.
 * @param options.staff - Returns the id of the chat of your staff. Only this chat can use the buttons.
 * @param options.minutes - How long the bot stays silent. The default is 30.
 * @param options.texts - Your own texts, in place of the English ones.
 */
export function handoff<B extends Keys>({
  staff,
  minutes = 30,
  texts,
}: {
  staff: (env: B) => string;
  minutes?: number;
  texts?: Partial<Texts>;
}): Handoff<B> {
  const says: Texts = {
    wait: 'One moment, please. A person will answer you here.',
    request: ({ name, text }) => `${name} wants to talk to a person.\n${text}`,
    resumeButton: 'Start the bot',
    pauseButton: 'Keep it off',
    resumed: 'The bot answers this customer again.',
    paused: `The bot stays off for ${minutes} more minutes.`,
    ...texts,
  };

  function createCard(chat: string, request: string): messagingApi.Message {
    return {
      type: 'template',
      altText: request,
      template: {
        type: 'confirm',
        text: request,
        actions: [
          { type: 'postback', label: says.resumeButton, data: resume({ chat }) },
          { type: 'postback', label: says.pauseButton, data: pause({ chat }) },
        ],
      },
    };
  }

  return {
    async start({ env, event, chat, push }) {
      const group = staff(env);

      if (!group) {
        throw new Error('kidoku: `staff` of handoff() returned no chat id.');
      }

      const text =
        event.type === 'message' && event.message.type === 'text' ? event.message.text : '';

      const name =
        (await readName(env.LINE_CHANNEL_ACCESS_TOKEN, event)) ?? `…${chat.id.slice(-4)}`;

      await chat.set(NOTE, true, { minutes });
      push(group, createCard(chat.id, cut(says.request({ name, chat: chat.id, text }))));

      return says.wait;
    },

    async onEvent({ env, event, chat, openChat }, next) {
      if (event.type === 'postback' && chat.id === staff(env)) {
        const toResume = matchPath(resume.pattern)(event.postback.data);
        const toPause = matchPath(pause.pattern)(event.postback.data);

        if (toResume?.chat) {
          await openChat(toResume.chat).delete(NOTE);

          return says.resumed;
        }

        if (toPause?.chat) {
          await openChat(toPause.chat).set(NOTE, true, { minutes });

          return says.paused;
        }
      }

      return (await chat.get(NOTE)) ? null : next();
    },
  };
}
