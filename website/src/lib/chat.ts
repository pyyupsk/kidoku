import { TEXTS } from '@repo/packages/ai/src/utils/texts.ts';
import { createBody, createCard } from '@repo/packages/kidoku/src/card.ts';
import { buttons } from '@repo/packages/kidoku/src/message.ts';
import { createTexts } from '@repo/packages/kidoku/src/utils/texts.ts';
import type { CardMessage } from '@repo/packages/sandbox/src/shared/card.ts';

import { createApproval, REFUND } from '#lib/approval.ts';
import { BUBBLE } from '#lib/bubble.ts';
import { drawCard } from '#lib/card.ts';
import { fillCard } from '#lib/fill.ts';
import orderCard from '#lib/order-card.json';

const HANDOFF = createTexts(30);

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// `Which size? [S] [M]` is a text and its labels.
function readLabels(line: string) {
  const [text = '', ...labels] = line.split('[').map((part) => part.replace(']', '').trim());

  return { text, labels };
}

const say = (who: keyof typeof BUBBLE, text: string, look = '') =>
  `<p class="${BUBBLE[who]} max-w-full px-4 py-2.5 text-base leading-normal ${look}"><span class="sr-only">${who === 'bot' ? 'Bot' : 'Customer'}: </span>${escape(text)}</p>`;

// The page draws a line. In plain text, a reader needs the words.
type Line = { draw: (text: string) => string; write?: (text: string) => string };

const LINES: Record<string, Line> = {
  customer: { draw: (text) => say('customer', text, 'self-end') },
  bot: { draw: (text) => say('bot', text) },
  note: {
    draw: (text) =>
      `<p class="self-center rounded-full bg-pill px-3 py-1 text-center text-sm font-medium text-white">${escape(text)}</p>`,
  },
  card: {
    draw(line) {
      const { text, labels } = readLabels(line);

      return drawCard(buttons(text, Object.fromEntries(labels.map((label) => [label, label]))));
    },
    write: (text) => `bot sends a card: ${text}`,
  },
  order: {
    draw: (item) => drawCard(fillCard(orderCard.message as CardMessage, item)),
    write: (item) => `bot sends a card: ${item} [S] [M]`,
  },
  approval: {
    draw: (text) => drawCard(createApproval(text)),
    write: (text) =>
      `bot sends a card: ${REFUND.tool}, amount ${REFUND.amount}, for the message "${text}" [${TEXTS.denyButton}] [${TEXTS.approveButton}]`,
  },
  handoff: {
    draw(title) {
      const { label, message, note, resumeButton, pauseButton } = HANDOFF;
      const text = 'talk to a person';

      return drawCard(
        createCard(label, createBody({ label, title, message: { label: message, text }, note }), {
          left: { label: pauseButton, data: 'pause' },
          right: { label: resumeButton, data: 'resume' },
        }),
      );
    },
    write: (name) =>
      `bot sends a card: ${name} ${HANDOFF.label.toLowerCase()} [${HANDOFF.pauseButton}] [${HANDOFF.resumeButton}]`,
  },
  choices: {
    draw(line) {
      const { text, labels } = readLabels(line);
      const items = labels.map(
        (label) =>
          `<li class="rounded-full bg-pill px-4 py-1.5 text-sm font-medium text-white">${escape(label)}</li>`,
      );

      return `${say('bot', text)}<ul aria-label="Quick replies" class="flex flex-wrap justify-center gap-2 pt-2">${items.join('')}</ul>`;
    },
    write: (text) => `bot: ${text}`,
  },
};

const readLines = (source: string) =>
  source.split('\n').map((line) => {
    const [, kind = '', text = ''] = /^(\w+): (.+)$/.exec(line) ?? [];
    const found = LINES[kind];

    if (!found) {
      throw new Error(`A chat in the docs has a line that nobody says: "${line}"`);
    }

    return { draw: found.draw, write: found.write ?? (() => line), text };
  });

/** Draws the lines of a `text chat` block, such as `customer: ping`, as a chat in LINE. */
export function drawChat(source: string) {
  const messages = readLines(source).map(({ draw, text }) => draw(text));

  return `<div class="chat-frame" data-pagefind-ignore role="group" aria-label="Chat"><div class="chat-lines mx-auto flex max-w-sm flex-col gap-2">${messages.join('')}</div></div>`;
}

/** Writes the same lines for a reader that cannot see the chat. */
export const writeChat = (source: string) =>
  readLines(source)
    .map(({ write, text }) => write(text))
    .join('\n');
