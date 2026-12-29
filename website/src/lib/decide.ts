const DECISIONS = ['deny', 'allow'];
const WAIT = 400;

/** Makes the two buttons of a request work, and shows the answers that follow. */
export function decide(box: HTMLElement) {
  const buttons = box
    .querySelector('flex-message')
    ?.shadowRoot?.querySelectorAll<HTMLElement>('.act');
  let timer = 0;

  buttons?.forEach((button, index) => {
    const handleTap = () => {
      clearTimeout(timer);
      box.dataset['decision'] = 'none';
      timer = window.setTimeout(() => {
        box.dataset['decision'] = DECISIONS[index];
      }, WAIT);
    };

    // The renderer draws a card without a keyboard.
    button.role = 'button';
    button.tabIndex = 0;
    button.addEventListener('click', handleTap);
    button.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleTap();
      }
    });
  });
}
