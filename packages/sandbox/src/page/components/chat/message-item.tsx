import type { Action, ChatMessage } from '#shared/message';

import { BotFace } from './bot-face';
import { FlexCard } from './flex-card';

type Props = {
  message: ChatMessage;
  isRead: boolean;
  isFirst: boolean;
  onRender: () => void;
  onTap: (action: Action) => void;
};

const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

// LINE marks only the first message in a row.
const bubbles = {
  user: {
    first: 'relative bg-mine before:bubble-tail before:-right-1 before:-scale-x-100',
    next: 'bg-mine',
  },
  bot: { first: 'relative bg-theirs before:bubble-tail before:-left-1', next: 'bg-theirs' },
};

export function MessageItem({ message, isRead, isFirst, onRender, onTap }: Readonly<Props>) {
  const { from, text, card, time } = message;

  if (from === 'error') {
    return (
      <li class="max-w-80 self-center rounded-lg bg-theirs px-3 py-2 text-note wrap-anywhere text-error">
        {text}
      </li>
    );
  }

  return (
    <li class={from === 'user' ? 'flex flex-row-reverse gap-2' : 'flex gap-2'}>
      {from === 'bot' && (
        <span class={isFirst ? 'shrink-0' : 'invisible shrink-0'}>
          <BotFace size="size-8.5 rounded-full bg-paper p-1" />
        </span>
      )}
      {card ? (
        <FlexCard card={card} label={text} onRender={onRender} onTap={onTap} />
      ) : (
        <p
          class={`${bubbles[from][isFirst ? 'first' : 'next']} max-w-61.5 rounded-bubble px-3 py-2 text-message wrap-anywhere whitespace-pre-wrap`}
        >
          {text}
        </p>
      )}
      <time
        class="shrink-0 self-end text-end text-time text-on-sky tabular-nums"
        dateTime={new Date(time).toISOString()}
      >
        {isRead && (
          <>
            Read
            <br />
          </>
        )}
        {clock.format(time)}
      </time>
    </li>
  );
}
