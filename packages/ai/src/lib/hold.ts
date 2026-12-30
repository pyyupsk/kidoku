import type { ModelMessage } from 'ai';
import { isCardValid, readName } from 'kidoku/card';

import { createRequest, type Describe, describe, type Request, type Says } from './approval';
import type { TextContext } from './context';
import { DAY } from './memory';
import { dropOpen, type Pending, setOpen } from './open';

type Chat<B> = TextContext<B>['chat'];

const pendingKey = (id: string) => `ai:pending:${id}`;

export const readHeld = <B>(chat: Pick<Chat<B>, 'get'>, id: string) =>
  chat.get<Pending<B>>(pendingKey(id));

export const dropHeld = <B>(chat: Pick<Chat<B>, 'delete'>, id: string) =>
  chat.delete(pendingKey(id));

// Undoes `hold` when nobody got the request.
export async function release<B>(
  { event, chat }: Pick<TextContext<B>, 'event' | 'chat'>,
  requests: Request[],
) {
  await dropHeld(chat, event.webhookEventId);
  await dropOpen({ event, chat }, requests);
}

// Keeps the work of the agent until a person taps a button. Returns null if it is too long to show.
export async function hold<B extends { LINE_CHANNEL_ACCESS_TOKEN: string }>(
  id: string,
  { env, event, chat }: Pick<TextContext<B>, 'env' | 'event' | 'chat'>,
  {
    messages,
    requests,
    says,
    isForStaff,
  }: { messages: ModelMessage[]; requests: Request[]; says: Says; isForStaff: boolean },
) {
  const name = (await readName(env.LINE_CHANNEL_ACCESS_TOKEN, event)) ?? `…${chat.id.slice(-4)}`;
  const asker = { chat: chat.id, name, text: event.message.text };

  const create = (request: Describe) => {
    const created = createRequest(requests, { id, asker, isForStaff }, { ...says, request });

    return created && { card: created.card, messages: [...created.texts, created.card] };
  };
  const own = create(says.request);
  const isValid =
    !own ||
    says.request === describe ||
    (await isCardValid(env.LINE_CHANNEL_ACCESS_TOKEN, own.card));
  const request = isValid ? own : create(describe);

  if (!request) {
    const tools = requests.map(({ tool }) => tool).join(', ');
    console.error(`kidoku: the input of ${tools} is too long to show, so nobody was asked.`);

    return null;
  }

  const pending: Pending<B> = { event, messages, approvals: requests.map((item) => item.id) };
  await chat.set(pendingKey(id), pending, { minutes: DAY });
  await setOpen(chat, pending, { id });

  return request.messages;
}
