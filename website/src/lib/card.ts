import { type LineMessage, readMessage } from '@repo/packages/sandbox/src/shared/message.ts';
import { renderToString } from 'line-flex-message-preview';

/** Draws a message that kidoku made, so the card is the one that LINE gets. */
export function drawCard(message: object) {
  const { card } = readMessage(message as LineMessage);

  return `<div class="w-full max-w-75">${renderToString(card)}</div>`;
}
