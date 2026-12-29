import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

// Two rows can have the same words, so each name also gets a number.
function countNames(names: string[]) {
  const seen = new Map<string, number>();

  return names.map((name) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);

    return `${name} ${count}`;
  });
}

function move(item: HTMLElement, from: Keyframe) {
  const easing = getComputedStyle(item).getPropertyValue('--ease-out');

  return item.animate([from, {}], { duration: 200, easing });
}

// Slides each row of a list from its last place, and fades in a new one.
export function useSlide(list: RefObject<HTMLElement | null>, rows: string[]) {
  const last = useRef<Map<string, number>>(undefined);
  const running = useRef<Animation[]>([]);
  const names = countNames(rows);

  useLayoutEffect(() => {
    const items = [...(list.current?.querySelectorAll<HTMLElement>(':scope > li') ?? [])];
    const before = last.current;

    // A hidden list has no places.
    if (!list.current?.offsetHeight) {
      last.current = undefined;

      return;
    }

    last.current = new Map(items.map((item, index) => [names[index] ?? '', item.offsetTop]));

    if (!before) {
      return;
    }

    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The same number of rows with another name means that someone types in one.
    const isLonger = items.length > before.size;

    // A row takes the element of another one, so an older move would go on in the wrong row.
    for (const animation of running.current) {
      animation.cancel();
    }

    running.current = items.flatMap((item, index) => {
      const top = before.get(names[index] ?? '');

      if (top === undefined) {
        return isLonger ? [move(item, { opacity: 0 })] : [];
      }

      return top === item.offsetTop || isStill
        ? []
        : [move(item, { translate: `0 ${top - item.offsetTop}px` })];
    });
  }, [names.join('\n')]);
}
