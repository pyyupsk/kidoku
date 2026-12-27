import type { messagingApi } from '@line/bot-sdk';

import { type Keys, readName } from '#lib/line';
import { checkLength } from '#utils/limits';
import { matchPath } from '#utils/pattern';

import { action } from './action';
import type { Context, Plugin } from './bot';
import { type Box, createBody, createCard, isCardValid } from './card';

type Texts = {
  /** The answer to the customer. */
  wait: string;
  /** The answer to the customer when LINE does not take the card. The bot then stays on. */
  unreachable: string;
  /** The small line at the top of the card, which says what the customer wants. */
  label: string;
  /** The line above the message of the customer. */
  message: string;
  /** The line under the message, which tells the staff what to do. */
  note: string;
  /**
   * Your own card, in place of the name, the message and the note. kidoku adds the buttons. `name`
   * is the name of the customer in LINE, or the end of the chat id when LINE does not give it.
   * `text` is empty when the customer sent no text, and LINE refuses a card with an empty text.
   */
  request?: (customer: { name: string; chat: string; text: string }) => messagingApi.FlexBox;
  /** The button that starts the bot again, up to 40 characters. */
  resumeButton: string;
  /** The button that pauses the bot again, up to 40 characters. */
  pauseButton: string;
  /** The answer to the staff after they start the bot. */
  resumed: string;
  /** The answer to the staff after they pause the bot. */
  paused: string;
};

type Handoff<B> = Plugin<B> & {
  /** A handler that pauses the bot in this chat and tells the staff. */
  start: (context: Pick<Context<B>, 'env' | 'event' | 'chat' | 'pushNow'>) => Promise<string>;
};

const NOTE = 'handoff:paused';

const resume = action('handoff/resume/:chat');
const pause = action('handoff/pause/:chat');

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
    unreachable: 'Sorry, I cannot reach our staff right now. Please try again later.',
    label: 'Wants to talk to a person',
    message: 'Message',
    note: `The bot is off here for ${minutes} minutes. Start it when you finish.`,
    resumeButton: 'Start the bot',
    pauseButton: 'Keep it off',
    resumed: 'The bot answers this customer again.',
    paused: `The bot stays off for ${minutes} more minutes.`,
    ...texts,
  };

  checkLength(says.resumeButton, 40, 'resumeButton');
  checkLength(says.pauseButton, 40, 'pauseButton');

  return {
    async start({ env, event, chat, pushNow }) {
      const group = staff(env);

      if (!group) {
        throw new Error('kidoku: `staff` of handoff() returned no chat id.');
      }

      const text =
        event.type === 'message' && event.message.type === 'text' ? event.message.text : '';

      const name =
        (await readName(env.LINE_CHANNEL_ACCESS_TOKEN, event)) ?? `…${chat.id.slice(-4)}`;

      const create = (body: Box) =>
        createCard(`${name}: ${says.label}`, body, {
          left: { label: says.pauseButton, data: pause({ chat: chat.id }) },
          right: { label: says.resumeButton, data: resume({ chat: chat.id }) },
        });
      const own = says.request && create(says.request({ name, chat: chat.id, text }));
      const card =
        own && (await isCardValid(env.LINE_CHANNEL_ACCESS_TOKEN, own))
          ? own
          : create(
              createBody({
                label: says.label,
                title: name,
                message: { label: says.message, text },
                note: says.note,
              }),
            );

      if (!(await pushNow(group, card))) {
        return says.unreachable;
      }

      await chat.set(NOTE, true, { minutes });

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
