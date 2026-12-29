const STILL = matchMedia('(prefers-reduced-motion: reduce)');

export function play(stage: HTMLElement) {
  let timers: number[] = [];
  let isStarted = false;

  const start = () => {
    isStarted = true;
    timers.forEach(clearTimeout);
    delete stage.dataset['done'];

    const name = stage.querySelector<HTMLInputElement>('input:checked')?.value;
    const steps = [...stage.querySelectorAll<HTMLElement>('[data-at]')];
    const shown = steps.filter((step) => step.closest(`[data-scene="${name}"]`));
    const end = Math.max(...shown.map((step) => Number(step.dataset['at'])));

    steps.forEach((step) => step.toggleAttribute('data-shown', false));

    if (STILL.matches) {
      shown.forEach((step) => step.toggleAttribute('data-shown', true));
      stage.dataset['done'] = '';

      return;
    }

    timers = [
      ...shown.map((step) =>
        window.setTimeout(
          () => step.toggleAttribute('data-shown', true),
          Number(step.dataset['at']),
        ),
      ),
      window.setTimeout(() => {
        stage.dataset['done'] = '';
      }, end),
    ];
  };

  stage.addEventListener('change', start);
  stage.querySelector('[data-again]')?.addEventListener('click', start);

  // On a phone, the demo is below the first screen.
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) {
        observer.disconnect();

        if (!isStarted) {
          start();
        }
      }
    },
    { threshold: 0.5 },
  );

  observer.observe(stage);
}
