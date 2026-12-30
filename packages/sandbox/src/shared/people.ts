import { type Action, readTap } from './action';
import type { Chats } from './chats';
import { createEvent } from './event';
import { type Content, type LineMessage, readMessage } from './message';
import type { Sent } from './protocol';

export type WebhookEvent = ReturnType<typeof createEvent>;

type SendEvent = (chat: string, content: Content, event: WebhookEvent) => Promise<void>;

// Acts as the people in LINE: shows what they do in the chat, and sends it to the bot.
export function createPeople(chats: Chats, sendEvent: SendEvent) {
  async function sendContent(chat: string, content: Content) {
    const event = createEvent(chat, content, chats.createToken(chat));
    const isTwice = chats.readProblem() === 'twice';
    await sendEvent(chat, content, event);

    if (isTwice) {
      await sendEvent(chat, content, { ...event, deliveryContext: { isRedelivery: true } });
    }
  }

  async function show(chat: string, message: LineMessage, content: Content) {
    chats.add({ chat, from: 'user', ...readMessage(message) });
    await sendContent(chat, content);
  }

  async function tap(chat: string, action: Action) {
    const done = readTap(action);

    if (!done) {
      const text = `The sandbox cannot do the action "${action.type}" yet.`;
      chats.add({ chat, from: 'error', text });

      return;
    }

    if (done.shown) {
      chats.add({ chat, from: 'user', text: done.shown });
    }

    await sendContent(chat, done.content);
  }

  return {
    async send(chat: string, sent: Sent) {
      if ('message' in sent) {
        await show(chat, sent.message, sent.message);
      } else {
        await tap(chat, 'action' in sent ? sent.action : { type: 'message', text: sent.text });
      }
    },
    sendImage: (chat: string, id: string, url: string) =>
      show(
        chat,
        { type: 'image', previewImageUrl: url, originalContentUrl: url },
        { type: 'image', id },
      ),
    // LINE also says when a person who blocked the bot comes back.
    async follow(chat: string) {
      const isUnblocked = chats
        .list()
        .some(({ name, data }) => name === 'call' && data.kind === 'follow');
      await sendContent(chat, { type: 'follow', isUnblocked });
    },
  };
}
