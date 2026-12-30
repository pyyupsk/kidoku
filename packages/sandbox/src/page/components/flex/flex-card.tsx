import type { FlexMessageElement } from 'line-flex-message-preview/element';
import type { HTMLAttributes, TargetedEvent } from 'preact';
import { useRef } from 'preact/hooks';

import { addKeyboard, addStyles } from '#page/lib/flex';
import { cn } from '#page/utils/cn';
import type { Action } from '#shared/action';

import { CarouselButtons } from './carousel-buttons';

type Props = {
  card: object;
  label: string;
  // Each part then says where it is in the card.
  isAnnotated?: boolean;
  onClick?: (event: MouseEvent) => void;
  onDblClick?: () => void;
  onPointerMove?: (event: PointerEvent) => void;
  onPointerLeave?: () => void;
  onRender?: () => void;
  onTap?: (action: Action) => void;
};

declare module 'preact' {
  // oxlint-disable-next-line typescript/no-namespace -- Preact finds the types of an element here
  namespace JSX {
    interface IntrinsicElements {
      'flex-message': HTMLAttributes<FlexMessageElement> & {
        message: object;
        annotate?: boolean;
        'onflex-message-render': (event: TargetedEvent<FlexMessageElement>) => void;
        'onflex-message-action': (event: HTMLElementEventMap['flex-message-action']) => void;
      };
    }
  }
}

// A carousel needs all the room there is, from edge to edge.
export const isCarousel = (card: object) => 'type' in card && card.type === 'carousel';

function clickWithEnter(event: KeyboardEvent) {
  const [button] = event.composedPath();

  if (event.key === 'Enter' && button instanceof HTMLElement) {
    button.click();
  }
}

export function FlexCard({ card, label, onRender, onTap, ...props }: Readonly<Props>) {
  const element = useRef<FlexMessageElement>(null);

  const message = (
    <flex-message
      ref={element}
      class={cn(!isCarousel(card) && 'w-75 min-w-0')}
      message={card}
      annotate={props.isAnnotated}
      onClick={props.onClick}
      onDblClick={props.onDblClick}
      onPointerMove={props.onPointerMove}
      onPointerLeave={props.onPointerLeave}
      aria-label={label}
      onKeyDown={clickWithEnter}
      onflex-message-action={({ detail }) => onTap?.(detail.action)}
      onflex-message-render={({ currentTarget }) => {
        addStyles(currentTarget);

        if (onTap) {
          addKeyboard(currentTarget);
        }

        onRender?.();
      }}
    />
  );

  return isCarousel(card) ? (
    <div class="relative min-w-0 flex-1">
      {message}
      <CarouselButtons card={element} />
    </div>
  ) : (
    message
  );
}
