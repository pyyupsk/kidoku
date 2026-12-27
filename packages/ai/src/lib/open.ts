import type { ModelMessage } from 'ai';
import type { Context } from 'kidoku';

import { findRequests, type Request } from './approval';
import type { TextContext } from './context';
import { DAY } from './memory';

export type Pending<B> = {
  event: TextContext<B>['event'];
  messages: ModelMessage[];
  approvals: string[];
};

// What a person decided, and the answer that the customer got.
type Outcome = { note: string; answer: string };

// The last request of a member for one tool. `end` is the time when its decision was carried out.
type Open = { id: string; end?: number; outcome?: Outcome };

const openKey = (event: { source?: { userId?: string } }, tool: string) =>
  `ai:open:${event.source?.userId}:${tool}`;

// `own` has the ids of the requests that this work can repeat.
export type Limits = { since: number; own: string[]; isForStaff: boolean };

const WAITS =
  'Not done yet. The first request already waits for the decision of a person, so this one was not sent. Do not say that it is done. Do not use this tool now. Answer the last message of the customer.';

const STAFF_WAITS =
  'The staff already have this request and did not decide yet. They can still say no. Do not use tools now. Tell the customer only this: the request is with the staff, and the answer comes after they decide. Do not promise the work. Answer other questions of the customer as usual.';

const DECIDED =
  'Not sent, because a person just decided about the first request, and the customer gets that answer. Do not use this tool now. Answer the last message of the customer.';

// Says why a new request cannot go to a person now, or returns null.
function findReason({ end, outcome }: Open, since: number, isForStaff: boolean) {
  if (!end) {
    return { text: isForStaff ? STAFF_WAITS : WAITS };
  }

  if (end > since) {
    return { text: DECIDED };
  }

  return outcome ? { text: `(${outcome.note})`, answer: outcome.answer } : null;
}

export function findHeld({
  messages,
  approvals,
}: Pick<Pending<unknown>, 'messages' | 'approvals'>) {
  return findRequests(messages).filter(({ id }) => approvals.includes(id));
}

export async function setOpen<B>(
  chat: Pick<Context<B>['chat'], 'set'>,
  pending: Pending<B>,
  open: Open,
) {
  await Promise.all(
    findHeld(pending).map(({ tool }) =>
      chat.set(openKey(pending.event, tool), open, { minutes: DAY }),
    ),
  );
}

export async function dropOpen<B>(
  { event, chat }: Pick<TextContext<B>, 'event' | 'chat'>,
  requests: Request[],
) {
  await Promise.all(requests.map(({ tool }) => chat.delete(openKey(event, tool))));
}

// Finds the tools whose last request is a reason to not ask a person now.
export async function findRepeated<B>(
  { event, chat }: Pick<TextContext<B>, 'event' | 'chat'>,
  requests: Request[],
  { since, own, isForStaff }: Limits,
) {
  const opens = await Promise.all(requests.map(({ tool }) => chat.get<Open>(openKey(event, tool))));

  return new Map(
    requests.flatMap(({ tool }, index) => {
      const open = opens[index];
      const reason = open && !own.includes(open.id) ? findReason(open, since, isForStaff) : null;

      return reason ? [[tool, reason] as const] : [];
    }),
  );
}
