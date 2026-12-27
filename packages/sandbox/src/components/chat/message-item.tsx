import type { Action, ChatMessage } from '#utils/message';

import { BotFace } from './bot-face';
import { FlexCard } from './flex-card';

type Props = {
  message: ChatMessage;
  isRead: boolean;
  onRender: () => void;
  onTap: (action: Action) => void;
};

const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

export function MessageItem({ message, isRead, onRender, onTap }: Readonly<Props>) {
  const { from, text, card, time } = message;

  if (from === 'error') {
    return <li class="error">{text}</li>;
  }

  return (
    <li class={from}>
      {from === 'bot' && <BotFace />}
      {card ? (
        <FlexCard card={card} label={text} onRender={onRender} onTap={onTap} />
      ) : (
        <p>{text}</p>
      )}
      <time dateTime={new Date(time).toISOString()}>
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
