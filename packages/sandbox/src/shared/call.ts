import { type LineMessage, readText } from './message';

export type Call = {
  id: number;
  kind:
    | 'text'
    | 'tap'
    | 'follow'
    | 'reply'
    | 'push'
    | 'name'
    | 'content'
    | 'check'
    | 'loading'
    | 'other';
  // The chat that the call is about.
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

export const isFailed = ({ status }: Call) => status === undefined || status >= 400;

export type Refusal = { message?: string; details?: { message: string; property?: string }[] };

// The reasons that LINE gives, or the first line of any other answer.
export function readReasons({ response }: Call) {
  if (typeof response === 'string') {
    return [response.split('\n')[0]];
  }

  const { message, details } = (response ?? {}) as Refusal;

  return (
    details?.map((detail) => [detail.property, detail.message].filter(Boolean).join(': ')) ?? [
      message,
    ]
  );
}

type Sent = {
  events?: { message?: LineMessage; postback?: { data?: string } }[];
  messages?: unknown;
};

// The words that a call carries. A bot can send anything as its messages.
export function readPreview({ request }: Call) {
  const { events = [], messages } = (request ?? {}) as Sent;
  const sent = Array.isArray(messages) ? (messages as (LineMessage | null)[]) : [];

  return [
    ...events.map(({ message, postback }) => (message ? readText(message) : postback?.data)),
    ...sent.map((message) => message && readText(message)),
  ]
    .filter(Boolean)
    .join(' · ');
}
