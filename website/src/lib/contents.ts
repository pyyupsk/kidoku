/** Marks the link of the section that a person reads. */
export function markSection(list: HTMLElement) {
  const links = [...list.querySelectorAll('a')];

  const observer = new IntersectionObserver(
    (entries) => {
      const seen = entries.find(({ isIntersecting }) => isIntersecting);

      if (seen) {
        links.forEach((link) => {
          link.ariaCurrent = link.hash === `#${seen.target.id}` ? 'true' : null;
        });
      }
    },
    { rootMargin: '-64px 0px -65% 0px' },
  );

  for (const { hash } of links) {
    const heading = document.querySelector(hash);

    if (heading) {
      observer.observe(heading);
    }
  }
}
