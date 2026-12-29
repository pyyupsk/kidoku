export type Frame = Record<'top' | 'left' | 'width' | 'height' | 'borderRadius', string>;

const GAP = 4;
const RADIUS = 6;

const readRadius = (element: Element) =>
  Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;

// Two corners of a part are round when the part fills that side of the card.
function measureRadius(part: Element, box: DOMRect) {
  const card = part.closest('.card') ?? part.querySelector('.card');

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

// The place of a line around a part, a little away from it. A carousel hides a part outside `card`.
export function measureFrame(card: Element, part: Element): Frame | undefined {
  const box = part.getBoundingClientRect();
  const limit = card.getBoundingClientRect();
  const left = Math.max(box.left, limit.left);
  const right = Math.min(box.right, limit.right);

  if (right <= left) {
    return undefined;
  }

  return {
    top: `${box.top - limit.top - GAP}px`,
    left: `${left - limit.left - GAP}px`,
    width: `${right - left + GAP * 2}px`,
    height: `${box.height + GAP * 2}px`,
    borderRadius: measureRadius(part, box),
  };
}
