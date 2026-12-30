import type { ModelMessage } from 'ai';
import type { Context, Plugin } from 'kidoku';
import { checkLength } from 'kidoku/card';

import { decide, skipRepeated } from '#lib/again';
import { type Agent, type Result, runAgent } from '#lib/agent';
import {
  type Describe,
  describe,
  readTap,
  type Reply,
  type Request,
  showWork,
} from '#lib/approval';
import type { HandoffContext, TextContext } from '#lib/context';
import { hold } from '#lib/hold';
import { showLoading } from '#lib/loading';
import { createMemory, DAY, type Turn } from '#lib/memory';
import { dropOpen, findHeld, type Pending, setOpen } from '#lib/open';
import { splitText } from '#utils/split';

export { callPerson } from './person';

type Uses = { count: number; end: number };

type Texts = {
  /** The answer after a chat used all its messages. */
  limit: string;
  /** The answer when the model returns no text. */
  empty: string;
  /** The answer to the customer while your staff decide. */
  wait: string;
  /** The answer to the customer when LINE does not take the request to your staff. */
  unreachable: string;
  /** The answer to the customer when the input of a tool is too long to show to a person. */
  tooLong: string;
  /** The small line at the top of the card, which says that the work needs a decision. */
  label: string;
  /** The name of the row that shows the customer to the staff. */
  customer: string;
  /** The line above the message of the customer. */
  message: string;
  /**
   * Says what the agent wants to do, for each tool that needs approval. Return a title and rows, or
   * a box of a Flex Message as your own card. kidoku adds the buttons. Show all of `input`, because
   * the tool gets it. Without it, the card shows the name of the tool and all of `input`.
   */
  request: Describe;
  /** The button that allows the work, up to 40 characters. */
  approveButton: string;
  /** The button that stops the work, up to 40 characters. */
  denyButton: string;
  /** The answer to the staff after they allow the work. */
  approved: string;
  /** The answer to the staff after they stop the work. */
  denied: string;
  /**
   * The answer to the customer after they stop the work. With `staff`, the model answers after a no,
   * and this is the answer when it returns no text or asks again.
   */
  notDone: string;
  /** The answer to a tap on a request that has a decision, or is older than a day. */
  expired: string;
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
  /**
   * Returns the id of the chat of your staff, who then decide about the tools in `toolApproval`.
   * Without it, the customer decides.
   */
  staff?: (env: B) => string;
  /**
   * The `handoff()` plugin of kidoku, which starts when the agent uses the tool `callPerson`. Add it
   * to `plugins` of the bot too, or the bot does not stay silent.
   */
  handoff?: { start: (context: HandoffContext<B>) => Promise<string> };
  /** Your own texts, in place of the English ones. */
  texts?: Partial<Texts>;
};

