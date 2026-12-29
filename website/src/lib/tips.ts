const GAP = 6;
const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Shows the type of the name that a person points at, and the messages of its route. */
export function showTypes(box: HTMLElement) {
  const code = box.querySelector<HTMLElement>('[data-code]');
  const names = [...box.querySelectorAll<HTMLElement>('.type-name')];
  const routes = [...box.querySelectorAll<HTMLElement>('[data-route]')];
  const first = names.find((name) => 'start' in name.dataset);

  if (!code || !first) {
    return;
  }

  const show = (name: HTMLElement) => {
    const active = name.closest<HTMLElement>('[data-route]')?.dataset['route'];

    for (const route of routes) {
      route.toggleAttribute('data-active', route.dataset['route'] === active);
    }

    for (const other of names) {
      const tip = document.getElementById(other.getAttribute('aria-describedby') ?? '');

      other.toggleAttribute('data-open', other === name);
      tip?.toggleAttribute('hidden', other !== name);

      if (tip && other === name) {
        const from = code.getBoundingClientRect();
        const place = name.getBoundingClientRect();
        const left = Math.min(place.left - from.left, from.width - tip.offsetWidth);

        tip.style.setProperty('--left', `${Math.max(0, left)}px`);
        tip.style.setProperty('--top', `${place.bottom - from.top + GAP}px`);
      }
    }
  };

  const reset = () => show(names.find((name) => name.matches(':focus-visible')) ?? first);

  // One stop for Tab, and the arrows go from name to name.
  const handleKey = (event: KeyboardEvent, name: HTMLElement) => {
    const by = STEPS[event.key];
    const next = by && names.at((names.indexOf(name) + by) % names.length);

    if (next) {
      event.preventDefault();
      names.forEach((other) => (other.tabIndex = other === next ? 0 : -1));
      next.focus();
    }
  };

  for (const name of names) {
    name.tabIndex = name === first ? 0 : -1;
    name.addEventListener('pointerenter', () => show(name));
    name.addEventListener('focus', () => show(name));
    name.addEventListener('click', (event) => {
      event.stopPropagation();
      show(name);
    });
    name.addEventListener('blur', reset);
    name.addEventListener('keydown', (event) => handleKey(event, name));
  }

  // The last name of a route says the most about it, such as the type of its parameter.
  for (const route of routes) {
    const name = names.findLast(
      (item) =>
        item.closest<HTMLElement>('[data-route]')?.dataset['route'] === route.dataset['route'],
    );

    if (name) {
      route.addEventListener('pointerenter', () => show(name));
      route.addEventListener('click', () => show(name));
    }
  }

  // A finger leaves at once, so its type stays until the next tap.
  box.addEventListener('pointerleave', ({ pointerType }) => {
    if (pointerType === 'mouse') {
      reset();
    }
  });
  new ResizeObserver(reset).observe(code);
}
