import type { FlexMessageElement } from 'line-flex-message-preview/element';
import { useEffect, useRef, useState } from 'preact/hooks';

import { FlexCard, isCarousel } from '#components/flex/flex-card';
import { findPart, readEventPath, showPointer } from '#page/lib/flex';
import { type Frame, measureFrame } from '#page/lib/frame';
import { cn } from '#page/utils/cn';
import { type CardMessage, ROOT } from '#shared/card';

type Props = {
  message: CardMessage;
  path: string;
  onPick: (path: string) => void;
  onWrite: () => void;
};

const FRAMES = {
  hovered: 'border border-focus/50',
  picked: 'border-2 border-focus',
};

export function CardCanvas({ message, path, onPick, onWrite }: Readonly<Props>) {
  const box = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<string>();
  const [frames, setFrames] = useState<{ hovered?: Frame; picked?: Frame }>({});
  // The line slides to another part, but stays on its part when that one moves.
  const [isSliding, setIsSliding] = useState(false);

  const findCard = () => box.current?.querySelector<FlexMessageElement>('flex-message');

  function measure() {
    const card = findCard();
    const picked = findPart(card, path);
    const other = hovered === path ? undefined : findPart(card, hovered);

    if (card && box.current) {
      const room = box.current.getBoundingClientRect();

      setFrames({
        picked: picked && measureFrame(card, picked, room),
        hovered: other && measureFrame(card, other, room),
      });
    }
  }

  function showPicked() {
    findPart(findCard(), path)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    measure();
  }

  function follow() {
    setIsSliding(false);
    measure();
  }

  function showCard() {
    setIsSliding(false);
    const card = findCard();

    if (card) {
      showPointer(card);
    }

    showPicked();
  }

  useEffect(() => {
    setIsSliding(true);
    showPicked();
  }, [path]);
  useEffect(measure, [hovered]);

  useEffect(() => {
    const card = findCard();
    const root = card?.shadowRoot;

    if (!root) {
      return undefined;
    }

    // Pictures that load and a carousel that scrolls move the parts.
    const sizes = new ResizeObserver(measure);
    sizes.observe(card);
    root.addEventListener('scroll', follow, true);

    return () => {
      sizes.disconnect();
      root.removeEventListener('scroll', follow, true);
    };
  }, [path, hovered]);

  return (
    <div
      ref={box}
      role="none"
      onClick={({ target, currentTarget }) => {
        if (target === currentTarget) {
          onPick(ROOT);
        }
      }}
      class={cn(
        !isCarousel(message.contents) && 'px-4',
        'flex max-h-2/5 shrink-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl bg-sky py-4 scheme-light max-lg:order-first lg:max-h-none lg:flex-1 lg:shrink lg:py-8',
      )}
    >
      <div
        class={cn(isCarousel(message.contents) && 'flex w-full', 'relative m-auto min-w-0 lg:mt-0')}
      >
        <FlexCard
          card={message.contents}
          label={message.altText}
          isAnnotated
          onRender={showCard}
          onPointerMove={(event) =>
            setHovered(event.pointerType === 'mouse' ? readEventPath(event) : undefined)
          }
          onPointerLeave={() => setHovered(undefined)}
          onClick={(event) => onPick(readEventPath(event) ?? ROOT)}
          onDblClick={onWrite}
        />
        {(['hovered', 'picked'] as const).map(
          (name) =>
            frames[name] && (
              <div
                key={name}
                class={cn(
                  FRAMES[name],
                  name === 'picked' &&
                    isSliding &&
                    'transition-all duration-150 ease-out motion-reduce:transition-none',
                  'pointer-events-none absolute top-(--top) left-(--left) h-(--height) w-(--width) rounded-(--corners)',
                )}
                data-frame={name}
                style={frames[name]}
              />
            ),
        )}
      </div>
    </div>
  );
}
