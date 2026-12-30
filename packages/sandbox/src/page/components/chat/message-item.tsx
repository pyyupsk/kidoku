import { FlexCard, isCarousel } from '#components/flex/flex-card';
import { BotFace } from '#components/ui/bot-face';
import { cn } from '#page/utils/cn';
import type { Action } from '#shared/action';
import type { ChatMessage } from '#shared/message';

import { Picture } from './picture';

type Props = {
  message: ChatMessage;
  isRead: boolean;
  isFirst: boolean;
  onRender: () => void;
  onTap: (action: Action) => void;
};

const clock = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short' });

// The first message in a row has a sharp corner on the side of its sender.
const bubbles = {
  user: { first: 'bg-mine rounded-se-sm', next: 'bg-mine' },
  bot: { first: 'bg-theirs rounded-ss-sm', next: 'bg-theirs' },
};

export function MessageItem({ message, isRead, isFirst, onRender, onTap }: Readonly<Props>) {
  const { from, text, card, picture, time } = message;

  if (from === 'error') {
    return (
      <li class="arrive max-w-80 self-center rounded-lg bg-theirs px-3 py-2 text-note wrap-anywhere whitespace-pre-wrap text-error">
        {text}
      </li>
    );
  }

  // A carousel runs to the edge of the chat, so its time goes below it.
  const isWide = card !== undefined && isCarousel(card);

  let content = (
    <p
      class={cn(
        'rounded-bubble',
        bubbles[from][isFirst ? 'first' : 'next'],
        'max-w-61.5 px-3 py-2 text-message wrap-anywhere whitespace-pre-wrap',
      )}
    >
      {text}
    </p>
  );

  if (card) {
    content = <FlexCard card={card} label={text} onRender={onRender} onTap={onTap} />;
  } else if (picture) {
    content = <Picture picture={picture} isMine={from === 'user'} onRender={onRender} />;
  }

  return (
    <li
      class={cn(
        'arrive flex gap-2',
        from === 'user' && 'flex-row-reverse',
        isWide && '-me-3 flex-wrap',
      )}
    >
      {from === 'bot' && (
        <span class={cn('shrink-0', !isFirst && 'invisible')}>
          <BotFace isAvatar />
        </span>
      )}
      {content}
      <time
        class={cn(
          isWide && 'w-full pe-3',
          'shrink-0 self-end text-end text-time text-on-sky tabular-nums',
        )}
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
