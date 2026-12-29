type Seen = { onSee: () => void; onLeave?: () => void; margin?: string };

/** Calls `onSee` each time the part comes into view, after it was fully off the screen. */
export function watchSeen(part: HTMLElement, { onSee, onLeave, margin = '0px' }: Seen) {
  let isSeen = false;

  const enter = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting && !isSeen) {
        isSeen = true;
        onSee();
      }
    },
    { threshold: 0.5, rootMargin: margin },
  );

  const leave = new IntersectionObserver(([entry]) => {
    if (entry && !entry.isIntersecting && isSeen) {
      isSeen = false;
      onLeave?.();
    }
  });

  enter.observe(part);
  leave.observe(part);
}

/** Plays the motion of a part when it is well above the bottom edge, where people look. */
export function playSeen(part: HTMLElement) {
  watchSeen(part, {
    onSee: () => part.toggleAttribute('data-played', true),
    onLeave: () => part.toggleAttribute('data-played', false),
    margin: '0px 0px -30% 0px',
  });
}
