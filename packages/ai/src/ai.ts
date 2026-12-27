import type { ModelMessage } from 'ai';
import type { Context, Plugin } from 'kidoku';
import { checkLength, isCardValid, readName } from 'kidoku/card';

import { type Agent, type Result, runAgent } from '#lib/agent';
import {
  asksAgain,
  createRequest,
  type Describe,
  describe,
  findRequests,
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

// The last request of a member for one tool. `end` is the time when its decision was carried out.
type Open = { id: string; end?: number; denied?: string };

const openKey = (event: { source?: { userId?: string } }, tool: string) =>
  `ai:open:${event.source?.userId}:${tool}`;

type Assistant<B> = Plugin<B> & {
  /** A handler for `.text()` that answers with the agent. */
  answer: (context: TextContext<B>) => Promise<Reply>;
};

const DAY = 24 * 60;

const WAITS =
  'Not done yet. The first request already waits for the decision of a person, so this one was not sent. Do not say that it is done. Do not use this tool now. Answer the last message of the customer.';

const STAFF_WAITS =
  'The staff already have this request and did not decide yet. They can still say no. Do not use tools now. Tell the customer only this: the request is with the staff, and the answer comes after they decide. Do not promise the work. Answer other questions of the customer as usual.';

const DECIDED =
  'Not sent, because a person just decided about the first request, and the customer gets that answer. Do not use this tool now. Answer the last message of the customer.';

// Says why a new request cannot go to a person now, or returns null.
function findReason({ end, denied }: Open, since: number, isForStaff: boolean) {
  if (!end) {
    return { isDenied: false, text: isForStaff ? STAFF_WAITS : WAITS };
  }

  if (end > since) {
    return { isDenied: false, text: DECIDED };
  }

  return denied ? { isDenied: true, text: `(${denied})` } : null;
}

function findHeld({ messages, approvals }: Pick<Pending<unknown>, 'messages' | 'approvals'>) {
  return findRequests(messages).filter(({ id }) => approvals.includes(id));
}

const isFromUser = ({ role }: ModelMessage) => role === 'user';

const showWork = (requests: Request[]) =>
  requests.map(({ tool, input }) => `${tool} ${JSON.stringify(input)}`).join(', ');

// Allows each request, unless `explain` gives a reason against it.
function createAnswer<R extends { id: string }>(
  requests: R[],
  explain: (request: R) => string | null,
): ModelMessage {
  return {
    role: 'tool',
    content: requests.map((request) => {
      const reason = explain(request);

      return {
        type: 'tool-approval-response',
        approvalId: request.id,
        approved: reason === null,
        ...(reason !== null && { reason }),
      };
    }),
  };
}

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

  async function setOpen(chat: Pick<Context<B>['chat'], 'set'>, pending: Pending<B>, open: Open) {
    await Promise.all(
      findHeld(pending).map(({ tool }) =>
        chat.set(openKey(pending.event, tool), open, { minutes: DAY }),
      ),
    );
  }

  async function endRequest(
    chat: Context<B>['chat'],
    pending: Pending<B>,
    { id, approved }: { id: string; approved: boolean },
  ) {
    const denied =
      staff && !approved
        ? `The staff did not allow ${showWork(findHeld(pending))}. It was not done.`
        : undefined;
    await setOpen(chat, pending, { id, end: Date.now(), denied });

    if (denied) {
      // Only the model reads this. Without it, many models ask again when the customer writes.
      await remember(chat, {
        role: 'assistant',
        content: `(Note for me: ${denied} I ask again only if the customer gives a new reason.)`,
      });
    }
  }

  // Finds the tools whose last request is a reason to not ask a person now.
  async function findRepeated(
    { event, chat }: Pick<TextContext<B>, 'event' | 'chat'>,
    requests: Request[],
    { since, own }: { since: number; own: string[] },
  ) {
    const opens = await Promise.all(
      requests.map(({ tool }) => chat.get<Open>(openKey(event, tool))),
    );

    return new Map(
      requests.flatMap(({ tool }, index) => {
        const open = opens[index];
        const reason =
          open && !own.includes(open.id) ? findReason(open, since, Boolean(staff)) : null;

        return reason ? [[tool, reason] as const] : [];
      }),
    );
  }

  // Models ask again while the work waits, or when the customer only asks about a no of the staff.
  async function skipRepeated(
    context: Omit<TextContext<B>, 'pushNow'>,
    result: Result,
    limits: { since: number; own: string[] },
  ): Promise<Result> {
    const repeated = await findRepeated(context, result.requests, limits);

    if (repeated.size === 0) {
      return result;
    }

    const reasons = [...repeated.values()];
    const again = {
      ...context,
      step: <T>(name: string, work: () => T | Promise<T>) => context.step(`again:${name}`, work),
    };

    if (reasons.every(({ isDenied }) => isDenied)) {
      // The other tools of that step ran, and must not run twice.
      if (result.messages.at(-1)?.role === 'tool') {
        return result;
      }

      const next = await ask(again, [
        { role: 'user', content: reasons.map(({ text }) => text).join(' ') },
        { role: 'assistant', content: says.notDone },
        // Without the older messages, because models repeat what they did there.
        ...result.messages.slice(result.messages.findLastIndex(isFromUser), -1),
      ]);

      return next.requests.some(({ tool }) => repeated.has(tool))
        ? result
        : { ...next, text: next.text || says.notDone };
    }

    const next = await ask(again, [
      ...result.messages,
      createAnswer(
        result.requests,
        ({ tool }) =>
          repeated.get(tool)?.text ??
          'This was not asked yet, because of the other tool. Use this tool again now, alone.',
      ),
    ]);
    const left = await findRepeated(context, next.requests, limits);

    return [...left.values()].some(({ isDenied }) => !isDenied)
      ? { ...next, requests: [], text: says.wait }
      : { ...next, text: next.text || says.wait };
  }

  // Keeps the work of the agent until a person taps a button. Returns null if it is too long to show.
  async function hold(
    id: string,
    { env, event, chat }: Pick<TextContext<B>, 'env' | 'event' | 'chat'>,
    { messages, requests }: { messages: ModelMessage[]; requests: Request[] },
  ) {
    const name = (await readName(env.LINE_CHANNEL_ACCESS_TOKEN, event)) ?? `…${chat.id.slice(-4)}`;
    const asker = { chat: chat.id, name, text: event.message.text };

    const create = (request: Describe) => {
      const created = createRequest(
        requests,
        { id, asker, isForStaff: Boolean(staff) },
        { ...says, request },
      );

      return created && { card: created.card, messages: [...created.texts, created.card] };
    };
    const own = create(says.request);
    const isValid =
      !own || !texts?.request || (await isCardValid(env.LINE_CHANNEL_ACCESS_TOKEN, own.card));
    const request = isValid ? own : create(describe);

    if (!request) {
      const tools = requests.map(({ tool }) => tool).join(', ');
      console.error(`kidoku: the input of ${tools} is too long to show, so nobody was asked.`);

      return null;
    }

    const pending: Pending<B> = { event, messages, approvals: requests.map((item) => item.id) };
    await chat.set(`ai:pending:${id}`, pending, { minutes: DAY });
    await setOpen(chat, pending, { id });

    return request.messages;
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

    if (!card) {
      await remember(chat, asked, { role: 'assistant', content: says.tooLong });

      return says.tooLong;
    }

    if (!staff) {
      await remember(chat, asked, {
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
      await Promise.all(result.requests.map(({ tool }) => chat.delete(openKey(event, tool))));
    }

    const text = isSent ? says.wait : says.unreachable;
    await remember(chat, asked, { role: 'assistant', content: text });

    return text;
  }

  function findText(context: HandoffContext<B>, { needsPerson, requests, text }: Result) {
    if (needsPerson) {
      return callStaff(context);
    }

    return requests.length > 0 ? says.tooLong : text;
  }

  async function decide(
    context: Pick<TextContext<B>, 'env' | 'chat' | 'step'>,
    { event, messages, approvals }: Pending<B>,
    isApproved: boolean,
  ): Promise<Result> {
    // The customer said no, and some models then say that the work is done.
    if (!isApproved && !staff) {
      return { messages, requests: [], needsPerson: false, text: says.notDone };
    }

    const reason = 'The staff did not allow this. It was not done. Tell the customer.';
    const result = await ask({ ...context, event }, [
      ...messages,
      createAnswer(
        approvals.map((id) => ({ id })),
        () => (isApproved ? null : reason),
      ),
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

      const result = await skipRepeated(context, await ask(context, [...turns, asked]), {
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
      const work = { env, event: pending.event, chat: customer, step };
      const decided = await decide(work, pending, tap.approved);
      const result = await skipRepeated(work, decided, {
        since: event.timestamp,
        own: [tap.id, event.webhookEventId],
      });
      await endRequest(customer, pending, tap);

      const card =
        !result.needsPerson && result.requests.length > 0
          ? await hold(event.webhookEventId, work, result)
          : null;

      if (card) {
        return card;
      }

      const text = await findText({ ...work, pushNow }, result);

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
