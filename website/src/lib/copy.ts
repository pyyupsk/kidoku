export function copy(button: HTMLElement) {
  const status = button.parentElement?.querySelector('output');
  let timer = 0;

  const say = (text: string) => {
    if (status) {
      status.textContent = text;
    }
  };

  const handleClick = async () => {
    clearTimeout(timer);

    try {
      await navigator.clipboard.writeText(button.dataset['copy'] ?? '');
      button.dataset['copied'] = '';
      say('Copied');
    } catch {
      say('The browser did not copy the command'); // it can refuse, and the command stays readable
    }

    timer = window.setTimeout(() => {
      delete button.dataset['copied'];
      say('');
    }, 2000);
  };

  button.addEventListener('click', () => void handleClick());
}
