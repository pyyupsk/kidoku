import type { ModelMessage } from 'ai';
import type { Context, Plugin } from 'kidoku';
import { isCardValid, readName } from 'kidoku/card';

import { type Agent, runAgent } from '#lib/agent';
import {
  asksAgain,
  createRequest,
  type Describe,
  describe,
  readTap,
  type Reply,
  type Request,
} from '#lib/approval';
import { showLoading } from '#lib/loading';
import { splitText } from '#utils/split';

export { callPerson } from './person';

type Turn = { role: 'user' | 'assistant'; content: string };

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
  /** The button that allows the work, up to 20 characters. */
  approveButton: string;
  /** The button that stops the work, up to 20 characters. */
  denyButton: string;
  /** The answer to the staff after they allow the work. */
  approved: string;
  /** The answer to the staff after they stop the work. */
  denied: string;
  /** The answer to the customer when a person stops the work and the model returns no text or asks again. */
  notDone: string;
  /** The answer to a tap on a request that has a decision, or is older than a day. */
  expired: string;
};

type TextContext<B> = Pick<Context<B>, 'env' | 'chat' | 'pushNow' | 'step'> & {
  event: Extract<Context<B>['event'], { message: { type: 'text' } }>;
};

type Message<B> = {
  event: TextContext<B>['event'];
  chat: Pick<Context<B>['chat'], 'id' | 'get'>;
};

type HandoffContext<B> = Pick<Context<B>, 'env' | 'event' | 'chat' | 'pushNow'>;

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

type Pending<B> = {
  event: TextContext<B>['event'];
  messages: ModelMessage[];
  approvals: string[];
};

type Assistant<B> = Plugin<B> & {
  /** A handler for `.text()` that answers with the agent. */
  answer: (context: TextContext<B>) => Promise<Reply>;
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
  staff,
  handoff,
  texts,
}: Options<B>): Assistant<B> {
  const says: Texts = {
    limit: 'You sent many messages. Please try again later.',
    empty: 'Sorry, I have no answer. Please ask in another way.',
    wait: 'I asked a person. Please wait for the answer.',
    unreachable: 'Sorry, I cannot reach our staff right now. Please try again later.',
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
  const seen = new WeakSet<object>();

  // Reads the memory again, because the chat of the staff can change it while the agent works.
  async function remember(chat: Context<B>['chat'], ...added: Turn[]) {
    const turns = [...((await chat.get<Turn[]>('ai:turns')) ?? []), ...added];
    const last = turns.slice(Math.max(0, turns.length - memory.messages));

    // Some models want the user to speak first.
    await chat.set('ai:turns', last[0]?.role === 'assistant' ? last.slice(1) : last, {
      minutes: memory.minutes,
    });
  }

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

  function callStaff(context: HandoffContext<B>) {
    if (!handoff) {
      throw new Error('kidoku: the agent called a person, but ai() has no `handoff`.');
    }

    return handoff.start(context);
  }

  // Keeps the work of the agent until a person taps a button.
  async function hold(
    id: string,
    { env, event, chat }: Pick<TextContext<B>, 'env' | 'event' | 'chat'>,
    { messages, requests }: { messages: ModelMessage[]; requests: Request[] },
  ) {
    const pending: Pending<B> = { event, messages, approvals: requests.map((item) => item.id) };
    await chat.set(`ai:pending:${id}`, pending, { minutes: DAY });

    const name = (await readName(env.LINE_CHANNEL_ACCESS_TOKEN, event)) ?? `…${chat.id.slice(-4)}`;
    const asker = { chat: chat.id, name, text: event.message.text };

    const create = (request: Describe) => {
      const { texts: details, card } = createRequest(
        requests,
        { id, asker, isForStaff: Boolean(staff) },
        { ...says, request },
      );

      return { card, messages: [...details, card] };
    };
    const own = create(says.request);
    const isValid = !texts?.request || (await isCardValid(env.LINE_CHANNEL_ACCESS_TOKEN, own.card));

    return isValid ? own.messages : create(describe).messages;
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

    const card = await hold(event.webhookEventId, context, result);

    if (!staff) {
      const work = result.requests.map(({ tool, input }) => `${tool} ${JSON.stringify(input)}`);
      await remember(chat, asked, {
        role: 'assistant',
        content: `${says.label}: ${work.join(', ')}`,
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
    }

    const text = isSent ? says.wait : says.unreachable;
    await remember(chat, asked, { role: 'assistant', content: text });

    return text;
  }

  function createDecision(approvals: string[], isApproved: boolean): ModelMessage {
    const reason = staff
      ? 'The staff did not allow this. It was not done. Tell the customer.'
      : 'The customer did not allow this. It was not done.';

    return {
      role: 'tool',
      content: approvals.map((approvalId) => ({
        type: 'tool-approval-response',
        approvalId,
        approved: isApproved,
        ...(!isApproved && { reason }),
      })),
    };
  }

  async function decide(
    context: Pick<TextContext<B>, 'env' | 'chat' | 'step'>,
    { event, messages, approvals }: Pending<B>,
    isApproved: boolean,
  ) {
    const result = await ask({ ...context, event }, [
      ...messages,
      createDecision(approvals, isApproved),
    ]);

    if (isApproved) {
      return result;
    }

    // Some models ask again after a no, or say nothing.
    return asksAgain(result.messages, result.requests)
      ? { ...result, requests: [], text: says.notDone }
      : { ...result, text: result.text || says.notDone };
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

      const turns = (await chat.get<Turn[]>('ai:turns')) ?? [];
      const asked: Turn = { role: 'user', content: event.message.text };

      const result = await ask(context, [...turns, asked]);

      await chat.set(
        'ai:uses',
        { ...uses, count: uses.count + 1 },
        { minutes: (uses.end - now) / 60_000 },
      );

      if (result.needsPerson) {
        const text = await callStaff(context);
        await remember(chat, asked, { role: 'assistant', content: text });

        return text;
      }

      if (result.requests.length > 0) {
        return askPerson(context, asked, result);
      }

      if (!result.text) {
        return says.empty;
      }

      await remember(chat, asked, { role: 'assistant', content: result.text });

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
      const result = await decide({ env, chat: customer, step }, pending, tap.approved);

      if (!result.needsPerson && result.requests.length > 0) {
        return hold(event.webhookEventId, { env, event: pending.event, chat: customer }, result);
      }

      const text = result.needsPerson
        ? await callStaff({ env, event: pending.event, chat: customer, pushNow })
        : result.text;

      if (text) {
        await remember(customer, { role: 'assistant', content: text });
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
