import type { FlexMessageElement } from 'line-flex-message-preview/element';

import { ROOT } from '#shared/card';

// The renderer has no other way to reach its parts, so only this file knows its class names.

// A carousel with room to spare stands in the middle.
const styles = new CSSStyleSheet();
styles.replaceSync('.track { justify-content: safe center; }');

export function addStyles({ shadowRoot }: FlexMessageElement) {
  if (shadowRoot && !shadowRoot.adoptedStyleSheets.includes(styles)) {
    shadowRoot.adoptedStyleSheets.push(styles);
  }
}

// The renderer makes its buttons for a mouse only.
export function addKeyboard({ shadowRoot }: FlexMessageElement) {
  for (const button of shadowRoot?.querySelectorAll<HTMLElement>('.act') ?? []) {
    button.tabIndex = 0;
    button.role = 'button';
  }
}

// The renderer sets its own cursor in here, where our styles do not reach.
export const showPointer = ({ shadowRoot }: FlexMessageElement) =>
  shadowRoot?.querySelector<HTMLElement>('.root')?.style.setProperty('cursor', 'pointer');

export const findCarousel = (card: FlexMessageElement | null) =>
  card?.shadowRoot?.querySelector<HTMLElement>('.carousel');

export const listBubbles = (carousel: HTMLElement) => [...carousel.querySelectorAll('.bubble')];

export const findBubble = (part: Element) => part.closest('.card') ?? part.querySelector('.card');

const readPath = ({ dataset }: HTMLElement) => `${ROOT}${dataset.path}`;

export const findPart = (card?: FlexMessageElement | null, path?: string) =>
  [...(card?.shadowRoot?.querySelectorAll<HTMLElement>('[data-path]') ?? [])].find(
    (part) => readPath(part) === path,
  );

export function readEventPath(event: Event) {
  const part = event
    .composedPath()
    .find((node) => node instanceof HTMLElement && node.dataset.path !== undefined);

  return part instanceof HTMLElement ? readPath(part) : undefined;
}
