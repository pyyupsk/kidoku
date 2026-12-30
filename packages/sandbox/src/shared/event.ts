import type { Content } from './message';

const STAFF = `U${'0'.repeat(31)}1`;

// The first letter of an id says what it is: U, C or R.
export const isPerson = (chat: string) => chat.startsWith('U');

// A ULID like the one of LINE, so the ids sort by time.
function createId() {
  const time = Date.now().toString(32).padStart(10, '0');

  return `${time}${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`.toUpperCase();
}

export const createMessageId = () => String(Math.floor(Math.random() * 2 ** 47));

function createSource(chat: string) {
  if (isPerson(chat)) {
    return { type: 'user', userId: chat };
  }

  return chat.startsWith('R')
    ? { type: 'room', roomId: chat, userId: STAFF }
    : { type: 'group', groupId: chat, userId: STAFF };
}

function createBody(content: Content) {
  switch (content.type) {
    case 'follow':
      return { type: 'follow', follow: { isUnblocked: content.isUnblocked } };
    case 'postback':
      return { type: 'postback', postback: { data: content.data } };
    case 'message':
      return {
        type: 'message',
        message: {
          type: 'text',
          id: createMessageId(),
          quoteToken: createId(),
          text: content.text,
        },
      };
    case 'sticker':
      return {
        type: 'message',
        message: {
          id: createMessageId(),
          quoteToken: createId(),
          stickerResourceType: 'STATIC',
          ...content,
        },
      };
    case 'location':
      return { type: 'message', message: { id: createMessageId(), ...content } };
    case 'image':
      return {
        type: 'message',
        message: { quoteToken: createId(), contentProvider: { type: 'line' }, ...content },
      };
  }
}

export function createEvent(chat: string, content: Content, replyToken: string) {
  return {
    mode: 'active',
    timestamp: Date.now(),
    webhookEventId: createId(),
    deliveryContext: { isRedelivery: false },
    source: createSource(chat),
    replyToken,
    ...createBody(content),
  };
}
