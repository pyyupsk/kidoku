import type { Content } from './message';

const WEBHOOKS = {
  message: 'text',
  sticker: 'text',
  location: 'text',
  image: 'text',
  postback: 'tap',
  follow: 'follow',
} as const satisfies Record<Content['type'], string>;

export type Call = {
  id: number;
  kind:
    | (typeof WEBHOOKS)[Content['type']]
    | 'reply'
    | 'push'
    | 'name'
    | 'content'
    | 'check'
    | 'loading'
    | 'other';
  chat?: string;
  path: string;
  time: number;
  // Missing when nothing answered.
  status?: number;
  // LINE took the messages, also when the bot did not wait for the answer.
  arrived?: true;
  request?: unknown;
  response?: unknown;
};

export const nameWebhook = ({ type }: Content) => WEBHOOKS[type];

export const isWebhook = ({ kind }: Call) => Object.values<string>(WEBHOOKS).includes(kind);

// LINE answers 409 when it already took the same message.
export const isFailed = ({ status }: Call) =>
  status === undefined || (status >= 400 && status !== 409);
