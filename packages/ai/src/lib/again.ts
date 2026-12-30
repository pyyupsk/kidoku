import type { ModelMessage } from 'ai';

import type { Result } from './agent';
import { asksAgain } from './approval';
import type { TextContext } from './context';
import { findRepeated, type Limits, type Pending } from './open';

type Tools<B> = {
  ask: (context: Omit<TextContext<B>, 'pushNow'>, messages: ModelMessage[]) => Promise<Result>;
  says: { wait: string; notDone: string };
};

const isFromUser = ({ role }: ModelMessage) => role === 'user';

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

// Models ask again while the work waits, or when the customer only asks about a decision.
export async function skipRepeated<B>(
  context: Omit<TextContext<B>, 'pushNow'>,
  result: Result,
  { ask, says, ...limits }: Tools<B> & Limits,
): Promise<Result> {
  const repeated = await findRepeated(context, result.requests, limits);

  // A person takes over, and the call for that person has no result that the model could read.
  if (result.needsPerson || repeated.size === 0) {
    return result;
  }

  const reasons = [...repeated.values()];
  const again = {
    ...context,
    step: <T>(name: string, work: () => T | Promise<T>) => context.step(`again:${name}`, work),
  };

  const answers = reasons.flatMap(({ answer }) => answer ?? []);

  if (answers.length === reasons.length) {
    // The other tools of that step ran, and must not run twice.
    if (result.messages.at(-1)?.role === 'tool') {
      return result;
    }

    const answer = [...new Set(answers)].join(' ');
    const next = await ask(again, [
      { role: 'user', content: reasons.map(({ text }) => text).join(' ') },
      { role: 'assistant', content: answer },
      // Without the older messages, because models repeat what they did there.
      ...result.messages.slice(result.messages.findLastIndex(isFromUser), -1),
    ]);

    return next.requests.some(({ tool }) => repeated.has(tool))
      ? result
      : { ...next, text: next.text || answer };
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

  return [...left.values()].some(({ answer }) => answer === undefined)
    ? { ...next, requests: [], text: says.wait }
    : { ...next, text: next.text || says.wait };
}

export async function decide<B>(
  context: Pick<TextContext<B>, 'env' | 'chat' | 'step'>,
  { event, messages, approvals }: Pending<B>,
  { ask, says, isApproved, isForStaff }: Tools<B> & { isApproved: boolean; isForStaff: boolean },
): Promise<Result> {
  // The customer said no, and some models then say that the work is done.
  if (!isApproved && !isForStaff) {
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
