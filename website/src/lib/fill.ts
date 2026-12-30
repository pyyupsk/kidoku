import type { CardMessage } from '@repo/packages/sandbox/src/shared/card.ts';

export function fillCard(card: CardMessage, item: string) {
  const text = JSON.stringify(item).slice(1, -1);

  return JSON.parse(JSON.stringify(card).replaceAll('{{item}}', () => text)) as CardMessage;
}
