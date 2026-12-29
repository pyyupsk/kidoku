const LINE = 0.35; // people read in the upper part of the screen

/** Marks the link of the section that a person reads. */
export function markSection(list: HTMLElement) {
  const sections = [...list.querySelectorAll('a')].flatMap((link) => {
    const heading = document.querySelector(link.hash);

    return heading ? [{ link, heading }] : [];
  });
  let current: HTMLAnchorElement | undefined;

  const mark = () => {
    const left = document.documentElement.scrollHeight - innerHeight - scrollY;
    // The line goes down near the end, or a short last section never reaches it.
    const line = Math.max(LINE * innerHeight, innerHeight - left);
    const next = sections.findLast(
      ({ heading }) => heading.getBoundingClientRect().top <= line,
    )?.link;

    if (next === current) {
      return;
    }

    current?.removeAttribute('aria-current');
    next?.setAttribute('aria-current', 'true');
    list.style.setProperty('--mark-top', `${next?.offsetTop ?? 0}px`);
    list.style.setProperty('--mark-height', `${next?.offsetHeight ?? 0}px`);
    current = next;
  };

  addEventListener('scroll', mark, { passive: true });
  addEventListener('resize', mark);
  mark();
}
