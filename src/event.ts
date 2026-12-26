import type { webhook } from '@line/bot-sdk';

export type MessageKind = webhook.MessageContent['type'];

export type Events = {
  [K in MessageKind]: webhook.MessageEvent & {
    message: Extract<webhook.MessageContent, { type: K }>;
    replyToken: string;
  };
} & {
  postback: webhook.PostbackEvent & { replyToken: string };
  follow: webhook.FollowEvent;
};

export type AnyEvent = Events[keyof Events];

export function readInput(event: webhook.Event): { kind: keyof Events; input: string } | null {
  switch (event.type) {
    case 'message':
      return {
        kind: event.message.type,
        input: event.message.type === 'text' ? event.message.text : '',
      };
    case 'postback':
      return { kind: 'postback', input: event.postback.data };
    case 'follow':
      return { kind: 'follow', input: '' };
    default:
      return null;
  }
}

// LINE sends no reply token when another module of the account answers the chat.
export function canAnswer(event: webhook.Event): event is AnyEvent {
  return readInput(event) !== null && 'replyToken' in event && Boolean(event.replyToken);
}

export function readChat({ source, webhookEventId }: AnyEvent) {
  switch (source?.type) {
    case 'group':
      return source.groupId;
    case 'room':
      return source.roomId;
    default:
      return source?.userId ?? webhookEventId;
  }
}
