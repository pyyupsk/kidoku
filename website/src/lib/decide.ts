const DECISIONS = ['deny', 'allow'];
const WAIT = 400;

// The styles of the page do not reach into a card.
const styles = new CSSStyleSheet();
styles.replaceSync(`
  .act { transition: scale 150ms cubic-bezier(0.16, 1, 0.3, 1); }
  .act:active { scale: 0.97; }
  .act:focus-visible { outline: 3px solid #1a1613; outline-offset: 2px; border-radius: 8px; }
  @media (prefers-reduced-motion: reduce) { .act:active { scale: none; } }
`);

/** Makes the two buttons of a request work, and shows the answers that follow. */
export function decide(box: HTMLElement) {
  const card = box.querySelector('flex-message')?.shadowRoot;
  const buttons = card?.querySelectorAll<HTMLElement>('.act');
  let timer = 0;

  card?.adoptedStyleSheets.push(styles);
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
