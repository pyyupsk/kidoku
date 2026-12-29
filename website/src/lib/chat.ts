import { buttons } from '@repo/packages/kidoku/src/message.ts';
import { type LineMessage, readMessage } from '@repo/packages/sandbox/src/shared/message.ts';
import { renderToString } from 'line-flex-message-preview';

const BUBBLE = 'w-fit max-w-full rounded-bubble px-4 py-2.5 text-base leading-normal text-ink';

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// `Which size? [S] [M]` is a text and its labels.
function readLabels(line: string) {
  const [text = '', ...labels] = line.split('[').map((part) => part.replace(']', '').trim());

  return { text, labels };
}

const say = (who: string, text: string, look: string) =>
  `<p class="${BUBBLE} ${look}"><span class="sr-only">${who}: </span>${escape(text)}</p>`;

const DRAW: Record<string, (text: string) => string> = {
  customer: (text) => say('Customer', text, 'self-end rounded-tr-sm bg-mine'),
  bot: (text) => say('Bot', text, 'rounded-tl-sm bg-white'),
  note: (text) =>
    `<p class="self-center rounded-full bg-pill px-3 py-1 text-center text-sm font-medium text-white">${escape(text)}</p>`,
  card(line) {
    const { text, labels } = readLabels(line);
    const message = buttons(text, Object.fromEntries(labels.map((label) => [label, label])));
    const { card } = readMessage(message as LineMessage);

    return `<div class="w-full max-w-75">${renderToString(card)}</div>`;
  },
  choices(line) {
    const { text, labels } = readLabels(line);
    const items = labels.map(
      (label) =>
        `<li class="rounded-full bg-pill px-4 py-1.5 text-sm font-medium text-white">${escape(label)}</li>`,
    );

    return `${say('Bot', text, 'rounded-tl-sm bg-white')}<ul aria-label="Quick replies" class="flex flex-wrap justify-center gap-2 pt-2">${items.join('')}</ul>`;
  },
};

/** Draws the lines of a `text chat` block, such as `customer: ping`, as a chat in LINE. */
export function drawChat(source: string) {
  const messages = source.split('\n').map((line) => {
    const [, kind = '', text = ''] = /^(\w+): (.+)$/.exec(line) ?? [];
    const draw = DRAW[kind];

    if (!draw) {
      throw new Error(`A chat in the docs has a line that nobody says: "${line}"`);
    }

    return draw(text);
  });

  return `<div class="chat-frame" role="group" aria-label="Chat"><div class="mx-auto flex max-w-sm flex-col gap-2">${messages.join('')}</div></div>`;
}
