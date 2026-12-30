/** Makes each `[data-copy]` button of the page work. It says the result in the `<output>` beside it. */
export function watchCopies() {
  let reset: (() => void) | undefined;
  let timer = 0;

  async function copy(button: HTMLElement) {
    const status = button.parentElement?.querySelector('output');

    const say = (text: string) => {
      if (status) {
        status.textContent = text;
      }
    };

    clearTimeout(timer);
    reset?.();
    const clear = () => {
      delete button.dataset['copied'];
      say('');
    };
    reset = clear;

    try {
      await navigator.clipboard.writeText(button.dataset['copy'] ?? '');

      // Another button can have its turn by now.
      if (reset !== clear) {
        return;
      }

      button.dataset['copied'] = '';
      say('Copied');
    } catch {
      say('The browser did not copy it'); // it can refuse, and the text stays readable
    }

    timer = window.setTimeout(clear, 2000);
  }

  document.addEventListener('click', ({ target }) => {
    const button = (target as Element).closest<HTMLElement>('[data-copy]');

    if (button) {
      void copy(button);
    }
  });
}
