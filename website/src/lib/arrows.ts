const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Gives the names one stop for Tab, and the arrows go from name to name. */
export function moveByArrows(names: HTMLElement[], first = names[0]) {
  const select = (next?: HTMLElement) =>
    names.forEach((name) => (name.tabIndex = name === next ? 0 : -1));

  names.forEach((name, index) => {
    name.addEventListener('keydown', (event) => {
      const by = STEPS[event.key];
      const next = by && names.at((index + by) % names.length);

      if (next) {
        event.preventDefault();
        select(next);
        next.focus();
      }
    });
  });

  select(first);
}
