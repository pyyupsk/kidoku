const KEY = 'kidoku-manager'; // the script in the head of `layouts/docs.astro` reads it too

/** Shows the commands of the package manager that a person picks, on every page. */
export function pickManager(buttons: HTMLElement[]) {
  const root = document.documentElement;

  const show = () => {
    for (const button of buttons) {
      button.ariaPressed = String(button.dataset['pick'] === (root.dataset['manager'] ?? 'bun'));
    }
  };

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const manager = button.dataset['pick'] ?? 'bun';
      const top = button.getBoundingClientRect().top;

      root.dataset['manager'] = manager;
      show();
      // The blocks above can get another height, and the button must stay under the pointer.
      window.scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' });

      try {
        localStorage.setItem(KEY, manager);
      } catch {
        // A private window can refuse it. The choice then ends with the page.
      }
    });
  }

  show();
}
