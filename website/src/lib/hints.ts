import { moveByArrows } from '#lib/arrows.ts';

const GAP = 6;
const EDGE = 16;
const WAIT = 120; // a pointer that only passes opens nothing

function place(tip: HTMLElement, name: HTMLElement) {
  const [box = name.getBoundingClientRect()] = name.getClientRects();
  const below = box.bottom + GAP;
  const fits = below + tip.offsetHeight <= innerHeight;
  const top = fits ? below : box.top - GAP - tip.offsetHeight;
  const end = document.documentElement.clientWidth - EDGE - tip.offsetWidth;

  tip.style.setProperty('--top', `${top + scrollY}px`);
  tip.style.setProperty('--left', `${Math.max(EDGE, Math.min(box.left, end))}px`);
}

/** Shows the type of a name in the samples in `tip`, for a pointer, a tap or the keyboard. */
export function showHints(tip: HTMLElement, frames: HTMLElement[]) {
  let current: HTMLElement | undefined;
  let timer = 0;

  const close = () => {
    clearTimeout(timer);
    current?.removeAttribute('data-open');
    current?.removeAttribute('aria-describedby');
    current = undefined;
    tip.hidePopover();
  };

  const open = (name: HTMLElement) => {
    const types = name.closest('.code-frame')?.querySelector('[data-hints]')?.textContent ?? '';
    const { body } = new DOMParser().parseFromString(types, 'text/html');
    const type = body.children[Number(name.dataset['hint'])];

    if (!type || name === current) {
      return;
    }

    clearTimeout(timer);
    current?.removeAttribute('data-open');
    current?.removeAttribute('aria-describedby');
    current = name;
    name.dataset['open'] = '';
    name.setAttribute('aria-describedby', tip.id);
    tip.replaceChildren(...type.childNodes);
    tip.showPopover();
    place(tip, name);
  };

  for (const frame of frames) {
    const names = [...frame.querySelectorAll<HTMLElement>('[data-hint]')];

    moveByArrows(names);

    if (names.length > 0) {
      frame.querySelector('pre')?.removeAttribute('tabindex'); // the names scroll it too
    }

    names.forEach((name) => {
      name.role = 'button';
      name.addEventListener('pointerenter', ({ pointerType }) => {
        if (pointerType === 'mouse') {
          clearTimeout(timer);
          timer = window.setTimeout(() => open(name), current ? 0 : WAIT);
        }
      });
      name.addEventListener('pointerleave', ({ pointerType }) => {
        if (pointerType === 'mouse') {
          clearTimeout(timer);
          timer = window.setTimeout(close, WAIT);
        }
      });
      name.addEventListener('click', () => open(name));
      name.addEventListener('focus', () => open(name));
      name.addEventListener('blur', close);
    });
  }

  document.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape') {
      close();
    }
  });
  document.addEventListener('pointerdown', ({ target }) => {
    if (!(target as Element).closest('[data-hint]')) {
      close();
    }
  });
  addEventListener('resize', close);
}
