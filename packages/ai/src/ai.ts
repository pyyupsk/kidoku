import type { Context } from 'kidoku';

import { type Agent, runAgent } from '#lib/agent';
import { showLoading } from '#lib/loading';
import { splitText } from '#utils/split';

type Turn = { role: 'user' | 'assistant'; content: string };

type Uses = { count: number; end: number };

type Texts = {
  /** The answer after a chat used all its messages. */
  limit: string;
  /** The answer when the model returns no text. */
  empty: string;
};

type TextContext<B> = Pick<Context<B>, 'env' | 'chat' | 'step'> & {
  event: Extract<Context<B>['event'], { message: { type: 'text' } }>;
};

type Message<B> = {
  event: TextContext<B>['event'];
  chat: Pick<Context<B>['chat'], 'id' | 'get'>;
};

type Options<B> = {
  /**
   * Creates the agent for one message, for example a `ToolLoopAgent`. Take the customer from
   * `chat.id` in a tool, and not from the model, because a customer can tell the model any id.
   */
  agent: (env: B, message: Message<B>) => Agent;
  /**
   * How many messages of a chat the agent sees again, and for how many minutes after the last one.
   * The default is 20 messages for a day.
   */
  memory?: { messages: number; minutes: number };
  /** How many messages of one chat the agent answers in some minutes. The default is 50 in a day. */
  limit?: { messages: number; minutes: number };
  /** Your own texts, in place of the English ones. */
  texts?: Partial<Texts>;
};

const DAY = 24 * 60;

/**
 * Answers messages with an agent of the AI SDK. It remembers the last messages of each chat.
 *
 * @example
 * ```ts
 * const assistant = ai<Env>({
 *   agent: (env) => new ToolLoopAgent({ model: createModel(env), instructions: 'You sell shirts.' }),
 * });
 *
 * new Bot<Env>().text('ping', 'pong').text(assistant.answer);
 * ```
 */
export function ai<B extends { LINE_CHANNEL_ACCESS_TOKEN: string }>({
  agent,
  memory = { messages: 20, minutes: DAY },
  limit = { messages: 50, minutes: DAY },
  texts,
}: Options<B>): {
  /** A handler for `.text()` that answers with the agent. */
  answer: (context: TextContext<B>) => Promise<string | string[]>;
} {
  const says: Texts = {
    limit: 'You sent many messages. Please try again later.',
    empty: 'Sorry, I have no answer. Please ask in another way.',
    ...texts,
  };

  function remember(turns: Turn[]) {
    const last = turns.slice(Math.max(0, turns.length - memory.messages));

    // Some models want the user to speak first.
    return last[0]?.role === 'assistant' ? last.slice(1) : last;
  }

  return {
    async answer({ env, event, chat, step }) {
      const now = Date.now();
      const saved = await chat.get<Uses>('ai:uses');
      const uses =
        saved && saved.end > now ? saved : { count: 0, end: now + limit.minutes * 60_000 };

      if (uses.count >= limit.messages) {
        return says.limit;
      }

      const turns = (await chat.get<Turn[]>('ai:turns')) ?? [];
      turns.push({ role: 'user', content: event.message.text });

      const assistant = agent(env, { event, chat });
      const text = await runAgent(
        async (options) => {
          const [result] = await Promise.all([
            assistant.generate(options),
            event.source?.type === 'user' && event.source.userId
              ? showLoading(env.LINE_CHANNEL_ACCESS_TOKEN, event.source.userId)
              : null,
          ]);

          return result;
        },
        turns,
        step,
      );

      await chat.set(
        'ai:uses',
        { ...uses, count: uses.count + 1 },
        { minutes: (uses.end - now) / 60_000 },
      );

      if (!text) {
        return says.empty;
      }

      turns.push({ role: 'assistant', content: text });
      await chat.set('ai:turns', remember(turns), { minutes: memory.minutes });

      return splitText(text);
    },
  };
}
