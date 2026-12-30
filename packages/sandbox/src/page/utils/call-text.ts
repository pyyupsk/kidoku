import type { Call } from '#shared/call';
import { type LineMessage, readText } from '#shared/message';
import { printDetail, type Refusal } from '#shared/refusal';

// The reasons that LINE gives, or the first line of any other answer.
export function readReasons({ response }: Call) {
  if (typeof response === 'string') {
    return [response.split('\n')[0]];
  }

  const { message, details } = (response ?? {}) as Partial<Refusal>;

  return details?.map(printDetail) ?? [message];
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
