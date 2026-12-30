import { findBubble } from './flex';

export type Frame = Record<'--top' | '--left' | '--width' | '--height' | '--corners', string>;

const GAP = 4;
const RADIUS = 6;

const readRadius = (element: Element) =>
  Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;

// Two corners of a part are round when the part fills that side of the card.
function measureRadius(part: Element, box: DOMRect) {
  const card = findBubble(part);

  if (!card) {
    return `${RADIUS}px`;
  }

  const around = card.getBoundingClientRect();
  const isWide = Math.abs(around.width - box.width) < 1;
  const own = Math.max(readRadius(part) + GAP, RADIUS);
  const round = readRadius(card) + GAP;
  const top = isWide && Math.abs(around.top - box.top) < 1 ? round : own;
  const bottom = isWide && Math.abs(around.bottom - box.bottom) < 1 ? round : own;

  return `${top}px ${top}px ${bottom}px ${bottom}px`;
}

// The place of a line around a part, a little away from it. The line does not leave `room`.
export function measureFrame(card: Element, part: Element, room: DOMRect): Frame | undefined {
  const box = part.getBoundingClientRect();
  const start = card.getBoundingClientRect();
  const left = Math.max(box.left - GAP, room.left);
  const right = Math.min(box.right + GAP, room.right);

  if (right <= left) {
    return undefined;
  }

  return {
    '--top': `${box.top - start.top - GAP}px`,
    '--left': `${left - start.left}px`,
    '--width': `${right - left}px`,
    '--height': `${box.height + GAP * 2}px`,
    '--corners': measureRadius(part, box),
  };
}
