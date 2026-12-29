import type { CardMessage } from '@repo/packages/sandbox/src/shared/card.ts';
import type { Content, LineMessage } from '@repo/packages/sandbox/src/shared/message.ts';

const say = (text: string): LineMessage => ({ type: 'text', text });

function fillCard(card: CardMessage, item: string) {
  const text = JSON.stringify(item).slice(1, -1);

  return JSON.parse(JSON.stringify(card).replaceAll('{{item}}', () => text)) as LineMessage;
}

// The same answers as the bot that `bun create kidoku` makes, and one for each other message.
export function answer(content: Content, card: CardMessage): LineMessage {
  switch (content.type) {
    case 'follow':
      return say('Thanks for adding us!');
    case 'postback':
      return say(`Size ${content.data.split('/').at(-1)}, got it.`);
    case 'message': {
      const text = content.text.trim();
      const item = /^order\s(.+)$/is.exec(text)?.[1];

      if (item) {
        return fillCard(card, item);
      }

      return say(text.toLowerCase() === 'ping' ? 'pong' : `You said: ${content.text}`);
    }
    default:
      return say(`You sent: ${content.type}`);
  }
}
