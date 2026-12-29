import type { FlexMessageElement } from 'line-flex-message-preview/element';
import { useEffect, useRef } from 'preact/hooks';

import { FlexCard } from '#components/chat/flex-card';
import type { CardMessage } from '#shared/card';

type Props = { message: CardMessage; path: string; onPick: (path: string) => void };

const ROOT = '/contents';

function mark(element: FlexMessageElement | null, path: string) {
  for (const part of element?.shadowRoot?.querySelectorAll<HTMLElement>('[data-path]') ?? []) {
    const isPicked = `${ROOT}${part.dataset.path}` === path;
    part.style.outline = isPicked ? '2px solid var(--color-focus)' : '';
    part.style.outlineOffset = '-2px';

    if (isPicked) {
      part.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
}

// The card with a line around the picked part. A click picks another part.
export function CardCanvas({ message, path, onPick }: Readonly<Props>) {
  const box = useRef<HTMLDivElement>(null);
  const markPicked = () => mark(box.current?.querySelector('flex-message') ?? null, path);

  useEffect(markPicked, [path]);

  return (
    <div
      ref={box}
      class="flex max-h-2/5 shrink-0 justify-center overflow-y-auto overscroll-contain rounded-2xl bg-sky p-4 scheme-light lg:max-h-none lg:flex-1 lg:shrink lg:items-start lg:py-8"
    >
      <FlexCard
        card={message.contents}
        label={message.altText}
        isAnnotated
        onRender={markPicked}
        onClick={(event) => {
          const part = event
            .composedPath()
            .find((node) => node instanceof HTMLElement && node.dataset.path !== undefined);

          if (part instanceof HTMLElement) {
            onPick(`${ROOT}${part.dataset.path}`);
          }
        }}
      />
    </div>
  );
}
