export function copy(button: HTMLElement) {
  const handleClick = async () => {
    await navigator.clipboard.writeText(button.dataset['copy'] ?? '');
    button.dataset['copied'] = '';
    button.setAttribute('aria-label', 'Copied');

    window.setTimeout(() => {
      delete button.dataset['copied'];
      button.setAttribute('aria-label', 'Copy the command');
    }, 2000);
  };

  button.addEventListener('click', () => void handleClick());
}
