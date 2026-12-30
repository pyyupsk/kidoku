import type { Call } from './call';
import type { Chats } from './chats';
import { type LineMessage, readMessage } from './message';
import type { Refusal } from './refusal';

export const DOWN = { status: 500, response: { message: 'Internal server error' } };

// What the page shows when the bot closed its request first.
export const describeLate = (status: number) =>
  `Your bot stopped waiting. LINE was about to answer ${status}.`;

export type SendRequest = { replyToken?: string; to?: string; messages: LineMessage[] };

export type Answer = Pick<Call, 'kind' | 'chat' | 'arrived' | 'response'> & { status: number };

// Answers a reply or a push as LINE does. `refusal` is what is wrong with the messages.
export function takeMessages(
  chats: Chats,
  kind: 'reply' | 'push',
  request: SendRequest,
  { retryKey = '', refusal }: { retryKey?: string; refusal?: Refusal } = {},
): Answer {
  const { replyToken = '', to, messages } = request;
  const chat = kind === 'push' ? to : chats.readToken(replyToken);
  const problem = chats.readProblem();

  if (problem === 'down') {
    return { kind, chat: chat ?? undefined, ...DOWN };
  }

  if (refusal) {
    return { kind, chat: chat ?? undefined, status: 400, response: refusal };
  }

  if (!chat) {
    const message = kind === 'push' ? 'The request body has no `to`' : 'Invalid reply token';

    return { kind, status: 400, response: { message } };
  }

  if (kind === 'push' && chats.retryKeys.has(retryKey)) {
    return { kind, chat, status: 409, response: { message: 'The retry key is already accepted' } };
  }

  if (kind === 'push' && problem === 'quota') {
    return {
      kind,
      chat,
      status: 429,
      response: { message: 'You have reached your monthly limit.' },
    };
  }

  if (retryKey) {
    chats.retryKeys.add(retryKey);
  }

  chats.dropToken(replyToken);

  for (const message of messages) {
    chats.add({ chat, from: 'bot', ...readMessage(message) });
  }

  return { kind, chat, status: 200, arrived: true, response: {} };
}
