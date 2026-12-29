import { IconChevronLeft, IconChevronRight } from '@tabler/icons-preact';
import type { FlexMessageElement } from 'line-flex-message-preview/element';
import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { cn } from '#page/utils/cn';

type Props = { card: RefObject<FlexMessageElement | null> };

const SIDES = [
  { by: -1, label: 'Previous card', place: 'start-2', Icon: IconChevronLeft },
  { by: 1, label: 'Next card', place: 'end-2', Icon: IconChevronRight },
] as const;

const findCarousel = (card: FlexMessageElement | null) =>
  card?.shadowRoot?.querySelector<HTMLElement>('.carousel');

function findCenter(element: Element) {
  const { left, width } = element.getBoundingClientRect();

  return left + width / 2;
}

// Brings the next card on that side to the middle.
function scrollCards(carousel: HTMLElement, by: 1 | -1) {
  const middle = findCenter(carousel);
  const steps = [...carousel.querySelectorAll('.bubble')]
    .map((bubble) => findCenter(bubble) - middle)
    .filter((step) => step * by > 1);
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;

  carousel.scrollBy({
    left: by === 1 ? Math.min(...steps) : Math.max(...steps),
    behavior: isStill ? 'instant' : 'smooth',
  });
}

// A button on each side where a carousel has more cards.
export function CarouselButtons({ card }: Readonly<Props>) {
  const [rest, setRest] = useState({ [-1]: 0, 1: 0 });

  useEffect(() => {
    const element = card.current;
    const root = element?.shadowRoot;

    if (!root) {
      return undefined;
    }

    const measure = () => {
      const { scrollLeft = 0, scrollWidth = 0, clientWidth = 0 } = findCarousel(element) ?? {};

      setRest({ [-1]: scrollLeft, 1: scrollWidth - clientWidth - scrollLeft });
    };

    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(element);
    element.addEventListener('flex-message-render', measure);
    root.addEventListener('scroll', measure, true);

    return () => {
      sizes.disconnect();
      element.removeEventListener('flex-message-render', measure);
      root.removeEventListener('scroll', measure, true);
    };
  }, [card]);

  return SIDES.map(
    ({ by, label, place, Icon }) =>
      rest[by] > 1 && (
        <button
          key={label}
          type="button"
          class={cn(
            place,
            'absolute inset-y-0 my-auto grid size-10 place-items-center rounded-full bg-theirs text-on-chat shadow-md lg:size-8',
          )}
          aria-label={label}
          onClick={() => {
            const carousel = findCarousel(card.current);

            if (carousel) {
              scrollCards(carousel, by);
            }
          }}
        >
          <Icon size={18} stroke={2} aria-hidden="true" />
        </button>
      ),
  );
}
