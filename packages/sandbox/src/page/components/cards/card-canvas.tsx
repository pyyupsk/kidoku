import type { FlexMessageElement } from 'line-flex-message-preview/element';
import { useEffect, useRef, useState } from 'preact/hooks';

import { FlexCard, isCarousel } from '#components/chat/flex-card';
import { cn } from '#page/utils/cn';
import { type Frame, measureFrame } from '#page/utils/frame';
import type { CardMessage } from '#shared/card';

type Props = {
  message: CardMessage;
  path: string;
  onPick: (path: string) => void;
  onWrite: () => void;
};

const ROOT = '/contents';

const FRAMES = {
  hovered: 'border border-focus/50',
  picked: 'border-2 border-focus',
};

function readPath(event: Event) {
  const part = event
    .composedPath()
    .find((node) => node instanceof HTMLElement && node.dataset.path !== undefined);

  return part instanceof HTMLElement ? `${ROOT}${part.dataset.path}` : undefined;
}

// The card with a line around the picked part. A click picks another part.
export function CardCanvas({ message, path, onPick, onWrite }: Readonly<Props>) {
  const box = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<string>();
  const [frames, setFrames] = useState<{ hovered?: Frame; picked?: Frame }>({});
  // The line slides to another part, but stays on its part when that one moves.
  const [isSliding, setIsSliding] = useState(false);

  const findCard = () => box.current?.querySelector<FlexMessageElement>('flex-message');

  const findPart = (wanted?: string) =>
    [...(findCard()?.shadowRoot?.querySelectorAll<HTMLElement>('[data-path]') ?? [])].find(
      (part) => `${ROOT}${part.dataset.path}` === wanted,
    );

  function measure() {
    const card = findCard();
    const picked = findPart(path);
    const other = hovered === path ? undefined : findPart(hovered);

    if (card && box.current) {
      const room = box.current.getBoundingClientRect();

      setFrames({
        picked: picked && measureFrame(card, picked, room),
        hovered: other && measureFrame(card, other, room),
      });
    }
  }

  function showPicked() {
    findPart(path)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    measure();
  }

  function follow() {
    setIsSliding(false);
    measure();
  }

  function showCard() {
    setIsSliding(false);
    // The renderer sets its own cursor in here, where our styles do not reach.
    findCard()
      ?.shadowRoot?.querySelector<HTMLElement>('.root')
      ?.style.setProperty('cursor', 'pointer');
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
      role="presentation"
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
            setHovered(event.pointerType === 'mouse' ? readPath(event) : undefined)
          }
          onPointerLeave={() => setHovered(undefined)}
          onClick={(event) => onPick(readPath(event) ?? ROOT)}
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