type Assistant<B> = Plugin<B> & {
  /** A handler for `.text()` that answers with the agent. */
  answer: (context: TextContext<B>) => Promise<Reply>;
};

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
  staff,
  handoff,
  texts,
}: Options<B>): Assistant<B> {
  const says: Texts = {
    limit: 'You sent many messages. Please try again later.',
    empty: 'Sorry, I have no answer. Please ask in another way.',
    wait: 'I asked a person. Please wait for the answer.',
    unreachable: 'Sorry, I cannot reach our staff right now. Please try again later.',
    tooLong: 'Sorry, this request is too long to check. Please ask for less at once.',
    label: 'Needs approval',
    customer: 'Customer',
    message: 'Message',
    request: describe,
    approveButton: 'Allow',
    denyButton: 'Do not allow',
    approved: 'Allowed. The customer gets the answer.',
    denied: 'Not allowed. The customer gets the answer.',
    notDone: 'This was not allowed, so it was not done.',
    expired: 'This request has ended.',
    ...texts,
  };

  checkLength(says.approveButton, 40, 'approveButton');
  checkLength(says.denyButton, 40, 'denyButton');

  const turns = createMemory(memory);
  const isForStaff = Boolean(staff);
  const seen = new WeakSet<object>();

  function ask(
    { env, event, chat, step }: Omit<TextContext<B>, 'pushNow'>,
    messages: ModelMessage[],
  ) {
    const assistant = agent(env, { event, chat });

    if (!handoff && 'callPerson' in (assistant.tools ?? {})) {
      throw new Error('kidoku: the agent has the tool `callPerson`, but ai() has no `handoff`.');
    }

    return runAgent(
      async (options) => {
        const [result] = await Promise.all([
          assistant.generate(options),
          event.source?.type === 'user' && event.source.userId
            ? showLoading(env.LINE_CHANNEL_ACCESS_TOKEN, event.source.userId)
            : null,
        ]);

        return result;
      },
      messages,
      step,
    );
  }

  const tools = { ask, says, isForStaff };

  function callStaff(context: HandoffContext<B>) {
    if (!handoff) {
      throw new Error('kidoku: the agent called a person, but ai() has no `handoff`.');
    }

    return handoff.start(context);
  }

  async function endRequest(
    chat: Context<B>['chat'],
    pending: Pending<B>,
    { id, approved, answer }: { id: string; approved: boolean; answer: string },
  ) {
    const work = showWork(findHeld(pending));
    const note = approved
      ? `A person allowed ${work}.`
      : `The staff did not allow ${work}. It was not done.`;
    // After their own no, a customer can ask again at once.
    const outcome = approved || staff ? { note, answer } : undefined;
    await setOpen(chat, pending, { id, end: Date.now(), outcome });

    return note;
  }

  async function holdNext(
    id: string,
    context: Parameters<typeof hold<B>>[1],
    { needsPerson, ...result }: Result,
  ) {
    return !needsPerson && result.requests.length > 0
      ? hold(id, context, { ...result, says, isForStaff })
      : null;
  }

  async function rememberNo(chat: Context<B>['chat'], note: string) {
    if (staff) {
      // Only the model reads this. Without it, many models ask again when the customer writes.
      await turns.add(chat, {
        role: 'assistant',
        content: `(Note for me: ${note} I ask again only if the customer gives a new reason.)`,
      });
    }
  }

  async function askPerson(
    context: TextContext<B>,
    asked: Turn,
    result: { messages: ModelMessage[]; requests: Request[] },
  ) {
    const { env, event, chat, pushNow } = context;

    if (!seen.has(event)) {
      throw new Error('kidoku: add the assistant to `plugins` of the bot, or its buttons fail.');
    }

    const card = await hold(event.webhookEventId, context, { ...result, says, isForStaff });

    if (!card) {
      await turns.add(chat, asked, { role: 'assistant', content: says.tooLong });

      return says.tooLong;
    }

    if (!staff) {
      await turns.add(chat, asked, {
        role: 'assistant',
        content: `${says.label}: ${showWork(result.requests)}`,
      });

      return card;
    }

    const group = staff(env);

    if (!group) {
      throw new Error('kidoku: `staff` of ai() returned no chat id.');
    }

    const isSent = await pushNow(group, card);

    if (!isSent) {
      await chat.delete(`ai:pending:${event.webhookEventId}`);
      await dropOpen(context, result.requests);
    }

    const text = isSent ? says.wait : says.unreachable;
    await turns.add(chat, asked, { role: 'assistant', content: text });

    return text;
  }

  function findText(context: HandoffContext<B>, { needsPerson, requests, text }: Result) {
    if (needsPerson) {
      return callStaff(context);
    }

    return requests.length > 0 ? says.tooLong : text;
  }

  return {
    async answer(context) {
      const { event, chat } = context;
      const now = Date.now();
      const saved = await chat.get<Uses>('ai:uses');
      const uses =
        saved && saved.end > now ? saved : { count: 0, end: now + limit.minutes * 60_000 };

      if (uses.count >= limit.messages) {
        return says.limit;
      }

      const asked: Turn = { role: 'user', content: event.message.text };

      const first = await ask(context, [...(await turns.read(chat)), asked]);
      const result = await skipRepeated(context, first, {
        ...tools,
        since: event.timestamp,
        own: [event.webhookEventId],
      });

      await chat.set(
        'ai:uses',
        { ...uses, count: uses.count + 1 },
        { minutes: (uses.end - now) / 60_000 },
      );

      if (result.needsPerson) {
        const text = await callStaff(context);
        await turns.add(chat, asked, { role: 'assistant', content: text });

        return text;
      }

      if (result.requests.length > 0) {
        return askPerson(context, asked, result);
      }

      if (!result.text) {
        return says.empty;
      }

      await turns.add(chat, asked, { role: 'assistant', content: result.text });

      return splitText(result.text);
    },

    async onEvent({ env, event, chat, openChat, push, pushNow, step }, next) {
      seen.add(event);
      const tap = event.type === 'postback' ? readTap(event.postback.data) : null;

      if (!tap) {
        return next();
      }

      if (chat.id !== (staff ? staff(env) : tap.chat)) {
        return null;
      }

      const customer = openChat(tap.chat);
      const key = `ai:pending:${tap.id}`;
      // A step, because a change of another chat stays when this handler fails and runs again.
      const pending = await step('ai:pending', () => customer.get<Pending<B>>(key));

      if (!pending) {
        return says.expired;
      }

      const userId = event.source?.userId;

      // In a group, only the member who asked can decide.
      if (!staff && (!userId || userId !== pending.event.source?.userId)) {
        return null;
      }

      await customer.delete(key);
      const work = { env, event: pending.event, chat: customer, step };
      const decided = await decide(work, pending, {
        ...tools,
        isApproved: tap.approved,
      });
      const result = await skipRepeated(work, decided, {
        ...tools,
        since: event.timestamp,
        own: [tap.id, event.webhookEventId],
      });
      // Before hold(), which can mark the same tool as waiting again.
      const note = await endRequest(customer, pending, {
        ...tap,
        answer: tap.approved ? result.text || says.empty : says.notDone,
      });

      const card = await holdNext(event.webhookEventId, work, result);

      const text = card ? null : await findText({ ...work, pushNow }, result);

      // Last, because a change of another chat stays when LINE fails and this handler runs again.
      if (!tap.approved) {
        await rememberNo(customer, note);
      }

      if (card) {
        return card;
      }

      if (text) {
        await turns.add(customer, { role: 'assistant', content: text });
      }

      const answer = text ? splitText(text) : says.empty;

      if (tap.chat === chat.id) {
        return answer;
      }

      push(tap.chat, answer);

      return tap.approved ? says.approved : says.denied;
    },
  };
}
