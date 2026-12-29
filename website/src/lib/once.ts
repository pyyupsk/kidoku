/** Marks each part when half of it is on the screen, so its motion plays once and is seen. */
export function playOnce(parts: Iterable<HTMLElement>) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (isIntersecting) {
          target.toggleAttribute('data-played', true);
          observer.unobserve(target);
        }
      }
    },
    { threshold: 0.5 },
  );

  for (const part of parts) {
    observer.observe(part);
  }
}
